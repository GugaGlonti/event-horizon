import { Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import type { BankWalk, WalkingPatch } from './fieldWalk';
import { ResidentPath } from './residentPath';
import { type Duty, type Round, round, type Shift } from './residentRoutine';
import type { WalkingObstacle } from './walkingScenery';

// The pilot patch only owns close collision. Use the same oriented footprints
// farther along the street without expanding the pilot or server sweeps.
export function streetObstacles(patch: WalkingPatch) {
  const result: WalkingObstacle[] = patch.solids.slice(0, patch.sceneryCount);
  patch.city?.streets.collectSolids(105, result, true);
  return result;
}

export function streetRounds(
  field: BankWalk,
  patch: WalkingPatch = field.current(),
  obstacles: readonly Box[] = streetObstacles(patch),
) {
  const routes: Round[] = [];
  if (!patch.city) return routes;
  const path = new ResidentPath();
  path.obstacles = obstacles;
  const { streets } = patch.city;
  const { city, origin, inverse, roads, apron, pads, urban } = streets;
  const home = field.frame.center
    .clone()
    .sub(patch.frame.center)
    .applyQuaternion(patch.frame.rotation.clone().invert());
  function add(
    id: string,
    duty: Duty,
    shift: Shift,
    x: number,
    z: number,
    ax: number,
    az: number,
    half: number,
    height: number,
    endHeight = height,
    authored = false,
  ) {
    if (Math.abs(x - origin.x) > half + 70 || Math.abs(z - origin.z) > half + 70) return;
    const a = new Vector3(x - ax * half, height, z - az * half);
    const b = new Vector3(x + ax * half, endHeight, z + az * half);
    if (urban) {
      // The passing lanes used by ResidentPath must also have solid footing.
      const segments = Math.ceil(2 * half);
      for (let i = 0; i <= segments; i++) {
        const f = i / segments;
        const u = a.x + (b.x - a.x) * f,
          v = a.z + (b.z - a.z) * f;
        const y = height + (endHeight - height) * f;
        for (let lane = -1; lane <= 1; lane++) {
          if (!streets.crossable(u - az * lane * 1.36, v + ax * lane * 1.36, y)) return;
        }
      }
    }

    a.sub(origin).applyQuaternion(inverse);
    b.sub(origin).applyQuaternion(inverse);
    // Clear posts are required. The walker can detour around obstacles between them.
    if (!path.clear(a, a) || !path.clear(b, b) || (authored && !path.clear(a, b))) return;
    // No foot traffic beneath a parked hull. This check is independent of
    // the pilot's roaming frame, including after a saved walk is restored.
    const t = Math.max(
      0,
      Math.min(
        1,
        ((home.x - a.x) * (b.x - a.x) + (home.z - a.z) * (b.z - a.z)) / (4 * half * half),
      ),
    );
    if (Math.hypot(home.x - a.x - (b.x - a.x) * t, home.z - a.z - (b.z - a.z) * t) < 7) return;
    routes.push(round(`${city.id}/${id}`, duty, a, b, shift));
  }
  if (urban) {
    for (const [i, { id, from, to }] of urban.walks.entries()) {
      const dx = to[0] - from[0],
        dz = to[2] - from[2];
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      add(
        `public/${id}`,
        i % 3 === 0 ? 'watch' : i % 3 === 1 ? 'courier' : 'inspector',
        'all',
        (from[0] + to[0]) / 2,
        (from[2] + to[2]) / 2,
        dx / length,
        dz / length,
        length / 2,
        from[1],
        to[1],
        true,
      );
    }
  }
  for (const {
    center: [x, y, z],
    size: [length, rise, width],
    axis,
    index,
    grade,
  } of roads) {
    if (Math.abs(grade) > Math.tan(Math.PI / 6)) continue;
    const along = (origin.x - x) * axis.x + (origin.z - z) * axis.z;
    const across = (origin.z - z) * axis.x - (origin.x - x) * axis.z;
    if (Math.abs(across) > width / 2 + 70 || Math.abs(along) > length / 2 + 70) continue;
    const usable = length - Math.min(width * 0.72, 12);
    if (usable < 6) continue;
    const count = Math.max(1, Math.round(usable / 28));
    const span = usable / count;
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * span - usable / 2;
      if (Math.abs(mid - along) > span / 2 + 70) continue;
      if (i > 0 && width >= 8) {
        const d = mid - span / 2;
        add(
          `crosswalk/${index}/${i}`,
          i % 2 ? 'watch' : 'courier',
          'all',
          x + axis.x * d,
          z + axis.z * d,
          -axis.z,
          axis.x,
          width * 0.34,
          y + rise / 2 + grade * d,
        );
      }
      const lanes = width > 8 ? 2 : 1;
      for (let j = 0; j < lanes; j++) {
        const side = lanes === 1 ? 0 : (j ? 1 : -1) * width * 0.28;
        const cx = x + axis.x * mid - axis.z * side,
          cz = z + axis.z * mid + axis.x * side;
        const direction = j ? -1 : 1;
        const half = span / 2 - (count > 1 ? 2 : 1);
        const base = `road/${index}/${i}/${j}`;
        const height = y + rise / 2 + grade * mid;
        const delta = grade * half * direction;
        const onApron =
          apron &&
          Math.abs(cx) < apron.halfWidth &&
          Math.abs(cz - apron.centerZ) < apron.halfLength &&
          Math.abs(height - apron.height) < 0.2;
        const put = (duty: Duty, shift: Shift) =>
          add(
            `${base}/${duty}`,
            duty,
            shift,
            cx,
            cz,
            direction * axis.x,
            direction * axis.z,
            half,
            onApron ? apron.height : height - delta,
            onApron ? apron.height : height + delta,
          );
        if (j === 0) put('courier', 'all');
        else {
          put('inspector', 'day');
          if ((index + i) % 2 === 0) put('watch', 'night');
        }
      }
    }
  }
  // Only ring layouts have a level civic square. In a surveyed city the
  // crossing routes above already follow the actual sloping streets.
  const extent = city.radius * 0.09;
  if (!city.survey && Math.hypot(origin.x, origin.z) < extent + 80) {
    for (let i = 0; i < 4; i++) {
      const ax = Math.cos((i * Math.PI) / 2),
        az = Math.sin((i * Math.PI) / 2);
      for (let d = 19; d + 11 < extent; d += 24) {
        add(
          `square/${i}/${d}`,
          d % 48 === 19 ? 'courier' : 'watch',
          'all',
          d * ax,
          d * az,
          ax,
          az,
          11,
          0,
        );
      }
    }
  }
  // The public ramps end between road strips. A short crosswalk here keeps
  // the terminal connected to the district on both regional and capital plans.
  const port = streets.port;
  const walk = urban?.decks.find((d) => d.id === 'port');
  for (const pad of pads) {
    const [x, , z] = pad.position;
    for (let i = 0; i < 3; i++) {
      const lane = i === 0 && port ? walk : undefined;
      const cz = lane?.center[2] ?? z + 71 + i * 21;
      if (port && Math.abs(cz - port.center[2]) + 1.36 > port.depth / 2) continue;
      // Keep the entire route on the slab, including a resident passing
      // the player along the very last berth's outer lane.
      const cx = lane ? Math.min(x + 30, lane.center[0] + lane.width / 2 - 15) : x + 30;
      const height =
        lane?.center[1] ??
        (apron && Math.abs(cz - apron.centerZ) < apron.halfLength
          ? apron.height
          : (port?.center[1] ?? 0));
      add(
        `crossing/${pad.id}/${i}`,
        i === 1 ? 'inspector' : 'courier',
        i === 1 ? 'day' : 'all',
        cx,
        cz,
        1,
        0,
        14,
        height,
      );
    }
  }
  return routes;
}
