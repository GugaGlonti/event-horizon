import { type Group, Mesh, MeshStandardMaterial, type Object3D, Vector3 } from 'three';
import type { BoardingLayout } from '@/engine/characters/boardingLayout';
import { rampAngle } from '@/engine/characters/ternDeck';

// ProductionAsset gives the active hull its own material clones. Preserve
// the authored pivot offset after meshopt quantization and hinge the real shell.
export function canopyPanel(ship: Group) {
  return (
    ship.getObjectByName('BoardingRamp') ??
    ship.getObjectByName('LOD0Canopy') ??
    ship.getObjectByName('LOD0Glass')
  );
}
// A guest pilot may leave and re-enter visibility while the ship stays
// mounted. Keep the original hinge and install the hull shader just once.
const prepared = new WeakMap<Object3D, { panel: Object3D; open(amount: number): void }>();

export function prepareCanopy(ship: Group, layout: BoardingLayout) {
  const panel = canopyPanel(ship);
  if (!panel) return null;
  const existing = prepared.get(panel);
  if (existing) return existing;
  if (layout.model === 'tern') {
    const ramp = {
      panel,
      open(amount: number) {
        panel.rotation.x = amount * rampAngle;
      },
    };
    prepared.set(panel, ramp);
    return ramp;
  }
  const body = ship.getObjectByName(`LOD0${layout.shell}`);
  if (
    !(panel instanceof Mesh) ||
    !(panel.material instanceof MeshStandardMaterial) ||
    !(body instanceof Mesh) ||
    !(body.material instanceof MeshStandardMaterial)
  )
    return null;

  const glass = panel.material;
  glass.transparent = true;
  glass.opacity = 0.32;
  glass.depthWrite = false;
  glass.needsUpdate = true;
  const pivot = new Vector3(0, layout.hingeY, layout.hingeZ);
  const closed = panel.position.clone().sub(pivot);
  // The glass is a closed mesh. Its bottom cap would cross the pilot as
  // it swings. Open only the underside over the seat, retaining the roof.
  cutSeatWell(panel, layout, true);
  cutSeatWell(body, layout);
  // Rampart's steel citadel sits over the composite deck.
  if (layout.model === 'rampart') {
    const citadel = ship.getObjectByName('LOD0Steel');
    if (!(citadel instanceof Mesh) || !(citadel.material instanceof MeshStandardMaterial))
      return null;
    cutSeatWell(citadel, layout);
  }
  const canopy = {
    panel,
    open(amount: number) {
      // Darker glass keeps the raised canopy legible against a bright apron.
      glass.opacity = 0.32 + amount * 0.2;
      panel.rotation.x = amount * 1.72;
      panel.position.copy(closed).applyQuaternion(panel.quaternion).add(pivot);
    },
  };
  prepared.set(panel, canopy);
  return canopy;
}

function cutSeatWell(body: Mesh, layout: BoardingLayout, glass = false) {
  if (!(body.material instanceof MeshStandardMaterial)) return;
  // Cut the seat well into the closed exhibition hull in model metres.
  const surface = body.material;
  const compile = surface.onBeforeCompile;
  const key = surface.customProgramCacheKey();
  surface.customProgramCacheKey = () => `${key}/survey-well/${glass}`;
  const opening = glass
    ? `float canopyNormalY = normalize(cross(dFdx(vWell), dFdy(vWell))).y;
       bool cut = (gl_FrontFacing ? canopyNormalY : -canopyNormalY) < -0.3;`
    : 'bool cut = vWell.y > uSeat.y;';
  body.updateMatrix();
  const local = body.matrix.clone();
  surface.onBeforeCompile = (shader, renderer) => {
    compile.call(surface, shader, renderer);
    shader.uniforms.uWell = { value: local };
    shader.uniforms.uSeat = {
      value: new Vector3(layout.seatX, layout.seatY - 0.041, layout.seatZ),
    };
    shader.vertexShader =
      'uniform mat4 uWell; varying vec3 vWell;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vWell=(uWell*vec4(position,1.)).xyz;',
      );
    shader.fragmentShader =
      'uniform vec3 uSeat; varying vec3 vWell;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         {
         ${opening}
         if(cut && abs(vWell.x-uSeat.x)<0.42 && abs(vWell.z-uSeat.z)<0.597) discard;
         }`,
      );
  };
  surface.needsUpdate = true;
}
