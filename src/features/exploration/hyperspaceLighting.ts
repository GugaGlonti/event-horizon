import { TUNNEL_STORM } from './hyperspaceTunnelMotion';

export function tunnelTime(jump: { flightElapsed: number; variation: number }) {
  return jump.flightElapsed + (jump.variation % 1000) * 0.1;
}

export function bankAngle(time: number) {
  return 1.17 + time * TUNNEL_STORM.bankTurnsPerSecond * 2 * Math.PI;
}

/** The broad luminous crest, before adding the constant blue fill. */
export function bankCrest(time: number) {
  return (0.5 + Math.sin(time * 2.3 + Math.sin(time * 0.67)) * 0.5) ** 3;
}

export interface TunnelLightSample {
  x: number;
  y: number;
  z: number;
  pulse: number;
  fill: number;
}

/** Smooth light pools shared by the cloud shader and the foreground lamps. Reuse the output. */
export function sampleTunnelLights(
  time: number,
  reduced: boolean,
  out: TunnelLightSample,
  covered = true,
) {
  const t = reduced ? 0 : time;
  // Change direction under the white peak, keeping both crossings' original lighting.
  if (covered && !reduced) {
    const angle = bankAngle(t);
    out.x = Math.cos(angle) * 7.5;
    out.y = Math.sin(angle) * 7.5;
  } else {
    out.x = Math.sin(t * 0.37 + 0.5) * 7 + Math.sin(t * 0.13) * 1.2;
    out.y = 3.2 + Math.sin(t * 0.29 + 1.5) * 4.8;
  }
  out.z = 5 + Math.sin(t * 0.19) * 2;
  out.pulse = reduced ? 0.45 : 0.2 + bankCrest(t) * 0.8;
  out.fill = reduced ? 0.35 : 0.2 + (0.5 + Math.sin(t * 1.7 + 2.4) * 0.5) ** 4 * 0.8;
}
