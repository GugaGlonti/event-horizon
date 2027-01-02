import {
  extendedCell,
  type Firearm,
  firearms,
  isSidearm,
  models,
} from '@/engine/characters/groundWeapons';
import { brass, edge, fittingsBuilder, iron, recess, rubber, steel } from './equipmentGeometry';

export const glow = { Plasma: '#ff802e', Pulse: '#50edff', Laser: '#ff4346' };
const ceramic: Record<Firearm, string> = {
  pistol: '#b6c8cd',
  patrol: '#505968',
  wasp: '#e8ac34',
  outlaw: '#d18547',
  nova: '#d6e0e0',
  rifle: '#83988c',
  scout: '#cedadb',
  raptor: '#6ba589',
  cerberus: '#b94e29',
  tempest: '#7185ca',
  vulcan: '#c58a38',
};

export function receiverWidth(id: Firearm) {
  if (id === 'nova' || id === 'vulcan' || id === 'cerberus') return 0.084;
  return isSidearm(id) ? 0.061 : 0.068;
}

function chassis(id: Firearm) {
  const body = fittingsBuilder(),
    cycle = fittingsBuilder(),
    optic = fittingsBuilder(),
    vanes = fittingsBuilder();
  const { rail, plate, bore, pin, strip } = body;
  const w = firearms[id],
    length = w.barrel,
    side = isSidearm(id),
    shell = ceramic[id],
    light = glow[w.energy];
  const width = receiverWidth(id),
    half = width / 2;
  const nose = side ? 0.213 : 0.354;
  // A padded transverse bar and fork match the existing jaw and hand contacts.
  plate(0, 0, 0, 0.142, 0.03, 0.044, rubber);
  for (const s of [-1, 1]) {
    plate(s * 0.069, 0, 0, 0.011, 0.04, 0.055, steel);
    plate(s * 0.034, 0, -0.034, 0.009, 0.029, 0.063, iron);
    pin(s * 0.075, 0, 0, 0.004, 0.015, brass);
    strip(s * 0.034, 0.017, -0.045, 0.007, 0.002, 0.025, edge);
  }
  for (let i = -3; i <= 3; i++) strip(i * 0.011, 0.015, 0, 0.002, 0.001, 0.031, iron);
  rail(0, -0.005, -(nose + 0.052) / 2, width - 0.006, side ? 0.052 : 0.066, nose - 0.052, iron);
  rail(0, -0.029, -0.124, width - 0.013, 0.017, 0.114, rubber);
  for (const s of [-1, 1]) {
    plate(s * (half - 0.002), 0.002, -0.117, 0.005, 0.041, 0.117, shell);
    plate(s * (half + 0.001), 0.003, -0.117, 0.002, 0.024, 0.094, recess);
    // Exposed edges on the rubbed corners of the painted receiver.
    for (const z of [-0.082, -0.141, -0.153])
      strip(s * (half + 0.0006), 0.02, z, 0.0007, 0.0015, 0.008, edge);
    strip(s * (half + 0.001), -0.015, -0.116, 0.003, 0.003, 0.067, light, 0, true);
    for (const z of [-0.067, -0.167]) {
      pin(s * (half + 0.001), 0.005, z, 0.003, 0.008, steel);
      pin(s * (half + 0.003), 0.005, z, 0.001, 0.004, recess);
    }
  }
  if (id === 'pistol') {
    // Short slide, stepped muzzle shoulder and a low, hooded front sight.
    rail(0, -0.008, -0.25, 0.056, 0.042, 0.101, iron, 0.77);
    bore(0, 0, -0.29, 0.032, 0.066, steel);
    cycle.rail(0, 0.026, -0.175, 0.062, 0.032, 0.229, shell, 0.83);
    cycle.rail(0, 0.028, -0.286, 0.051, 0.023, 0.023, steel, 0.74);
    cycle.plate(0, 0.046, -0.272, 0.009, 0.013, 0.024, iron);
    cycle.strip(0, 0.049, -0.266, 0.0095, 0.005, 0.008, brass);
    for (const s of [-1, 1]) {
      cycle.plate(s * 0.028, 0.026, -0.118, 0.009, 0.024, 0.094, steel);
      for (let j = 0; j < 5; j++)
        cycle.strip(s * 0.033, 0.027, -0.085 - 0.012 * j, 0.002, 0.019, 0.005, recess, 0.34);
      cycle.strip(s * 0.027, 0.027, -0.222, 0.003, 0.006, 0.071, iron);
    }
  } else if (id === 'rifle') {
    rail(0, 0.029, -0.206, width, 0.026, 0.29, shell, 0.91);
    rail(0, -0.003, -0.375, 0.055, 0.06, 0.133, iron, 0.68);
    bore(0, 0, -0.596, 0.034, 0.344, steel, 0.68);
    bore(0, 0, -0.789, 0.04, 0.091, iron, 1.19);
    for (const z of [-0.429, -0.456, -0.726, -0.748, -0.803]) bore(0, 0, z, 0.041, 0.009, steel);
    for (const s of [-1, 1]) {
      plate(s * 0.033, 0.003, -0.267, 0.006, 0.047, 0.152, shell);
      for (let j = 0; j < 6; j++)
        strip(s * 0.0365, 0.006, -0.237 - 0.016 * j, 0.002, 0.023, 0.008, recess, -0.45);
    }
    cycle.pin(-0.046, 0.009, -0.205, 0.052, 0.014, steel);
    cycle.pin(-0.071, 0.009, -0.205, 0.023, 0.028, rubber);
    // A pivoted optical assembly sits between two receiver shoes.
    for (const z of [-0.131, -0.276]) {
      plate(0, 0.045, z, 0.043, 0.018, 0.036, iron);
      optic.plate(0, 0.019, z, 0.018, 0.038, 0.023, steel);
      optic.bore(0, 0.044, z, 0.052, 0.018, steel);
    }
    optic.bore(0, 0.044, -0.209, 0.041, 0.253, rubber);
    optic.bore(0, 0.044, -0.332, 0.042, 0.075, iron, 1.55);
    optic.bore(0, 0.044, -0.366, 0.067, 0.017, rubber);
    optic.bore(0, 0.044, -0.375, 0.049, 0.003, '#28566a');
    optic.bore(0, 0.044, -0.096, 0.051, 0.061, iron);
    optic.bore(0, 0.044, -0.067, 0.056, 0.014, rubber);
    optic.bore(0, 0.044, -0.06, 0.039, 0.002, '#27879a');
    for (const z of [-0.081, -0.107, -0.187, -0.211, -0.353])
      optic.bore(0, 0.044, z, 0.053, 0.005, steel);
    optic.pin(0, 0.044, -0.199, 0.068, 0.025, iron);
    optic.plate(0, 0.068, -0.199, 0.024, 0.017, 0.025, rubber);
  } else {
    // Each receiver has a separate moving slide, charging rail or pump.
    const slide = side ? 0.118 : 0.229;
    rail(0, 0.026, -0.058 - slide / 2, width - 0.004, 0.022, slide, shell, 0.94);
    if (id !== 'cerberus')
      (id === 'nova' ? body : cycle).rail(0, 0.038, -0.122, 0.027, 0.009, 0.118, steel);
    if (!side)
      for (const sign of [-1, 1]) {
        plate(sign * half, 0.002, -0.27, 0.005, 0.049, 0.153, shell);
        for (let i = 0; i < 5; i++)
          strip(
            sign * (half + 0.003),
            0.011,
            -0.232 - 0.02 * i,
            0.002,
            0.025,
            0.009,
            recess,
            -0.38,
          );
        strip(sign * (half + 0.003), -0.011, -0.269, 0.002, 0.004, 0.094, light, 0, true);
      }
    function sight(distance: number, height: number) {
      plate(0, height * 0.44, -distance, 0.026, height * 0.77, 0.051, iron);
      bore(0, height, -distance, 0.043, 0.074, rubber);
      bore(0, height, -distance + 0.035, 0.046, 0.013, steel);
      bore(0, height, -distance + 0.042, 0.032, 0.003, '#236178');
      bore(0, height, -distance - 0.037, 0.034, 0.003, '#2b7286');
    }
    switch (id) {
      case 'patrol':
        bore(0, 0, -0.268, 0.038, 0.193, steel);
        bore(0, 0, -0.296, 0.057, 0.127, rubber, 0.91);
        for (const z of [-0.208, -0.241, -0.338]) bore(0, 0, z, 0.059, 0.006, steel);
        for (let j = 0; j < 7; j++) bore(0, 0, -0.26 - j * 0.01, 0.057, 0.004, iron);
        plate(0, 0.034, -0.2, 0.009, 0.014, 0.024, steel);
        break;
      case 'outlaw':
        rail(0, 0.052, -0.239, 0.044, 0.024, 0.153, iron, 0.81);
        rail(0, 0.066, -0.236, 0.029, 0.008, 0.113, brass);
        bore(0, 0, -0.322, 0.041, 0.125, steel);
        rail(0, 0.022, -0.323, 0.041, 0.062, 0.105, shell, 0.69);
        plate(0, 0.054, -0.365, 0.009, 0.023, 0.02, iron);
        bore(0, 0, -0.275, 0.111, 0.008, rubber);
        for (const s of [-1, 1]) plate(s * 0.025, 0.034, -0.167, 0.009, 0.058, 0.027, brass, -0.48);
        break;
      case 'wasp':
        rail(0, 0, -0.204, 0.054, 0.072, 0.062, shell, 0.75);
        bore(0, 0, -0.248, 0.035, 0.068, iron);
        for (let i = 0; i < 3; i++) bore(0, 0, -0.238 - i * 0.007, 0.04, 0.004, steel);
        for (const sign of [-1, 1]) {
          plate(sign * 0.017, 0.055, -0.112, 0.006, 0.029, 0.041, iron, -0.29);
          strip(sign * 0.029, 0, -0.203, 0.004, 0.028, 0.009, rubber, 0.4);
        }
        plate(0, 0.069, -0.107, 0.038, 0.006, 0.036, iron, -0.29);
        break;
      case 'nova':
        bore(0, 0, -0.266, 0.057, 0.165, light, 1, true);
        for (let i = 0; i < 7; i++) cycle.bore(0, 0, -0.213 - i * 0.017, 0.076, 0.011, brass);
        bore(0, 0, -0.331, 0.089, 0.027, iron, 0.74);
        for (const sign of [-1, 1]) {
          rail(sign * 0.035, -0.028, -0.262, 0.018, 0.036, 0.154, shell, 0.76);
          vanes.plate(sign * 0.032, 0.038, -0.26, 0.023, 0.03, 0.146, shell);
          vanes.strip(sign * 0.044, 0.043, -0.26, 0.002, 0.005, 0.087, light, 0, true);
        }
        break;
      case 'scout':
        sight(0.209, 0.077);
        rail(0, 0.014, -0.355, 0.067, 0.088, 0.117, shell, 0.68);
        for (const sign of [-1, 1]) {
          rail(0, 0.027 * sign, -0.56, 0.036, 0.023, 0.333, steel, 0.8);
          rail(0, 0.039 * sign, -0.553, 0.04, 0.009, 0.307, shell, 0.75);
          strip(0.018, 0.021 * sign, -0.52, 0.002, 0.004, 0.174, light, 0, true);
        }
        rail(0, 0, -0.714, 0.053, 0.092, 0.057, iron, 0.67);
        break;
      case 'raptor':
        sight(0.155, 0.066);
        bore(0, 0, -0.493, 0.03, 0.313, steel);
        rail(0, -0.003, -0.419, 0.066, 0.059, 0.181, shell, 0.78);
        for (let i = 0; i < 6; i++) bore(0, 0, -0.521 - i * 0.012, 0.044, 0.006, iron);
        for (const sign of [-1, 1])
          for (let i = 0; i < 4; i++)
            strip(sign * 0.031, 0.001, -0.361 - i * 0.023, 0.005, 0.009, 0.016, rubber);
        plate(0, 0.029, -0.493, 0.017, 0.041, 0.015, iron);
        rail(0, -0.033, -0.373, 0.043, 0.026, 0.172, rubber);
        break;
      case 'cerberus':
        // Clustered plasma shroud around the central firing axis.
        for (const sign of [-1, 1]) {
          bore(0, sign * 0.028, -0.467, 0.052, 0.25, iron);
          bore(0, sign * 0.028, -0.587, 0.057, 0.047, steel);
          bore(0, sign * 0.028, -0.61, 0.043, 0.007, recess);
          bore(0, sign * 0.028, -0.614, 0.025, 0.002, light, 1, true);
        }
        rail(0, 0.057, -0.439, 0.036, 0.012, 0.235, iron);
        plate(0, 0.069, -0.531, 0.014, 0.016, 0.024, brass);
        cycle.plate(0, -0.047, -0.466, 0.078, 0.057, 0.134, rubber, 0.05);
        for (let i = 0; i < 6; i++)
          cycle.plate(0, -0.05, -0.413 - i * 0.02, 0.082, 0.054, 0.008, shell, 0.05);
        break;
      case 'tempest':
        bore(0, 0, -0.517, 0.024, 0.345, steel);
        for (const sign of [-1, 1]) {
          rail(0, sign * 0.036, -0.474, 0.05, 0.028, 0.294, shell, 0.68);
          rail(0, sign * 0.032, -0.632, 0.035, 0.021, 0.057, iron, 0.78);
          for (let i = 0; i < 3; i++)
            strip(0.024, 0.036 * sign, -0.37 - i * 0.043, 0.004, 0.008, 0.028, light, 0, true);
        }
        rail(0, 0, -0.665, 0.042, 0.076, 0.044, iron, 0.73);
        plate(0, 0.059, -0.245, 0.027, 0.011, 0.158, rubber);
        for (const z of [-0.18, -0.311]) plate(0, 0.044, z, 0.022, 0.033, 0.02, steel, 0.35);
        break;
      case 'vulcan':
        rail(0, -0.009, -0.369, 0.076, 0.081, 0.166, shell, 0.77);
        for (const z of [-0.143, -0.337]) plate(0, 0.067, z, 0.022, 0.064, 0.026, steel, 0.24);
        rail(0, 0.096, -0.235, 0.035, 0.024, 0.213, rubber);
        bore(0, 0, -0.611, 0.045, 0.367, steel);
        for (let i = 0; i < 9; i++) {
          bore(0, 0, -0.466 - i * 0.027, 0.068, 0.011, iron);
          vanes.plate(0, 0.036, -0.466 - i * 0.027, 0.047, 0.021, 0.011, iron, -0.3);
        }
        bore(0, 0, -0.747, 0.067, 0.064, rubber, 0.73);
        bore(0, 0, -0.72, 0.068, 0.009, brass);
        break;
    }
  }
  // A dark collar surrounds a recessed aperture. No painted rim past the shot origin.
  bore(0, 0, -length + 0.018, 0.044, 0.033, rubber);
  bore(0, 0, -length + 0.012, 0.045, 0.004, brass);
  bore(0, 0, -length + 0.004, 0.033, 0.006, steel);
  bore(0, 0, -length + 0.0025, 0.026, 0.004, recess);

  return { body: body.parts, cycle: cycle.parts, optic: optic.parts, vanes: vanes.parts };
}

