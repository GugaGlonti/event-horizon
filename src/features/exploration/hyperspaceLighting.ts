import { TUNNEL_STORM } from './hyperspaceTunnelMotion';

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
    const angle = 1.17 + t * TUNNEL_STORM.bankTurnsPerSecond * 2 * Math.PI;
    out.x = Math.cos(angle) * 7.5;
    out.y = Math.sin(angle) * 7.5;
  } else {
    out.x = Math.sin(t * 0.37 + 0.5) * 7 + Math.sin(t * 0.13) * 1.2;
    out.y = 3.2 + Math.sin(t * 0.29 + 1.5) * 4.8;
  }
  out.z = 5 + Math.sin(t * 0.19) * 2;
  out.pulse = reduced
    ? 0.45
    : 0.2 + (0.5 + Math.sin(t * 2.3 + Math.sin(t * 0.67)) * 0.5) ** 3 * 0.8;
  out.fill = reduced ? 0.35 : 0.2 + (0.5 + Math.sin(t * 1.7 + 2.4) * 0.5) ** 4 * 0.8;
}
