import { Vector3, type VectorLike } from '@/engine/math/linear';
import { eclipseLevel, keel } from '@/engine/stations/eclipse';
import type { Concourse } from './concourse';
import { toBerth } from './eclipseApron';
import { apronY } from './publicWing';
import { surveyDeckY } from './surveyWorkshop';

export const residentLimit = 8;
export type Duty = 'courier' | 'inspector' | 'watch';
export type Shift = 'day' | 'night' | 'all';
export interface Round {
  id: string;
  duty: Duty;
  shift: Shift;
  start: Vector3;
  end: Vector3;
  offset: number;
  speed: number;
  coat: number;
  name: string;
  starts: number;
  meal: number;
}

const first = [
  'Nell',
  'Tess',
  'Kit',
  'Lark',
  'Rory',
  'Fen',
  'Wren',
  'Juno',
  'Otis',
  'Ash',
  'Ivo',
  'Uma',
  'Bo',
  'Joss',
  'Dee',
  'Ren',
];
const family = [
  'Vale',
  'Moss',
  'March',
  'Vega',
  'Dale',
  'Pike',
  'Grey',
  'Bell',
  'Lake',
  'Reed',
  'North',
  'Shaw',
  'Park',
  'Stone',
  'Finch',
  'Bay',
];

export function round(
  id: string,
  duty: Duty,
  start: Vector3,
  end: Vector3,
  shift: Shift = 'all',
): Round {
  let seed = 2166136261;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
  const variant = seed >>> 0;
  return {
    id,
    duty,
    start,
    end,
    shift,
    offset: (variant % 859) / 17,
    speed:
      (duty === 'courier' ? 1.32 : duty === 'watch' ? 0.91 : 1.04) + ((variant >>> 8) % 7) * 0.035,
    coat: (variant >>> 12) % 24,
    name: `${first[(variant >>> 12) % first.length]} ${family[(variant >>> 20) % family.length]}`,
    starts:
      (shift === 'night' || (shift === 'all' && duty === 'watch') ? 17 : 5) +
      ((variant >>> 5) % 7) * 0.5,
    meal: 4 + ((variant >>> 15) % 6) * 0.5,
  };
}

