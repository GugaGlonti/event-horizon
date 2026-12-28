import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { OrbitalBoardRow, OrbitalGate, OrbitalVessel } from '@/engine/stations/orbitalTraffic';
import { upperDeck } from '@/engine/stations/solara';
import { PortBatch } from './terminalGeometry';
import { boardStatus } from './terminalOperations';

// The same flight row drives the two faces of a gate sign. Repaint only
// when the flight or status actually changes, including authority holds.
function gateSign(gate: OrbitalGate) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 152;
  const ctx = canvas.getContext('2d');
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map, toneMapped: false });
  const panel = new PlaneGeometry(10, 2);
  const group = new Group();
  const side = Math.sign(gate.position[0]);
  for (const s of [-1, 1]) {
    const face = new Mesh(panel, material);
    face.rotation.y = (s * side * Math.PI) / 2;
    face.position.set(side * (83.72 + s * 0.92), 3.98, gate.bridge[2]);
    group.add(face);
  }
  let last = '';
  return {
    group,
    draw(row: OrbitalBoardRow) {
      const status = boardStatus(row);
      const key = row.id + status;
      if (!ctx || last === key) return;
      last = key;
      ctx.fillStyle = '#1d1513';
      ctx.fillRect(0, 0, 768, 152);
      ctx.fillStyle = '#ffbf5d';
      ctx.font = 'bold 54px monospace';
      ctx.fillText('GATE', 16, 54);
      ctx.font = 'bold 91px monospace';
      ctx.fillText(row.gate, 26, 135);
      ctx.fillRect(163, 15, 3, 121);
      ctx.fillStyle = '#ffe2a0';
      ctx.font = 'bold 55px monospace';
      ctx.fillText(row.destination.toUpperCase(), 193, 63, 550);
      ctx.fillStyle = row.held ? '#ff8b38' : '#ffb34b';
      ctx.font = 'bold 48px monospace';
      ctx.fillText(`${row.flight}  ${status}`, 193, 128, 550);
      map.needsUpdate = true;
    },
    dispose() {
      panel.dispose();
      material.dispose();
      map.dispose();
    },
  };
}

