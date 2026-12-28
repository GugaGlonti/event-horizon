import type { OrbitalGate, OrbitalVessel } from './orbitalTraffic';

const ease = (u: number) => u * u * (3 - 2 * u);
const reverseRun = 180,
  turnRun = 36,
  outward = 47;

// Shared by authority, collision and rendering. Arrival and departure use
// separate profiles so a tail-first push begins with a vertical clearance leg.
export function mantaFlight(
  gate: OrbitalGate,
  phase: OrbitalVessel['phase'],
  u: number,
  distance: number,
  speed: number,
  outer: number,
): Pick<OrbitalVessel, 'position' | 'orientation' | 'velocity' | 'thrust'> {
  const [x, y, z] = gate.position;
  const side = Math.sign(x),
    mouth = Math.sign(z),
    turn = -side * mouth;
  const [, , dock, , , reverse, pivot, depart] = gate.timing;
  let height = 0,
    climb = 0,
    across = 0,
    lateral = 0,
    yaw = gate.yaw,
    thrust = 0;
  switch (phase) {
    case 'inbound':
    case 'alignment':
      height = 13;
      break;
    case 'docking': {
      // Brake and settle vertically while keeping the airlock level.
      const remaining = 1 - u;
      const h = Math.min(1, remaining / 0.84);
      height = 13 * ease(h);
      climb = (-13 * 6 * h * (1 - h)) / (0.84 * dock);
      break;
    }
    case 'reverse': {
      const h = Math.min(1, u / 0.48);
      height = 13 * ease(h);
      climb = (13 * 6 * h * (1 - h)) / (0.48 * reverse);
      const run = Math.max(0, (u - 0.18) / 0.82);
      const f = run ** 1.5;
      distance = reverseRun * ease(f);
      speed = (reverseRun * 6 * f * (1 - f) * 1.5 * Math.sqrt(run)) / (0.82 * reverse);
      thrust = 0.58 * Math.sin(Math.PI * Math.max(0, (u - 0.72) / 0.28)) ** 2;
      break;
    }
    case 'pivot': {
      // The entire hull is clear of the lip before it swings outboard.
      // Drift up and out to keep departing ships off the arrival bearing.
      const a = ease(u),
        rate = (6 * u * (1 - u)) / pivot;
      distance = reverseRun + turnRun * a;
      speed = turnRun * rate;
      height = 13 + 18 * a;
      climb = 18 * rate;
      across = outward * a;
      lateral = outward * rate;
      yaw += turn * Math.PI * a;
      break;
    }
    case 'outbound':
      yaw += turn * Math.PI;
      height = 31;
      across = outward;
      distance = reverseRun + turnRun + (outer - reverseRun - turnRun) * u * u;
      speed = (2 * (outer - reverseRun - turnRun) * u) / depart;
      thrust = ease(Math.min(1, u * 10));
      break;
  }
  return {
    position: [x + side * across, y + height, z + mouth * distance],
    velocity: [side * lateral, climb, mouth * speed],
    orientation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    thrust,
  };
}