export function stationRounds(site: Concourse, interior = false) {
  if (site.population !== 'standard') return [];
  const lane = (duty: Duty, x: number, z: number, toX: number, toZ: number, y = surveyDeckY) =>
    round(`${site.id}/${duty}`, duty, new Vector3(x, y, z), new Vector3(toX, y, toZ));
  // The aft service lane stays outside the lift and the largest hull's tail.
  const rounds = site.plan.courier ? [lane('courier', ...site.plan.courier)] : [];
  if (interior && site.mantaLifts) {
    const { originX: x, originZ: z } = site.mantaLifts;
    return [
      lane('watch', 124 - x, -64 - z, 124 - x, -40 - z, 40),
      lane('inspector', 94 - x, -65 - z, 94 - x, 65 - z, 40),
    ];
  }
  if (interior && site.terminal && 'roomZ' in site.terminal) {
    const { gate, roomZ } = site.terminal;
    const { dx, dy, dz } = site.connection ?? { dx: 0, dy: 0, dz: 0 };
    const position = (x: number, z: number) => {
      if (site.radialPath) {
        const p = toBerth(site.entrance, gate + x, keel.roomZ + z);
        return new Vector3(p.x, eclipseLevel, p.z);
      }
      return new Vector3(gate + x - dx, surveyDeckY - dy, roomZ + z - dz);
    };
    const visitor = (id: string, duty: Duty, x: number, z: number, toX: number, toZ: number) =>
      round(`${site.id}/${id}`, duty, position(x, z), position(toX, toZ));
    const lanes = [
      visitor(
        'arrivals',
        'courier',
        -0.8,
        site.radialPath ? -10 : 7,
        -0.8,
        site.radialPath ? -31 : -48 - roomZ,
      ),
    ];
    if (site.site === 'eclipse')
      lanes.push(
        visitor('orrery', 'inspector', 4, -2.35, 14.7, -2.35),
        visitor('panorama', 'watch', 16, 3.1, 16, -3.3),
        visitor('readings', 'courier', 1, 3.1, 1, -4.4),
      );
    else
      lanes.push(
        visitor('counter', 'watch', 0.8, 6, 0.8, -6),
        visitor('freight', 'courier', -0.5, -8, -0.5, -41),
      );
    return lanes;
  }
  if (interior && site.site === 'rime') {
    rounds.length = 0;
    const pad = site.entrance === 'pad-1' ? -50 : 50;
    for (const [id, x1, x2, z] of [
      ['arrivals', -69, -19, -74.85],
      ['depot', 5, 79, -75.5],
    ] as const)
      rounds.push(
        round(
          `${site.id}/${id}`,
          id === 'arrivals' ? 'courier' : 'inspector',
          new Vector3(x1 - pad, surveyDeckY, z),
          new Vector3(x2 - pad, surveyDeckY, z),
        ),
      );
    return rounds;
  }
  if (interior || !site.plan.courier) return [];
  if (site.surface) {
    rounds.push(
      lane('inspector', 12.9, 22.4, 23.3, 22.4, apronY),
      lane('watch', 30, 29, 30, 48, apronY),
    );
  } else if (site.mantaLifts) {
    rounds.push(
      lane('inspector', -6.4, -5.95, 6.45, -5.95),
      lane('watch', 12.2, -2, 18.5, -2),
      // Turn before reaching the transverse lanes, clear of the pad railing.
      round(
        `${site.id}/runner`,
        'courier',
        new Vector3(-6.19, surveyDeckY, -4.5),
        new Vector3(-6.19, surveyDeckY, 4.5),
      ),
      round(
        `${site.id}/lounge`,
        'inspector',
        new Vector3(14.55, surveyDeckY, -5.7),
        new Vector3(18, surveyDeckY, -5.7),
      ),
    );
  }
  return rounds;
}

// A surface shift follows local twilight. Orbital crews use two twelve-hour
// watches, with the first day shift starting at world time zero.
export function nightShift(time: number, light?: number) {
  return light === undefined ? Math.floor(time / 43200) % 2 !== 0 : light <= -0.08;
}

export function atWork(route: Round, light: number) {
  return route.shift === 'all' || (route.shift === 'night') === nightShift(0, light);
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);
const turn = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ease(clamp(t));

export function roundPeriod(route: Round) {
  return (2 * route.start.distanceTo(route.end)) / route.speed + breakTime(route) + workTime(route);
}
const workTime = (r: Round) => (r.duty === 'courier' ? 3 : r.duty === 'inspector' ? 7 : 5);
const breakTime = (r: Round) => (r.duty === 'watch' ? 3 : 5);

export class ResidentPose {
  readonly position = new Vector3();
  yaw = 0;
  travel = 0;
  speed = 0;
  activity: 'walk' | 'work' | 'look' | 'return' | 'rest' | 'greet' | 'converse' | 'wait' = 'rest';
  carrying = false;
  headPitch = 0;
  private passingSide = 0;

