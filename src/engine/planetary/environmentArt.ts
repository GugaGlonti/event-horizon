import type { CelestialDefinition } from '@/engine/world/worldTypes';

export type LinearRgb = readonly [number, number, number];

export function linearRgb(hex: string): LinearRgb {
  const packed = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const value = ((packed >> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(16), channel(8), channel(0)];
}

function ground(vegetation: string, stone: string, sediment: string, frozen: string) {
  return {
    vegetation: linearRgb(vegetation),
    stone: linearRgb(stone),
    sediment: linearRgb(sediment),
    frozen: linearRgb(frozen),
  };
}

export const ENVIRONMENT_ART = {
  meadow: {
    ground: ground('#88aa4b', '#847e70', '#d6bc8b', '#e2edfa'),
    canopy: '#406b31',
    pine: '#2a654c',
    bark: '#a16e51',
    accent: '#ffd078',
    accentSecondary: '#ef8fa4',
    mineral: '#9e93b3',
    shade: '#9bafde',
    cloud: '#fff3de',
    water: '#237f99',
    shallows: '#42cdb1',
    construction: '#f1d8ae',
    trim: '#369b9b',
  },
  coast: {
    ground: ground('#69afa0', '#8198ae', '#e8cea2', '#d9f3f5'),
    canopy: '#4c9d83',
    pine: '#40898a',
    bark: '#a17866',
    accent: '#f9da8f',
    accentSecondary: '#e793b4',
    mineral: '#8098bb',
    shade: '#8faad9',
    cloud: '#e8fcff',
    water: '#2699a8',
    shallows: '#54e2b9',
    construction: '#def1d9',
    trim: '#4e9fbb',
  },
  bloom: {
    ground: ground('#43978d', '#676184', '#ccb593', '#d5e0ef'),
    canopy: '#98669d',
    pine: '#6488be',
    bark: '#744880',
    accent: '#ffc0ac',
    accentSecondary: '#eaa6ef',
    mineral: '#a491da',
    shade: '#a39cdd',
    cloud: '#ffe6f4',
    water: '#397dad',
    shallows: '#56cbbf',
    construction: '#efdae4',
    trim: '#8a72c2',
  },
  mesa: {
    ground: ground('#b4bb78', '#ba6f5c', '#ebaf73', '#f9dab3'),
    canopy: '#789a71',
    pine: '#4c9081',
    bark: '#9e6953',
    accent: '#fbd284',
    accentSecondary: '#ef8c81',
    mineral: '#b17576',
    shade: '#c19bb8',
    cloud: '#ffdfac',
    water: '#759491',
    shallows: '#95b9a2',
    construction: '#f6d5aa',
    trim: '#bc715e',
  },
  glacier: {
    ground: ground('#93b4b8', '#777da6', '#9eb6cd', '#e4edfc'),
    canopy: '#7fa8af',
    pine: '#468b9a',
    bark: '#777892',
    accent: '#8ee2ef',
    accentSecondary: '#c1a9f5',
    mineral: '#88c9dd',
    shade: '#a0a9ef',
    cloud: '#eef3ff',
    water: '#49a5bd',
    shallows: '#7cdde0',
    construction: '#e4eaff',
    trim: '#6e86bd',
  },
  ember: {
    ground: ground('#956b60', '#66576f', '#b58778', '#dbcbb9'),
    canopy: '#a26c6b',
    pine: '#895386',
    bark: '#775062',
    accent: '#ffb57d',
    accentSecondary: '#e67c8f',
    mineral: '#8d638e',
    shade: '#b486bf',
    cloud: '#ffb7a3',
    water: '#9d717b',
    shallows: '#c58e8a',
    construction: '#e3b2a1',
    trim: '#d18462',
  },
  regolith: {
    ground: ground('#98959f', '#9291ab', '#c4b8b0', '#e4e9f2'),
    canopy: '#8b94a3',
    pine: '#709291',
    bark: '#818598',
    accent: '#a4cded',
    accentSecondary: '#b2a8e1',
    mineral: '#969ec7',
    shade: '#aaa6dd',
    cloud: '#eef4ff',
    water: '#527eaa',
    shallows: '#7cbcca',
    construction: '#d9dfed',
    trim: '#7893b3',
  },
  orchard: {
    ground: ground('#a1a54d', '#8f8177', '#cfb689', '#ebecf1'),
    canopy: '#996238',
    pine: '#537343',
    bark: '#816049',
    accent: '#eace7e',
    accentSecondary: '#ca7669',
    mineral: '#9a8673',
    shade: '#9aabc5',
    cloud: '#ffefdf',
    water: '#325e91',
    shallows: '#68ac9f',
    construction: '#e8d4b8',
    trim: '#778b63',
  },
} as const;

export type EnvironmentArt = keyof typeof ENVIRONMENT_ART;

const defaults = {
  temperate: 'meadow',
  oceanic: 'coast',
  desert: 'mesa',
  frozen: 'glacier',
  volcanic: 'ember',
  barren: 'regolith',
  'gas-giant': 'regolith',
} as const;

export function environmentArt(body: CelestialDefinition) {
  return body.artProfile ?? defaults[body.archetype ?? 'barren'];
}
