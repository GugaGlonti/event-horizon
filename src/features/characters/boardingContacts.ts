import { type Group, Mesh, Raycaster, Vector3 } from 'three';
import type { BoardingJump } from '@/engine/characters/boardingJump';
import type { ContactPoint } from '@/engine/characters/boardingRoutes';

export function ease(a: number, b: number, x: number) {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

// Query the hull once per route, in model metres. The camera, pad rotation,
// render origin and automatic LOD changes must not move a planted paw.
function surface(route: BoardingJump, ship: Group | undefined) {
  const { layout } = route;
  const level = ship?.getObjectByName('LOD0');
  const meshes: Mesh[] = [];
  level?.updateWorldMatrix(true, true);
  level?.traverse((node) => {
    if (node instanceof Mesh && !/Canopy|Glass/.test(node.name)) meshes.push(node);
  });
  const ray = new Raycaster();
  function point(x: number, z: number, expected: number, rim = false) {
    if (!level) return new Vector3(x, expected, z);
    ray.ray.origin.set(x, 5, z).applyMatrix4(level.matrixWorld);
    ray.ray.direction.set(0, -1, 0).transformDirection(level.matrixWorld);
    // The cockpit opening is cut by the material in boardingCanopy.
    const well = Math.abs(x - layout.seatX) < 0.42 && Math.abs(z - layout.seatZ) < 0.597;
    for (const hit of ray.intersectObjects(meshes, false)) {
      if (
        well &&
        (hit.object.name === `LOD0${layout.shell}` ||
          (layout.model === 'rampart' && hit.object.name === 'LOD0Steel'))
      )
        continue;
      const y = 5 - hit.distance;
      if (y < expected - (rim ? 0.42 : 0.21)) break;
      if (y <= expected + (rim ? 0.65 : 0.21)) return new Vector3(x, y, z);
    }
    return null;
  }
  return (x: number, z: number, y: number, rim = false) => {
    const target = point(x, z, y, rim);
    if (target) return target;
    // Search inward from a narrow edge. Never snap to a lower deck or a fin.
    for (const delta of [0.047, 0.095, 0.15]) {
      for (const [dx, dz] of [
        [delta, 0],
        [-delta, 0],
        [0, delta],
        [0, -delta],
      ] as const) {
        const near = point(x + dx, z + dz, y, rim);
        if (near) return near;
      }
    }
    return new Vector3(x, y, z);
  };
}

type Beat = BoardingJump['segments'][number];
export type Transfer = Beat & { launch: number; land: number; deck: boolean; seat: boolean };
function transfer(beat: Beat, deck: boolean, seat: boolean): Transfer {
  const cut = deck ? 0.116 : seat ? 0.1 : 0.093;
  return { ...beat, deck, seat, launch: beat.start + cut, land: beat.end - cut * 0.68 };
}

// On the Peregrine the two paws stand on different strips of metal.
// The inboard pair pivots before the outboard pair leaves the wing.
const wingPrints = [
  [
    [1.17, -0.645],
    [1.219, -0.788],
    [0.811, -0.85],
    [0.894, -0.986],
  ],
  [
    [1.235, -0.781],
    [1.2, -0.94],
    [0.826, -0.668],
    [0.786, -0.862],
  ],
  [
    [0.825, -0.866],
    [0.855, -0.679],
    [1.224, -0.871],
    [1.222, -0.694],
  ],
  [
    [0.88, -1.014],
    [0.809, -0.808],
    [1.236, -0.792],
    [1.164, -0.644],
  ],
] as const;

export function boardingContacts(route: BoardingJump, ship: Group | undefined, scale: number) {
  const { layout, returning: up, segments } = route;
  const leaps = segments.filter((b) => b.arc > 0);
  const steps = leaps.map((b, i) =>
    transfer(b, i === (up ? 0 : leaps.length - 1), i === (up ? leaps.length - 1 : 0)),
  );
  const first = steps[0],
    last = steps[steps.length - 1];
  if (!first || !last) throw Error('Missing boarding arc');
  const vault = up ? last : first;
  const lip = up ? vault.from : vault.to;
  const dx = lip.x - layout.seatX,
    dz = lip.z - layout.seatZ;
  const span = Math.hypot(dx, dz);
  const side = Math.sign(dx) || 1;
  const wing = layout.model === 'peregrine' && dx !== 0;
  const rampart = layout.model === 'rampart';
  const bow = Math.abs(dx) * 0.597 < Math.abs(dz) * 0.42;
  const pad = surface(route, ship);
  const stride = segments.find((b) => b.climb);
  const rimDistance = bow ? 0.603 : 0.432;
  const transit = up && span - rimDistance > 0.84 * scale;
  const reach = up ? Math.min(0.18, Math.max(0, span - rimDistance - 0.48 * scale)) : 0.12;
  const high = rampart || layout.sillY >= 1.3;

  const feet = [0, 1, 2, 3].map((i) => {
    const fore = i < 2;
    const sign = i % 2 ? -1 : 1;
    const offset = (fore ? 0.093 : 0.083) * sign * scale;
    const cross = sign * (up ? -1 : 1);
    const x = bow
      ? layout.seatX +
        Math.min(0.29, Math.max(-0.29, (dx * 0.603) / Math.abs(dz))) -
        Math.sign(dz) * cross * 0.093
      : layout.seatX + 0.432 * side;
    const z = bow
      ? layout.seatZ + Math.sign(dz) * 0.603
      : layout.seatZ +
        Math.min(0.38, Math.max(-0.38, (dz * 0.432) / Math.abs(dx))) +
        0.105 * cross * side;
    const rim = pad(x, z, layout.seatY + 0.32, true);
    const brace = rim.clone().sub(vault.from).applyAxisAngle(axis, -vault.heading);
    const seat = new Vector3(offset, 0, 0.165 * scale).applyAxisAngle(axis, vault.heading);
    seat.x += layout.seatX;
    seat.y = layout.seatY;
    seat.z += layout.seatZ;
    const deck = up ? first.from : last.to;
    const deckYaw = up ? first.heading : (segments.at(-1)?.turn ?? 0) + last.heading;
    const floor = print(deck, deckYaw, false);
    function print(at: ContactPoint, yaw: number, project = true) {
      const f = scale * (fore ? 0.209 : -0.249);
      const x = at.x + offset * Math.cos(yaw) - f * Math.sin(yaw);
      const z = at.z - offset * Math.sin(yaw) - f * Math.cos(yaw);
      return project ? pad(x, z, at.y) : new Vector3(x, at.y, z);
    }
    const holds = steps.slice(1).map((out, j) => {
      const into = steps[j];
      if (!into) throw Error('Missing previous hull contact');
      const between = segments.filter(
        (b) => b.start >= into.end && b.end <= out.start && b.steps > 0,
      );
      const prints = [print(into.to, into.heading)];
      for (const b of between) {
        // A climbing step passes through a second foothold on the slope.
        const count = Math.ceil(Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z) / 0.33);
        for (let n = 1; n <= count; n++) {
          const v = n / count;
          const center = new Vector3().copy(b.from).lerp(b.to, v);
          prints.push(print(center, b.heading));
        }
      }
      const landing = print(out.from, out.heading);
      if (!between.length) prints.push(landing);
      else if (!rampart) prints[prints.length - 1] = landing;
      const spar = wing && (up ? out.seat : into.seat);
      if (spar && scale === 1) {
        const index = side > 0 ? i : i ^ 1;
        const wingPad = (k: 0 | 1 | 2 | 3) => {
          const pair = wingPrints[k][index];
          if (!pair) throw Error('Missing Peregrine foothold');
          const [px, pz] = pair;
          return pad(px * side, pz, 0.035);
        };
        prints.splice(0, prints.length, wingPad(up ? 2 : 0), wingPad(up ? 3 : 1));
      }
      if (rampart) {
        const front = up ? into.deck : out.deck;
        const natural = route.route !== 'wing' && Math.abs((up ? first.to : last.from).x) < 0.01;
        if (!front || natural) {
          const heights = front
            ? up
              ? [-3.265, -3.0575, -2.85]
              : [-2.85, -3.0575, -3.265]
            : [-2.033];
          prints.length = 0;
          for (const d of heights) {
            const toe = pad(
              offset * (up ? -1 : 1),
              d + (fore ? 0.206 : -0.212) * (up ? 1 : -1) * scale,
              front ? 0.52 : 0.74,
            );
            if (!front && fore && up) toe.y += 0.004;
            prints.push(toe);
          }
        }
      }
      return { into, out, prints, spar, begin: between[0]?.start, finish: between.at(-1)?.end };
    });
    return { rim, seat, floor, holds, brace };
  });
  return {
    route,
    ship,
    rise: feet.reduce((sum, foot) => sum + foot.brace.y, 0) / feet.length / scale,
    arrival: steps[steps.length - 2] ?? first,
    steps,
    first,
    last,
    vault,
    side,
    wing,
    rampart,
    high,
    feet,
    scale,
    transit,
    reach,
    stride,
  };
}
const axis = new Vector3(0, 1, 0);
export type BoardingContacts = ReturnType<typeof boardingContacts>;
