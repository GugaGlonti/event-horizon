import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Sphere,
  Vector3,
} from 'three';
import {
  skywayBase,
  skywayDeck,
  skywayPiers,
  skywaySpan,
  skywayYaw,
  skywayZ,
} from '@/engine/planetary/skyway';
import type { Fabricator } from '@/features/structures/fabrication';
import { bronze, enamel, rubber, sides, slate, transitShop } from './urbanTransitParts';

const lane = 2.28;
type Finish = Parameters<Fabricator['block']>[0];
// Sample each continuous strip at matching stations. The resulting beam
// follows the very same parabola as the moving cars and the five flight boxes.
export function upperGuideway(b: Fabricator) {
  function strip(material: Finish, colour: number, y: number, z: number, h: number, w: number) {
    const g = new BoxGeometry(2 * skywaySpan, h, w, 48);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + skywayZ(pos.getX(i)));
    g.computeVertexNormals();
    b.add(g, material, colour, 0, y, z);
  }
  strip('enamel', enamel, -0.945, 0, 1.31, 9.538);
  strip('steel', slate, -0.289, 0, 0.172, 9.27);
  for (const side of sides) {
    strip('steel', bronze, -0.629, side * 4.77, 0.117, 0.112);
    strip('enamel', enamel, -0.035, side * 4.579, 0.644, 0.398);
    strip('amber', 0, 0.234, side * 4.742, 0.098, 0.144);
    for (const s of sides) strip('steel', 0xb79169, -0.114, side * lane + s * 0.975, 0.208, 0.146);
  }
  for (const x of skywayPiers) {
    const z = skywayZ(x);
    b.add(new CylinderGeometry(1.11, 1.445, 14.692, 10), 'enamel', enamel, x, -11.241, z);
    b.add(
      new CylinderGeometry(2.854, 1.099, 2.638, 10).scale(0.822, 1, 1.47),
      'enamel',
      enamel,
      x,
      -2.729,
      z,
    );
    b.rod('steel', bronze, x, -4.044, z, 1.221, 0.154);
    b.rod('steel', slate, x, -skywayDeck + 0.616, z, skywayBase / 2, 1.232);
  }
  for (const side of sides) {
    const x = side * (skywaySpan - 1.23);
    b.block('steel', slate, x, 0.202, skywayZ(x), 0.87, 0.85, 8.873);
    for (const dir of sides)
      b.block('amber', 0, x, 0.737, skywayZ(x) + dir * lane, 0.21, 0.272, 1.94);
  }
}

// A cab has one swept end. The middle coaches share the same glazing,
// cream shell and orange waist band with squared bellows at both ends.
function coach(b: Fabricator, cab: boolean) {
  const paint = 0xe3671e;
  function band(f: Finish, tint: number, y: number, h: number, w: number, len = 13.36, shift = 0) {
    const g = b.block(f, tint, shift, y, 0, len, h, w);
    if (!cab) return;
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      if (pos.getX(i) < 4) continue;
      const rise = Math.max(0, pos.getY(i) - 1.21);
      pos.setX(i, pos.getX(i) - rise * 1.173);
      pos.setZ(i, pos.getZ(i) * (1 - 0.066 * rise));
    }
    g.computeVertexNormals();
  }
  band('steel', rubber, 0.257, 0.518, 2.634);
  band('enamel', enamel, 0.721, 0.61, 3.126);
  band('enamel', paint, 1.209, 0.482, 3.172);
  band('steel', 0x163445, 2.076, 1.271, 3.123);
  band('enamel', enamel, 2.853, 0.313, 3.121);
  band('enamel', enamel, 3.079, 0.176, 2.724);
  b.block('steel', slate, -0.312, 3.192, 0, 7.923, 0.142, 1.788);
  for (const s of sides) {
    const z = s * 1.567;
    for (let i = 0; i < (cab ? 6 : 8); i++) {
      const x = -5.732 + i * 1.623;
      b.block('steel', 0x245262, x, 2.075, z, 1.482, 1.078, 0.033);
      b.block('lamp', 0, x, 2.519, z * 1.014, 1.393, 0.066, 0.029);
      b.block('steel', bronze, x - 0.789, 2.104, z, 0.071, 1.217, 0.054);
      if (i % 3 !== 0) b.block('amber', 0, x, 1.602, z * 1.014, 1.366, 0.091, 0.029);
    }
    if (cab) b.block('lamp', 0, 6.682, 1.064, s * 0.892, 0.086, 0.131, 0.654);
    if (!cab || s === -1) b.block('steel', rubber, s * 6.811, 1.602, 0, 0.347, 2.588, 2.785);
  }
}

// Two independent three-coach trains on parallel tracks. The timetable
// reverses at the ends. No transform or journey state is integrated here.
export function skywayTraffic(pad: number, period: number) {
  const group = new Group();
  group.position.set(0, skywayDeck, pad);
  const { builder, bake, finish } = transitShop('helios');
  function cars(cab: boolean) {
    coach(builder, cab);
    const proto = bake(builder.finish()).children[0];
    if (!(proto instanceof Mesh)) throw new Error('Empty express carriage');
    const batch = new InstancedMesh(proto.geometry, proto.material, cab ? 4 : 2);
    batch.boundingSphere = new Sphere(new Vector3(0, 1, skywayZ(0)), 280);
    group.add(batch);
    return batch;
  }
  const middle = cars(false),
    ends = cars(true);
  const m = new Matrix4();
  finish();
  function step(time: number) {
    for (let i = 0; i < 2; i++) {
      // Stagger the shuttles so each local arrival meets a passing express.
      const x = 234 * Math.cos((time * 2 * Math.PI) / period + i * Math.PI - 0.36);
      const length = 13.945 * Math.cos(skywayYaw(x));
      for (let j = -1; j <= 1; j++) {
        const u = x + j * length,
          z = skywayZ(u) + (i ? lane : -lane);
        m.makeRotationY(skywayYaw(u) + (j < 0 ? Math.PI : 0)).setPosition(u, 0, z);
        if (j === 0) middle.setMatrixAt(i, m);
        else ends.setMatrixAt(i * 2 + (j > 0 ? 1 : 0), m);
      }
    }
    middle.instanceMatrix.needsUpdate = ends.instanceMatrix.needsUpdate = true;
  }
  step(0);
  return { group, step };
}