  // Absolute time, including turns and stops. A culled resident resumes the same
  // round at the same point regardless of when a player enters the district.
  sample(route: Round, time: number, player?: VectorLike, night = false) {
    const { start, end, speed, duty } = route;
    const length = start.distanceTo(end);
    const duration = length / speed;
    const work = workTime(route);
    const period = roundPeriod(route);
    const age = time + route.offset;
    const laps = Math.floor(age / period);
    const t = age - laps * period;
    const outward = Math.atan2(start.x - end.x, start.z - end.z);
    const returning = outward + Math.PI;
    const back = t - duration - work;
    const fraction = clamp(t / duration) - clamp(back / duration);
    this.position.lerpVectors(start, end, fraction);
    this.speed = 0;
    this.travel = (2 * laps + clamp(t / duration) + clamp(back / duration)) * length;
    this.carrying =
      duty === 'courier' && (t < duration + 1.4 || back > duration + breakTime(route) - 1);
    let greeting = 0;
    this.headPitch = 0;
    if (t < duration || (back >= 0 && back < duration)) {
      this.activity = back < 0 ? 'walk' : 'return';
      this.speed = speed;
      this.yaw = back < 0 ? outward : returning;
    } else {
      const working = back < 0;
      const patrol = duty === 'watch' || (duty === 'inspector' && night);
      this.activity = working ? (patrol ? 'look' : 'work') : 'rest';
      const elapsed = working ? t - duration : back - duration;
      const remaining = working ? -back : period - t;
      greeting = ease(clamp(Math.min(elapsed, remaining) / 0.65));
      if (this.activity === 'work')
        this.headPitch = -greeting * (0.25 + 0.06 * Math.sin(elapsed * 3));
      const facing = working ? outward : returning;
      const focus = facing + Math.PI / 2 + (patrol ? 0.62 : 0.17) * Math.sin(elapsed * 1.35);
      this.yaw = turn(turn(facing, focus, elapsed / 0.8), facing + Math.PI, 1 - remaining / 0.85);
    }
    if (player && Math.abs(player.y - this.position.y) < 1.5) {
      const dx = player.x - this.position.x,
        dz = player.z - this.position.z;
      const along = dx * Math.sin(outward) + dz * Math.cos(outward);
      const across = dx * Math.cos(outward) - dz * Math.sin(outward);
      // Each route has a passing strip on either side. Move away from the pilot
      // without advancing the clock or replacing their seat/interaction targets.
      const give =
        Math.max(0, 1.18 - Math.abs(across)) * ease(clamp((3.15 - Math.abs(along)) / 2.1));
      if (!give) this.passingSide = 0;
      else if (!this.passingSide) this.passingSide = across > 0 ? -1 : 1;
      const side = this.passingSide * give;
      this.position.x += Math.cos(outward) * side;
      this.position.z -= Math.sin(outward) * side;
      const distance = Math.hypot(dx, dz);
      if (!this.speed && distance < 2.5) {
        this.activity = 'greet';
        this.headPitch += (0.14 - this.headPitch) * greeting * clamp(2.5 - distance);
        this.yaw = turn(
          this.yaw,
          Math.atan2(this.position.x - player.x, this.position.z - player.z),
          greeting * clamp(2.5 - distance),
        );
      }
    } else this.passingSide = 0;
    return this;
  }
}

// Reserve interacting crew first. Retain active routes across ties at the
// edge of the neighbourhood instead of churning rigs as the pilot turns.
export function nearbyRounds(
  routes: readonly Round[],
  time: number,
  light: number,
  player: VectorLike,
  previous: readonly Round[],
  reserved = 0,
  current?: ReadonlyMap<string, { position: Vector3 }>,
  speaker?: string,
  orbit?: number,
) {
  const sample = new ResidentPose();
  const candidates = [];
  for (const route of routes) {
    const actor = current?.get(route.id);
    const p = actor?.position ?? sample.sample(route, time).position;
    const distance = p.distanceTo(player);
    const known = !!actor || previous.some((r) => r.id === route.id);
    const held = route.id === speaker;
    if (!held && !atWork(route, light) && !(actor && distance < 12)) continue;
    if (distance > (known ? 54 : 47)) continue;
    const behind =
      orbit !== undefined &&
      distance > 14 &&
      (p.x - player.x) * Math.sin(orbit) + (p.z - player.z) * Math.cos(orbit) > 0;
    candidates.push({
      route,
      priority: held ? -100 : distance - (known ? 5 : 0) + (behind ? 9 : 0),
    });
  }
  return candidates
    .sort((a, b) => a.priority - b.priority)
    .slice(0, Math.max(0, residentLimit - reserved))
    .map((p) => p.route);
}