function powerCell(id: Firearm) {
  const cell = fittingsBuilder();
  const side = isSidearm(id),
    drum = id === 'outlaw';
  const deep = extendedCell(id);
  const height = deep ? 0.139 : side ? 0.078 : 0.09;
  const width = id === 'vulcan' ? 0.106 : side ? 0.039 : 0.045,
    depth = id === 'vulcan' ? 0.112 : 0.065;
  if (drum) {
    cell.bore(0, 0, 0, 0.112, 0.087, steel);
    cell.bore(0, 0, 0, 0.099, 0.094, iron);
    for (let i = 0; i < 6; i++)
      cell.bore(
        0.037 * Math.cos((i * Math.PI) / 3),
        0.037 * Math.sin((i * Math.PI) / 3),
        0,
        0.024,
        0.098,
        rubber,
      );
  } else {
    cell.plate(0, 0, 0, width, height, depth, iron);
    cell.plate(0, -height * 0.42, 0, width + 0.008, 0.017, depth + 0.005, rubber);
    for (const s of [-1, 1]) {
      cell.plate(s * width * 0.5, 0, 0, 0.004, height * 0.63, depth * 0.84, ceramic[id]);
      for (let j = -1; j <= 1; j++)
        cell.strip(s * (width * 0.5 + 0.002), 0, j * 0.011, 0.002, height * 0.41, 0.004, iron);
    }
  }
  return {
    parts: cell.parts,
    y: drum ? 0 : -0.025 - height * 0.5,
    z: drum ? -0.225 : side ? -0.132 : -0.188,
    angle: id === 'raptor' ? -0.26 : id === 'wasp' ? 0.14 : 0,
  };
}

export const assemblies = new Map(
  models.map((id) => [id, { ...chassis(id), cell: powerCell(id) }]),
);
export const weaponBodies = new Map(models.map((id) => [id, assemblies.get(id)?.body ?? []]));
