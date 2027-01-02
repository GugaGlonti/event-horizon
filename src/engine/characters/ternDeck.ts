import { CharacterController, dogs, neutralWalk } from './CharacterController';
import { type Deck, surveyDeckY } from './deck';

export const floorY = -0.62;
export const hingeZ = 2.58;
export const rise = floorY - surveyDeckY;
export const rampAngle = Math.acos(-rise / 2.2);
export const rampRun = Math.sqrt(2.2 ** 2 - rise ** 2);
export const rampEnd = hingeZ + rampRun;
export const stations = {
  pilot: { x: -0.85, y: -0.3, z: -1.904 },
  copilot: { x: 0.85, y: -0.3, z: -1.904 },
  gunner: { x: 1.36, y: -0.3, z: 1.64 },
};
export type Station = keyof typeof stations;
const seats = Object.keys(stations) as Station[];
function wall(x: number, z: number, width: number, depth: number) {
  return { center: { x, y: 0.38, z }, half: { x: width / 2, y: 1, z: depth / 2 } };
}
const cabin: Deck = {
  id: 'foundry-tern',
  floor: [{ x: 0, z: -0.2, width: 3.72, depth: 5.6, height: floorY, grade: 0 }],
  obstacles: [
    wall(0, -2.61, 3.8, 0.18),
    wall(0, hingeZ, 3.8, 0.16),
    wall(-1.88, 0, 0.16, 6),
    wall(1.88, 0, 0.16, 6),
    wall(-1.47, 1.03, 0.72, 1.32),
    ...seats.map((id) => wall(stations[id].x, stations[id].z, 0.77, 1.01)),
  ],
};

// Each controller stays in hull coordinates as the flight controller carries the deck.
export class TernDeck {
  private readonly passengers = new Map<string, Station | CharacterController>();
  private readonly input = { ...neutralWalk };
  board(id: string, seat: Station) {
    if (
      !id ||
      this.passengers.has(id) ||
      this.passengers.size >= seats.length ||
      this.occupied(seat)
    )
      return false;
    this.passengers.set(id, seat);
    return true;
  }
  occupied(seat: Station) {
    for (const entry of this.passengers.values()) if (entry === seat) return true;
    return false;
  }
  station(id: string) {
    const p = this.passengers.get(id);
    return typeof p === 'string' ? p : null;
  }
  walker(id: string) {
    const p = this.passengers.get(id);
    return p instanceof CharacterController ? p : null;
  }
  stand(id: string) {
    const seat = this.station(id);
    if (!seat) return false;
    const aft = seat === 'gunner';
    const walker = new CharacterController(
      cabin,
      dogs['crew-pilot'],
      aft ? 0.48 : stations[seat].x * 0.1,
      aft ? 0.6 : -0.68,
      aft ? 0 : Math.PI,
    );
    walker.pose.orbit = walker.pose.yaw;
    walker.pose.pitch = -0.1;
    this.passengers.set(id, walker);
    return true;
  }
  nearest(id: string) {
    const p = this.walker(id)?.pose.position;
    if (!p) return null;
    let best = 1.48;
    let target: Station | null = null;
    for (const key of seats) {
      const seat = stations[key];
      const distance = Math.hypot(p.x - seat.x, p.z - seat.z);
      if (distance < best && !this.occupied(key)) {
        target = key;
        best = distance;
      }
    }
    return target;
  }
  sit(id: string) {
    const seat = this.nearest(id);
    if (!seat) return false;
    this.passengers.set(id, seat);
    return true;
  }
  step(id: string, dt: number, forward: number, right: number, turn: number, look = 0) {
    this.input.forward = forward;
    this.input.right = right;
    this.input.orbit = turn;
    this.input.lookPitch = look * dt * 1.6;
    this.walker(id)?.step(this.input, dt);
  }
}
