import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';

// Seconds per trim pulse, nozzle scale, plume length in metres, expansion,
// jet pitch ratio, collar facets and ceramic finish. Pairs use identical valves.
function profile(
  period: number,
  scale: number,
  length: number,
  spread: number,
  pitch: number,
  facets: number,
  finish: number,
) {
  return { period, scale, length, spread, pitch, facets, finish };
}

export const thrusterProfiles = {
  // Meridian — flush collars, from the forgiving trainer to the pursuit airframe.
  osprey: profile(0.218, 0.9, 1.57, 1.09, 0.96, 12, 0x508592),
  peregrine: profile(0.19, 1, 1.93, 1, 1, 12, 0x5c9fae),
  swift: profile(0.154, 0.94, 1.82, 0.78, 1.14, 10, 0x71a1b5),
  // Aster — small ceramic jets. The interferometer trims more gently than the scout.
  finch: profile(0.136, 0.84, 1.42, 1.2, 1.27, 16, 0xe9e5d8),
  parallax: profile(0.181, 0.92, 1.64, 0.73, 1.08, 16, 0xb5ccda),
  wayfarer: profile(0.206, 0.87, 1.51, 0.89, 1.18, 14, 0xd7e2e0),
  // Cinder — armored rims and a pronounced ignition transient.
  harrow: profile(0.169, 1.03, 2.06, 0.82, 1.04, 8, 0xaa3e2e),
  bastion: profile(0.23, 1.14, 2.18, 1.05, 0.86, 8, 0xc15537),
  rampart: profile(0.248, 1.18, 2.39, 0.92, 0.78, 10, 0x803124),
  // Foundry — broad service collars and slower pressure decay on the cargo hulls.
  gantry: profile(0.276, 1.16, 2.24, 1.31, 0.71, 6, 0xd18d37),
  tern: profile(0.251, 1.15, 2.31, 1.24, 0.8, 8, 0xe39c42),
  mule: profile(0.26, 1.22, 2.12, 1.14, 0.75, 6, 0xf6a736),
  nomad: profile(0.295, 1.2, 2.33, 1.22, 0.67, 8, 0xd77826),
} satisfies Record<ShipModelId, ReturnType<typeof profile>>;

export function fittedThrusters(model: ShipModelId, upgraded: boolean) {
  const base = thrusterProfiles[model];
  const maker = SHIP_MODELS[model].manufacturer;
  return {
    ...base,
    model,
    period: base.period * (upgraded ? 0.85 : 1),
    pitch: base.pitch * (upgraded ? 1.07 : 1),
    length: base.length * (upgraded ? 1.12 : 1),
    flash: maker === 'cinder' ? 0.95 : maker === 'aster' ? 0.46 : 0.73,
    decay: maker === 'foundry' ? 0.195 : maker === 'aster' ? 0.12 : 0.155,
  };
}

export type ThrusterProfile = ReturnType<typeof fittedThrusters>;
