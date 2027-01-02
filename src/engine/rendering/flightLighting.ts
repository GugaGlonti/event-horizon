import { createContext } from 'react';
import { type Matrix4, type MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { FixtureField } from './fixtureLighting';
import { FramePacing } from './framePacing';
import { PlanetCover } from './planetCover';
import { createSurfaceLight, lightSurface } from './surfaceLighting';
import { TransientLighting, transientShader } from './transientLighting';
import { ViewCulling } from './viewCulling';

/** One set per flight canvas. Values change in place without invalidating GLB batches. */
export function createFlightLighting() {
  const sample = createSurfaceLight();
  const flashes = new TransientLighting();
  return {
    ...sample,
    flashes,
    lightning: { bodyId: '', pulse: new Vector4(0, 0, 0, 0) },
    uFlashCount: flashes.uFlashCount,
    uFlashPower: flashes.uFlashPower,
    uFlashPoint: flashes.uFlashPoint,
    fixtures: new FixtureField(sample),
    // Camera enclosure in station coordinates. Weather starts beyond the exit on each ray.
    snowShelter: null as { inverse: Matrix4; offset: Vector3; half: Vector3 } | null,
    visibility: new ViewCulling(),
    pacing: new FramePacing(),
    planetCover: new PlanetCover(sample),
    bypassFixtures: { value: false },
    yieldToTerrain: null as null | ((root: boolean) => void),
    bypassShadows: { value: false },
    fixedExposure: { value: false },
    // Camera-space direction and pulse of the tunnel key, followed by coverage.
    uTunnelKey: { value: new Vector4(0, 0, 0, 0) },
    uFlightUp: { value: new Vector3(0, 1, 0) },
    // Darkness and approach lighting. The common surface handles sky and ground.
    uFlightLight: { value: new Vector2() },
  };
}
export type FlightLighting = ReturnType<typeof createFlightLighting>;
export const FlightLightingContext = createContext<FlightLighting | null>(null);

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

/** Attenuate the exhibition fill and reflection on painted panels in shadow.
 * Instrument panels, navigation lights and nozzles have independent power. */
export function shadeFlightHull(shader: Shader, field: FlightLighting) {
  Object.assign(shader.uniforms, field);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
    ${transientShader}
    uniform vec3 uFlightUp;
    uniform vec2 uFlightLight;
    uniform vec4 uTunnelKey;`,
    )
    .replace(
      '#include <opaque_fragment>',
      `
    vec3 skyAxis=mat3(viewMatrix)*uFlightUp;
    float slope=dot(normal,skyAxis);
    float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
    // Keep direct/specular response separate from the baked-in showroom fill.
    vec3 paint=totalDiffuse+totalSpecular;

    vec3 dayPaint=paint*.74;
    vec3 nightPaint=paint;
    vec3 ground=vec3(.08,.64,1.)*uFlightLight.y;
    nightPaint+=ground*(.014+.087*max(0.,-slope)+.052*edge)*(.28+diffuseColor.rgb);
    vec3 coating=mix(dayPaint,nightPaint,uFlightLight.x);
    if(uTunnelKey.w>0.){
      // Keep the spotlight's self-shadowing and let the blue bank skim edges.
      float key=max(0.,dot(normal,normalize(vec3(uTunnelKey.xy,1.))));
      float grazing=edge*(.16+.84*key)*(.32+.68*uTunnelKey.z);
      vec3 tunnel=totalDiffuse*vec3(.043,.112,.29)+totalSpecular*vec3(.13,.41,.76);
      tunnel+=vec3(.018,.083,.32)*diffuseColor.rgb*.14;
      // Curved edges catch the cyan bank while large flat plates stay navy.
      float sweep=dot(reflect(-normalize(vViewPosition),normal),normalize(vec3(uTunnelKey.xy,-2.)));
      float gleam=smoothstep(.72,.99,sweep)*(.32+.68*uTunnelKey.z);
      tunnel+=vec3(.06,.48,.96)*(grazing+.32*gleam*(1.-roughnessFactor));
      tunnel=tunnel/(1.+tunnel*vec3(3.,1.7,.76));
      coating=mix(coating,tunnel,uTunnelKey.w);
    }
    outgoingLight=totalEmissiveRadiance+coating;
    if(uFlashCount>0){
      surfaceSpill+=reflectedFlash(cameraPosition-vViewPosition*mat3(viewMatrix),
        normal*mat3(viewMatrix),normalize(vViewPosition)*mat3(viewMatrix),diffuseColor.rgb,roughnessFactor);
    }
    #include <opaque_fragment>`,
    );
  lightSurface(shader, field);
}