// A single glass span fitted to the live authority arm. The moving crowd is
// seen in silhouette through the warm glazing, on the same held gate clock.
export function boardingEquipment() {
  const shell = new PortBatch(),
    lights = new PortBatch(),
    glass = new PortBatch(),
    traveler = new PortBatch();
  for (const s of [-1, 1]) {
    shell.box('#ffe0b0', 0, s * 2.26, 0, 1, 0.46, 6);
    shell.box('#86482b', 0, s * 2.02, 0, 1, 0.14, 5.98);
    glass.box('#ffc470', 0, 0, s * 2.84, 1, 3.98, 0.04);
    lights.box('#ffcf7e', 0, 1.88, s * 2.73, 1, 0.12, 0.17);
    lights.box('#ffba59', 0, -1.89, s * 2.73, 1, 0.1, 0.16);
    shell.box('#95603e', 0, -0.92, s * 2.88, 1, 0.08, 0.08);
    for (let i = -4; i <= 4; i++) shell.box('#653e30', i * 0.123, 0, s * 2.88, 0.015, 4.14, 0.18);
  }
  for (const end of [-0.49, 0.49]) shell.box('#4c3630', end, 0, 0, 0.02, 4.34, 5.86);
  traveler.drum('#49312a', 0, 0, 0.65, 1.32, 0.19, 0.25, 9);
  traveler.drum('#794327', 0, 0, 1.32, 1.63, 0.18, 0.148, 9);
  traveler.box('#382829', 0.175, 1.415, 0, 0.17, 0.13, 0.21);
  for (const d of [-1, 1]) {
    traveler.box('#36252b', 0, 1.54, d * 0.152, 0.21, 0.23, 0.09);
    traveler.box('#2b2327', -0.06, 1.04, d * 0.249, 0.17, 0.49, 0.12);
  }
  const frame = shell.build(true),
    rails = lights.build(),
    panes = glass.build(),
    body = traveler.build();
  const leg = new BoxGeometry(0.16, 0.76, 0.158);
  leg.translate(0, -0.38, 0);
  const tint = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    vertexColors: true,
    side: DoubleSide,
    forceSinglePass: true,
  });
  const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
  const shoes = new MeshBasicMaterial({ color: '#302221' });
  const shade = new PlaneGeometry(24, 41);
  const matrix = new Matrix4();
  return {
    frame,
    create(gate: OrbitalGate) {
      const group = new Group(),
        span = new Group();
      const sign = gateSign(gate);
      span.add(new Mesh(rails, paint), new Mesh(panes, tint));
      const people = new InstancedMesh(body, paint, 6),
        legs = new InstancedMesh(leg, shoes, 12);
      people.frustumCulled = legs.frustumCulled = false;
      const floor = new MeshBasicMaterial({
        color: '#281511',
        transparent: true,
        depthWrite: false,
      });
      // A projected shadow on the platform follows the landing gear. Keep
      // the feet and the light spill in the deck plane as the hull rises.
      const contact = { value: new Vector3() };
      floor.onBeforeCompile = (shader) => {
        shader.uniforms.contact = contact;
        shader.vertexShader =
          'varying vec2 deckUV;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n deckUV=uv*2.-1.;',
          );
        shader.fragmentShader =
          'varying vec2 deckUV; uniform vec3 contact;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
        vec2 p=vec2(abs(deckUV.x),deckUV.y*contact.x);
        float foot=length((abs(p)-vec2(.273,.369))*vec2(1.,1.7));
        float spread=1.-smoothstep(.12,1.,length(p*vec2(1.45,1.)));
        float glow=contact.y*exp(-7.*length((abs(p)-vec2(contact.z,.459))*vec2(1.,1.5)));
        float occlusion=(1.-smoothstep(.055,.122,foot))*pow(opacity,6.);
        outgoingLight=mix(outgoingLight,vec3(.18,.68,1.3),min(1.,glow*1.7));
        diffuseColor.a=clamp(spread*opacity+occlusion*.82+glow*.53,0.,1.);
        #include <opaque_fragment>`,
          );
      };
      const shadow = new Mesh(shade, floor);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(gate.position[0], upperDeck.height + 0.02, gate.position[2]);
      group.add(sign.group, span, people, legs, shadow);
      const dir = Math.sign(gate.position[0]);
      return {
        group,
        draw: sign.draw,
        update(v: OrbitalVessel | undefined, passage: Mesh, lift = 0) {
          span.visible = passage.visible;
          people.count = legs.count = 0;
          shadow.visible = !!v && Math.abs(v.position[2] - gate.position[2]) < 16;
          if (!v) return;
          if (shadow.visible) {
            shadow.scale.set(v.size[0] / 16, v.size[2] / 40, 1);
            shadow.position.z = v.position[2];
            const strength = Math.max(0, 1 - v.position[1] / 6);
            floor.opacity = 0.89 * strength;
            contact.value.set(
              -Math.sign(gate.position[2]),
              lift * strength,
              1.52 / (0.75 * v.size[0]),
            );
          }
          if (!span.visible) return;
          span.scale.copy(passage.scale);
          span.position.copy(passage.position);
          if (v.bridge < 1 || v.phase !== 'turnaround') return;
          const elapsed = -v.eta - 6;
          const half = (v.departure - v.eta - 8) / 2;
          if (elapsed >= 2 * half) return;
          const incoming = elapsed < half;
          const step = dir * (incoming ? 1 : -1);
          const length = span.scale.x;
          for (let i = 0; i < 6; i++) {
            const t = ((elapsed % half) - i * 1.04) / 11.5;
            if (t < 0 || t > 1) continue;
            const x = span.position.x + step * (t - 0.5) * length;
            const z = span.position.z + (i % 2 ? 0.54 : -0.54);
            const stride = t * length * 4.4;
            const y = -1.945 + 0.035 * Math.abs(Math.sin(stride));
            matrix.makeRotationY(step < 0 ? Math.PI : 0).setPosition(x, y, z);
            people.setMatrixAt(people.count++, matrix);
            for (const d of [-1, 1]) {
              matrix
                .makeRotationZ(d * 0.46 * Math.sin(stride))
                .setPosition(x, y + 0.75, z + d * 0.11);
              legs.setMatrixAt(legs.count++, matrix);
            }
          }
          people.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
        },
        dispose() {
          sign.dispose();
          floor.dispose();
          people.dispose();
          legs.dispose();
        },
      };
    },
    dispose() {
      for (const part of [frame, rails, panes, body, leg, shade, tint, paint, shoes])
        part.dispose();
    },
  };
}
