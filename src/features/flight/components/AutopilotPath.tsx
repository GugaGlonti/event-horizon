import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Color, type Mesh, Vector2, Vector3 } from 'three';
import { FINAL_APPROACH } from '@/engine/navigation/autopilotSpeed';
import { behindPlanet } from '@/engine/rendering/planetDepth';
import { RouteDashes } from '@/features/flight/camera/RouteDashes';
import { RouteLine } from '@/features/flight/camera/RouteLine';
import { RouteStroke } from '@/features/flight/camera/RouteStroke';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

// Draw both halves of the guidance line above transparent weather.
const ROUTE_ORDER = 4;

/** Solid in view, dashed behind planetary surfaces. */
export function AutopilotPath({ session }: { session: FlightSession }) {
  const mesh = useRef<Mesh>(null);
  const size = useThree((state) => state.size);
  const [scratch] = useState(() => ({
    line: new RouteLine(),
    dashes: new RouteDashes(),
    stroke: new RouteStroke(),
    cruise: new Color('#8effa5'),
    approach: new Color('#ffc164'),
    from: new Vector3(),
    to: new Vector3(),
  }));
  const { stroke, dashes, from, to } = scratch;
  useEffect(() => () => stroke.geometry.dispose(), [stroke]);
  useFrame(({ camera }, delta) => {
    const line = mesh.current;
    if (!line) return;
    line.visible = false;
    const route = session.autopilotPath;
    if (
      !route?.length ||
      session.exploration.jump.busy ||
      useFlightStore.getState().cameraMode === 'cinematic'
    ) {
      scratch.line.reset();
      return;
    }
    const segments = scratch.line.sample(
      route,
      session.activeRouteRevision,
      session.renderPosition,
      session.origin.position,
      session.followingPlanetaryArc,
      session.controller.speed,
      delta,
    );
    // Measure from the destination to anchor dashes and preserve the original approach cutoff.
    let total = 0;
    let approachEnd = 0;
    dashes.reset();
    for (let i = segments; i > 0; i--) {
      const point = scratch.line.points[i],
        previous = scratch.line.points[i - 1];
      if (!point || !previous) continue;
      from.copy(previous);
      to.copy(point);
      total += from.distanceTo(to);
      dashes.append(to, from, camera, size.width, size.height);
      if (session.autopilotContactId && total <= FINAL_APPROACH) approachEnd = dashes.count;
    }
    if (total < 8 || !dashes.count) return;
    stroke.build(dashes, 'isPerspectiveCamera' in camera, approachEnd);
    line.visible = true;
  }, -1.6);

  const uniforms = {
    uSize: { value: new Vector2(size.width, size.height) },
    uCruise: { value: scratch.cruise },
    uApproach: { value: scratch.approach },
  };
  return (
    <mesh
      ref={mesh}
      geometry={stroke.geometry}
      renderOrder={ROUTE_ORDER}
      frustumCulled={false}
      visible={false}
    >
      <shaderMaterial
        attach="material-0"
        vertexShader={routeVertex}
        fragmentShader={routeFragment}
        uniforms={uniforms}
        defines={{ DASHED: 1 }}
        transparent
        {...behindPlanet}
        toneMapped={false}
      />
      <shaderMaterial
        attach="material-1"
        vertexShader={routeVertex}
        fragmentShader={routeFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

// Keep the original depth and cancel perspective interpolation for CSS-pixel distances.
const routeVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec2 uSize;
  attribute vec3 stroke;
  varying vec2 vPixels;
  varying float vApproach;
  void main() {
    gl_Position = projectionMatrix * vec4(0., 0., position.z, 1.);
    gl_Position.xy = position.xy * (2. / uSize) * gl_Position.w;
    vPixels = stroke.xy * gl_Position.w;
    vApproach = stroke.z;
    #include <logdepthbuf_vertex>
  }
`;

const routeFragment = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uCruise;
  uniform vec3 uApproach;
  varying vec2 vPixels;
  varying float vApproach;
  void main() {
    vec2 pixels = vPixels * gl_FragCoord.w;
    float aa = .5 * fwidth(pixels.x);
    float coverage = 1. - smoothstep(.85 - aa, .85 + aa, abs(pixels.x));
    #ifdef DASHED
      float dash = abs(mod(pixels.y + 3., 13.) - 6.5);
      float fade = .5 * fwidth(pixels.y);
      coverage *= 1. - smoothstep(3.5 - fade, 3.5 + fade, dash);
      gl_FragColor = vec4(uCruise, .8 * coverage);
    #else
      gl_FragColor = vec4(mix(uCruise, uApproach, vApproach), .88 * coverage);
    #endif
    #include <logdepthbuf_fragment>
    #include <colorspace_fragment>
  }
`;
