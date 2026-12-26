import { createContext } from 'react';
import { type MeshStandardMaterial, Vector3, Vector4 } from 'three';

/** One set per flight canvas. Values change in place without invalidating GLB batches. */
export function createFlightLighting() {
  return {
    // Camera-space direction and pulse of the tunnel key, followed by coverage.
    uTunnelKey: { value: new Vector4(0, 0, 0, 0) },
    uFlightUp: { value: new Vector3(0, 1, 0) },
    // Shadow, incident moonlight, powered city spill and approach lighting.
    uFlightLight: { value: new Vector4(0, 0, 0, 0) },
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
    uniform vec3 uFlightUp;
    uniform vec4 uFlightLight,uTunnelKey;`,
    )
    .replace(
      '#include <opaque_fragment>',
      `
    vec3 skyAxis=mat3(viewMatrix)*uFlightUp;
    float slope=dot(normal,skyAxis);
    float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
    // Keep direct/specular response separate from the baked-in showroom fill.
    vec3 paint=totalDiffuse+totalSpecular;
    vec3 fill=max(vec3(0.),outgoingLight-totalEmissiveRadiance-paint);
    vec3 dayPaint=paint*.74+fill*.235;
    vec3 nightPaint=(paint+fill)*vec3(.023,.042,.083);
    vec3 skyTint=vec3(.16,.39,.78)*(.012+.048*uFlightLight.y);
    nightPaint+=skyTint*(diffuseColor.rgb+metalnessFactor*.36)*max(0.,slope);
    nightPaint+=vec3(.015,.056,.125)*edge;
    vec3 ground=vec3(1.,.345,.066)*uFlightLight.z+vec3(.08,.64,1.)*uFlightLight.w;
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
    #include <opaque_fragment>`,
    );
}
