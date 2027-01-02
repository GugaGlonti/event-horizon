import type { Position3 } from '@/engine/world/worldTypes';

export const MANUFACTURERS = {
  meridian: {
    name: 'Meridian Aeronautics',
    identity: 'Porcelain flight surfaces, swept fins and teal identification panels.',
  },
  foundry: {
    name: 'Foundry Cooperative',
    identity: 'Replaceable service pods, amber safety panels and exposed structural members.',
  },
  aster: {
    name: 'Aster Instrumentworks',
    identity: 'Curved observation bridges, forward sensor surfaces and insulated ceramic skins.',
  },
  cinder: {
    name: 'Cinder Armory',
    identity:
      'Deep armored sidewalls, recessed controls, ceramic guards and replaceable oxide-red panels.',
  },
} as const;

export const SLOT_IDS = [
  'engine',
  'thrusters',
  'shield',
  'reactor',
  'cooling',
  'drive',
  'sensor',
  'weapon',
  'armor',
  'cargo',
] as const;
export type SlotId = (typeof SLOT_IDS)[number];
export type EquipmentSize = 1 | 2 | 3;

interface Equipment {
  name: string;
  slot: SlotId;
  size: EquipmentSize;
  mass: number;
  price: number;
  draw: number;
  rating: number;
  notes: string;
  asset?: string;
}

export const EQUIPMENT = {
  'pulse-drive': {
    name: 'M8 Pulse Engine',
    slot: 'engine',
    size: 1,
    mass: 2,
    price: 750,
    draw: 15,
    rating: 1,
    notes: 'Balanced flight and boost response.',
  },
  'sprint-drive': {
    name: 'M11 Sprint Engine',
    asset: 'meridian-sprint-sleeve',
    slot: 'engine',
    size: 1,
    mass: 2.4,
    price: 1600,
    draw: 24,
    rating: 1.24,
    notes: 'Higher thrust and speed at greater mass and power draw.',
  },
  'haul-drive': {
    name: 'R-17 Haul Engine',
    slot: 'engine',
    size: 2,
    mass: 3.6,
    price: 1550,
    draw: 28,
    rating: 1.09,
    notes: 'Steady industrial thrust for heavier hulls.',
  },
  'vector-jets': {
    name: 'J2 Vector Thrusters',
    slot: 'thrusters',
    size: 1,
    mass: 0.55,
    price: 300,
    draw: 5,
    rating: 1,
    notes: 'Standard rotation and maneuvering jets.',
  },
  'oversteer-jets': {
    name: 'J5 Control Thrusters',
    slot: 'thrusters',
    size: 1,
    mass: 0.8,
    price: 950,
    draw: 10,
    rating: 1.24,
    notes: 'Stronger translation jets and angular response.',
  },
  'aegis-screen': {
    name: 'Aegis Screen',
    slot: 'shield',
    size: 1,
    mass: 0.8,
    price: 500,
    draw: 12,
    rating: 1,
    notes: 'Balanced shield capacity and recovery.',
  },
  'bastion-screen': {
    name: 'Bastion Screen',
    slot: 'shield',
    size: 1,
    mass: 1.3,
    price: 1200,
    draw: 21,
    rating: 1.42,
    notes: 'More shield capacity with a longer recovery delay.',
  },
  'renew-screen': {
    name: 'Renew Screen',
    slot: 'shield',
    size: 1,
    mass: 0.9,
    price: 1150,
    draw: 16,
    rating: 0.85,
    notes: 'Lower capacity with faster recharge.',
  },
  'arc-core': {
    name: 'Arc Reactor',
    slot: 'reactor',
    size: 1,
    mass: 1,
    price: 500,
    draw: 0,
    rating: 62,
    notes: 'Provides 62 units of continuous power.',
  },
  'flux-core': {
    name: 'Flux Reactor',
    slot: 'reactor',
    size: 1,
    mass: 1.4,
    price: 1800,
    draw: 0,
    rating: 88,
    notes: 'Provides 88 units of continuous power.',
  },
  'haul-core': {
    name: 'Ridge Reactor',
    slot: 'reactor',
    size: 2,
    mass: 1.8,
    price: 1250,
    draw: 0,
    rating: 98,
    notes: 'Heavy industrial reactor with 98 units of capacity.',
  },
  'loop-radiator': {
    name: 'Loop Radiator',
    slot: 'cooling',
    size: 1,
    mass: 0.45,
    price: 220,
    draw: 2,
    rating: 19,
    notes: 'Dissipates 19 heat units per second.',
  },
  'fin-radiator': {
    name: 'Fin Radiator',
    slot: 'cooling',
    size: 1,
    mass: 0.7,
    price: 680,
    draw: 4,
    rating: 29,
    notes: 'Faster cooling for sustained combat.',
  },
  'fold-coil': {
    name: 'Fold Coil',
    slot: 'drive',
    size: 1,
    mass: 0.75,
    price: 600,
    draw: 5,
    rating: 1,
    notes: 'Standard hyperspace drive.',
  },
  'survey-array': {
    name: 'Survey Array',
    slot: 'sensor',
    size: 1,
    mass: 0.25,
    price: 230,
    draw: 3,
    rating: 3500,
    notes: 'Tracks local contacts out to 3.5 km.',
  },
  'longscan-array': {
    name: 'Longscan Array',
    slot: 'sensor',
    size: 1,
    mass: 0.45,
    price: 770,
    draw: 6,
    rating: 4800,
    notes: 'Extends combat contact tracking to 4.8 km.',
  },
  'pulse-cannon': {
    name: 'P12 Pulse Cannon',
    slot: 'weapon',
    size: 1,
    mass: 1,
    price: 510,
    draw: 8,
    rating: 3.1,
    notes: 'Balanced cadence and damage. Uses reactor power.',
  },
  repeater: {
    name: 'I6 Beam Repeater',
    asset: 'cinder-i6-repeater',
    slot: 'weapon',
    size: 1,
    mass: 1.15,
    price: 1270,
    draw: 13,
    rating: 3.6,
    notes: 'Fast, low-damage bursts with high heat buildup.',
  },
  'heavy-cannon': {
    name: 'H24 Arc Cannon',
    asset: 'cinder-h24-cannon',
    slot: 'weapon',
    size: 2,
    mass: 2.4,
    price: 1550,
    draw: 16,
    rating: 9,
    notes: 'Heavy, slow bolts and extended reach.',
  },
  'ceramic-armor': {
    name: 'Ceramic Armor Skin',
    slot: 'armor',
    size: 1,
    mass: 0.9,
    price: 850,
    draw: 0,
    rating: 24,
    notes: 'Adds 24 hull points and increases loaded mass.',
  },
  'cargo-pod': {
    name: 'Reinforced Cargo Pod',
    slot: 'cargo',
    size: 2,
    mass: 2.5,
    price: 630,
    draw: 0,
    rating: 18,
    notes: 'Adds 18 tonnes of carrying capacity and changes handling.',
  },
} as const satisfies Record<string, Equipment>;
export type EquipmentId = keyof typeof EQUIPMENT;

export const SHIP_CLASSES = ['Single-seat', 'Multi-seat', 'Capital'] as const;
export type ShipClass = (typeof SHIP_CLASSES)[number];

export interface ShipModel {
  name: string;
  manufacturer: keyof typeof MANUFACTURERS;
  class: Exclude<ShipClass, 'Capital'>;
  specialty: string;
  role:
    | 'Interceptor'
    | 'Shuttle'
    | 'Freighter'
    | 'Explorer'
    | 'Heavy fighter'
    | 'Medium fighter'
    | 'Multirole'
    | 'Light fighter';
  description: string;
  asset: string;
  dimensions: Position3;
  camera: Position3;
  chase: Position3;
  paintRegions: readonly [string, string, string];
  hull: number;
  dryMass: number;
  maxMass: number;
  cargo: number;
  crew: number;
  shieldBase: number;
  agility: number;
  acceleration: number;
  speed: number;
  atmosphere: number;
  price: number;
  insurance: number;
  /** A shared sweep envelope in metres, independent of graphical detail. */
  radius: number;
  hardpoints: readonly [Position3, Position3];
  mandatory: Readonly<Record<Exclude<SlotId, 'armor' | 'cargo'>, EquipmentId>>;
  slots: Readonly<Partial<Record<SlotId, EquipmentSize>>>;
}
const small: ShipModel['slots'] = {
  engine: 1,
  thrusters: 1,
  shield: 1,
  reactor: 1,
  cooling: 1,
  drive: 1,
  sensor: 1,
  weapon: 1,
  armor: 1,
};
const scout: ShipModel['mandatory'] = {
  engine: 'pulse-drive',
  thrusters: 'vector-jets',
  shield: 'aegis-screen',
  reactor: 'arc-core',
  cooling: 'loop-radiator',
  drive: 'fold-coil',
  sensor: 'survey-array',
  weapon: 'pulse-cannon',
};

export const SHIP_MODELS = {
  peregrine: {
    name: 'P-8 Peregrine',
    manufacturer: 'meridian',
    class: 'Single-seat',
    role: 'Interceptor',
    specialty: 'Fast pursuit',
    description:
      'Meridian’s swept twin-boom interceptor trades armor and carrying space for quick steering and rapid acceleration.',
    asset: 'meridian-peregrine',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [7.527, 2.10707, 7.72503],
    camera: [0, 0.82, -1.57],
    chase: [0, 3.8, 15],
    hull: 100,
    dryMass: 6.2,
    maxMass: 15,
    cargo: 2,
    crew: 1,
    shieldBase: 100,
    speed: 1,
    acceleration: 1,
    atmosphere: 1,
    agility: 1,
    radius: 5,
    price: 5600,
    insurance: 640,
    hardpoints: [
      [-2.83, -0.38, 0.37],
      [2.83, -0.38, 0.37],
    ],
    mandatory: scout,
    slots: small,
  },
  tern: {
    name: 'T-36 Tern',
    manufacturer: 'foundry',
    class: 'Multi-seat',
    role: 'Shuttle',
    specialty: 'Crew extraction',
    description:
      'Twin flight stations flank a clear aisle to the stern ramp. A third crew member operates the dorsal gun from the aft console.',
    asset: 'foundry-tern',
    paintRegions: ['SafetyAmber', 'Composite', 'Aluminum'],
    dimensions: [8.40786, 2.99007, 7.33509],
    camera: [-0.85, 0.32, -2.04],
    chase: [0, 4.7, 17.5],
    hull: 142,
    dryMass: 11.6,
    maxMass: 28,
    cargo: 10,
    crew: 3,
    shieldBase: 108,
    speed: 0.86,
    acceleration: 0.88,
    atmosphere: 0.94,
    agility: 0.82,
    radius: 5,
    price: 11600,
    insurance: 1250,
    hardpoints: [
      [-2.86, -0.21, -2.87],
      [2.86, -0.21, -2.87],
    ],
    mandatory: { ...scout, engine: 'haul-drive', reactor: 'haul-core' },
    slots: { ...small, engine: 2, reactor: 2, weapon: 2, cargo: 2 },
  },
  mule: {
    name: 'M-42 Mule',
    manufacturer: 'foundry',
    class: 'Single-seat',
    role: 'Freighter',
    specialty: 'Industrial hauling',
    description:
      'A protected cargo spine, heavy pressure bridge and widely spaced drive pods give the Mule better endurance at the cost of response.',
    asset: 'foundry-mule',
    paintRegions: ['SafetyAmber', 'Composite', 'Aluminum'],
    dimensions: [6.0341, 2.2839, 7.25001],
    camera: [0, 0.93, -2.28],
    chase: [0, 4.7, 17.5],
    hull: 162,
    dryMass: 12.8,
    maxMass: 32,
    cargo: 16,
    crew: 1,
    shieldBase: 115,
    speed: 0.78,
    acceleration: 0.83,
    atmosphere: 0.83,
    agility: 0.76,
    radius: 5,
    price: 8100,
    insurance: 1060,
    hardpoints: [
      [-2.7, -0.38, 0.37],
      [2.7, -0.38, 0.37],
    ],
    mandatory: { ...scout, engine: 'haul-drive', reactor: 'haul-core' },
    slots: { ...small, engine: 2, reactor: 2, weapon: 2, cargo: 2 },
  },
  wayfarer: {
    name: 'W-17 Wayfarer',
    manufacturer: 'aster',
    class: 'Single-seat',
    role: 'Explorer',
    specialty: 'Survey and long-range detection',
    description:
      'Forward-swept sensor spars bracket a panoramic pressure bridge. The Wayfarer tracks contacts at range and flies steadily through an atmosphere.',
    asset: 'aster-wayfarer',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [7.063, 2.54776, 6.65494],
    camera: [0, 1.02, -1.47],
    chase: [0, 4.65, 16.8],
    hull: 114,
    dryMass: 7.6,
    maxMass: 18.5,
    cargo: 7,
    crew: 1,
    shieldBase: 102,
    speed: 0.91,
    acceleration: 0.9,
    atmosphere: 1.2,
    agility: 0.94,
    radius: 5,
    price: 7300,
    insurance: 890,
    hardpoints: [
      [-2.67, 0.27, -0.93],
      [2.67, 0.27, -0.93],
    ],
    mandatory: { ...scout, sensor: 'longscan-array', shield: 'renew-screen', reactor: 'flux-core' },
    slots: { ...small, cargo: 2 },
  },
  bastion: {
    name: 'B-61 Bastion',
    manufacturer: 'cinder',
    class: 'Single-seat',
    role: 'Heavy fighter',
    specialty: 'Armored assault',
    description:
      'A protected command deck sits between thick armor cheeks. Integrated cannon sleeves and a high-output reactor trade agility for sustained forward fire.',
    asset: 'cinder-bastion',
    paintRegions: ['OxideRed', 'Composite', 'Porcelain'],
    dimensions: [6.707, 2.51741, 7.10492],
    camera: [0, 1.03, -1.26],
    chase: [0, 4.3, 17.4],
    hull: 182,
    dryMass: 11.6,
    maxMass: 26,
    cargo: 3,
    crew: 1,
    shieldBase: 110,
    speed: 0.84,
    acceleration: 0.9,
    atmosphere: 0.78,
    agility: 0.72,
    radius: 5,
    price: 11200,
    insurance: 1530,
    hardpoints: [
      [-2.05, -0.11, -3.47],
      [2.05, -0.11, -2.99],
    ],
    mandatory: {
      ...scout,
      engine: 'haul-drive',
      reactor: 'haul-core',
      weapon: 'heavy-cannon',
      cooling: 'fin-radiator',
      shield: 'bastion-screen',
    },
    slots: { ...small, engine: 2, reactor: 2, weapon: 2 },
  },
  osprey: {
    name: 'O-12 Osprey',
    manufacturer: 'meridian',
    class: 'Single-seat',
    role: 'Light fighter',
    specialty: 'Fast atmospheric patrol',
    description:
      'One centerline exhaust and thin swept wings keep the Osprey light. It turns quickly and retains control well in dense air, with a lightly protected cockpit.',
    asset: 'meridian-osprey',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [6.345, 2.1293, 7.015],
    camera: [0, 0.86, -0.92],
    chase: [0, 3.45, 14.8],
    hull: 78,
    dryMass: 4.9,
    maxMass: 13.5,
    cargo: 1,
    crew: 1,
    shieldBase: 78,
    speed: 1.09,
    acceleration: 1.12,
    atmosphere: 1.28,
    agility: 1.13,
    radius: 5,
    price: 5900,
    insurance: 690,
    hardpoints: [
      [-1.28, -0.17, 0.49],
      [1.28, -0.17, 0.49],
    ],
    mandatory: { ...scout, thrusters: 'oversteer-jets' },
    slots: small,
  },
  gantry: {
    name: 'G-44 Gantry',
    manufacturer: 'foundry',
    class: 'Single-seat',
    role: 'Multirole',
    specialty: 'Maintenance and heavy lift',
    description:
      'A crane bridge and exposed portal truss leave the underside open for industrial work. Wide landing pontoons and strong lateral jets favour controlled approaches.',
    asset: 'foundry-gantry',
    paintRegions: ['SafetyAmber', 'MarinePaint', 'Aluminum'],
    dimensions: [6.439, 2.551, 6.70243],
    camera: [0, 1.17, -1.63],
    chase: [0, 4.5, 17.8],
    hull: 148,
    dryMass: 10.1,
    maxMass: 34,
    cargo: 23,
    crew: 1,
    shieldBase: 98,
    speed: 0.73,
    acceleration: 0.76,
    atmosphere: 0.96,
    agility: 0.88,
    radius: 5,
    price: 9200,
    insurance: 1250,
    hardpoints: [
      [-2.31, -0.34, -2.89],
      [2.31, -0.34, -2.89],
    ],
    mandatory: {
      ...scout,
      engine: 'haul-drive',
      reactor: 'haul-core',
      thrusters: 'oversteer-jets',
    },
    slots: { ...small, engine: 2, reactor: 2, cargo: 2 },
  },
  parallax: {
    name: 'P-63 Parallax',
    manufacturer: 'aster',
    class: 'Single-seat',
    role: 'Explorer',
    specialty: 'Long-baseline exploration',
    description:
      'Twin spectrometers ride forward on an open truss around the observation pod. Heavy survey equipment gives it less angular response than the smaller Wayfarer.',
    asset: 'aster-parallax',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [7.347, 2.3638, 7.665],
    camera: [0, 1.08, -1.36],
    chase: [0, 4.7, 18],
    hull: 127,
    dryMass: 9.3,
    maxMass: 23,
    cargo: 10,
    crew: 1,
    shieldBase: 112,
    speed: 0.85,
    acceleration: 0.89,
    atmosphere: 1.13,
    agility: 0.84,
    radius: 5,
    price: 9950,
    insurance: 1350,
    hardpoints: [
      [-0.55, -0.29, -2.21],
      [0.55, -0.29, -2.21],
    ],
    mandatory: {
      ...scout,
      sensor: 'longscan-array',
      engine: 'haul-drive',
      reactor: 'haul-core',
      cooling: 'fin-radiator',
    },
    slots: { ...small, engine: 2, reactor: 2, cargo: 2 },
  },
  harrow: {
    name: 'H-28 Harrow',
    manufacturer: 'cinder',
    class: 'Single-seat',
    role: 'Medium fighter',
    specialty: 'Sustained strike',
    description:
      'Forward cannon forks and low-slung control surfaces frame an inset cockpit. The Harrow comes with a high-cadence repeater and upgraded cooling.',
    asset: 'cinder-harrow',
    paintRegions: ['OxideRed', 'Composite', 'Porcelain'],
    dimensions: [6.787, 2.24606, 7.4875],
    camera: [0, 0.95, -0.68],
    chase: [0, 4.4, 17.7],
    hull: 133,
    dryMass: 8.6,
    maxMass: 19,
    cargo: 3,
    crew: 1,
    shieldBase: 106,
    speed: 0.96,
    acceleration: 0.99,
    atmosphere: 0.87,
    agility: 0.91,
    radius: 5,
    price: 8300,
    insurance: 980,
    hardpoints: [
      [-1.37, -0.16, -3.73],
      [1.37, -0.16, -3.73],
    ],
    mandatory: { ...scout, reactor: 'flux-core', weapon: 'repeater', cooling: 'fin-radiator' },
    slots: { ...small, weapon: 2 },
  },
  rampart: {
    name: 'R-82 Rampart',
    manufacturer: 'cinder',
    class: 'Single-seat',
    role: 'Heavy fighter',
    specialty: 'Defensive escort',
    description:
      'An armored bow and high command citadel cover a wide battery deck. The Rampart can absorb sustained fire, but takes longer to turn and accelerate.',
    asset: 'cinder-rampart',
    paintRegions: ['OxideRed', 'Composite', 'Porcelain'],
    dimensions: [6.549, 2.94314, 8.00496],
    camera: [0, 1.33, -0.95],
    chase: [0, 5.2, 20],
    hull: 208,
    dryMass: 15.1,
    maxMass: 32,
    cargo: 4,
    crew: 1,
    shieldBase: 124,
    speed: 0.72,
    acceleration: 0.8,
    atmosphere: 0.71,
    agility: 0.68,
    radius: 5,
    price: 14500,
    insurance: 1750,
    hardpoints: [
      [-2.21, 0.6, -2.74],
      [2.21, 0.6, -2.74],
    ],
    mandatory: {
      ...scout,
      engine: 'haul-drive',
      reactor: 'haul-core',
      weapon: 'heavy-cannon',
      cooling: 'fin-radiator',
      shield: 'bastion-screen',
    },
    slots: { ...small, weapon: 2, engine: 2, reactor: 2 },
  },
  swift: {
    name: 'S-19 Swift',
    manufacturer: 'meridian',
    class: 'Single-seat',
    role: 'Interceptor',
    specialty: 'High-speed interception',
    description:
      'The cranked delta and twin winglets keep its wings compact. Sprint engines make it the fastest pursuit hull, with less armor and reactor reserve.',
    asset: 'meridian-swift',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [7.217, 2.00249, 8.03401],
    camera: [0, 0.93, -0.56],
    chase: [0, 3.75, 16.9],
    hull: 89,
    dryMass: 6.4,
    maxMass: 14.6,
    cargo: 1,
    crew: 1,
    shieldBase: 89,
    speed: 1.18,
    acceleration: 1.08,
    atmosphere: 1.06,
    agility: 1.04,
    radius: 5,
    price: 7800,
    insurance: 910,
    hardpoints: [
      [-1.48, -0.08, -1.54],
      [1.48, -0.08, -1.54],
    ],
    mandatory: { ...scout, engine: 'sprint-drive' },
    slots: small,
  },
  nomad: {
    name: 'N-75 Nomad',
    manufacturer: 'foundry',
    class: 'Single-seat',
    role: 'Freighter',
    specialty: 'Heavy cargo logistics',
    description:
      'An offset tractor cab overlooks three individually mounted freight cassettes. Its large cargo allocation comes at the cost of combat agility.',
    asset: 'foundry-nomad',
    paintRegions: ['SafetyAmber', 'MarinePaint', 'Aluminum'],
    dimensions: [5.42278, 2.56143, 7.24054],
    camera: [-0.76, 1.16, -2.08],
    chase: [0.25, 4.95, 18.9],
    hull: 171,
    dryMass: 14.2,
    maxMass: 37,
    cargo: 32,
    crew: 1,
    shieldBase: 105,
    speed: 0.67,
    acceleration: 0.73,
    atmosphere: 0.82,
    agility: 0.68,
    radius: 5,
    price: 10700,
    insurance: 1460,
    hardpoints: [
      [-1, -0.36, -2.85],
      [1.91, -0.43, -1.16],
    ],
    mandatory: { ...scout, engine: 'haul-drive', reactor: 'haul-core', shield: 'renew-screen' },
    slots: { ...small, engine: 2, reactor: 2, cargo: 2 },
  },
  finch: {
    name: 'F-21 Finch',
    manufacturer: 'aster',
    class: 'Single-seat',
    role: 'Light fighter',
    specialty: 'Low-altitude reconnaissance',
    description:
      'A central tail drive and paired annular lift ducts sustain strong low-altitude control. The narrow weapons fit leaves space for long-range sensors.',
    asset: 'aster-finch',
    paintRegions: ['Porcelain', 'MarinePaint', 'SafetyAmber'],
    dimensions: [6.475, 2.15294, 6.25498],
    camera: [0, 1.02, -1.07],
    chase: [0, 3.85, 15.6],
    hull: 80,
    dryMass: 5.5,
    maxMass: 14,
    cargo: 2,
    crew: 1,
    shieldBase: 88,
    speed: 0.98,
    acceleration: 1.02,
    atmosphere: 1.31,
    agility: 1.17,
    radius: 5,
    price: 6500,
    insurance: 810,
    hardpoints: [
      [-0.69, -0.24, -1.86],
      [0.69, -0.24, -1.86],
    ],
    mandatory: { ...scout, thrusters: 'oversteer-jets', sensor: 'longscan-array' },
    slots: small,
  },
} as const satisfies Record<string, ShipModel>;

export type ShipModelId = keyof typeof SHIP_MODELS;
const modelIds = Object.keys(SHIP_MODELS) as ShipModelId[];
export const fleetGroups = SHIP_CLASSES.map((label) => ({
  label,
  models: modelIds.filter((id) => SHIP_MODELS[id].class === label),
})).filter(({ models }) => models.length > 0);

export const STARTER_MODEL: ShipModelId = 'peregrine';
export const STARTING_CREDITS = 12_500;
export const GEAR_CLEARANCE = 1.4;
export const PATROL_REWARD = 620;
export const MISSILE_CAPACITY = 16;
export const FLAK_CAPACITY = 30;
export const PAINT_COLORS = [
  '',
  '#b23e19',
  '#198d86',
  '#949493',
  '#254a8a',
  '#b48f47',
  '#42364c',
] as const;
export const PAINT_NAMES = [
  'Factory',
  'Oxide',
  'Marine',
  'Argent',
  'Cobalt',
  'Ochre',
  'Plum',
] as const;
export const POWER_MODES = ['balanced', 'drive', 'defense', 'weapons'] as const;
export type PowerMode = (typeof POWER_MODES)[number];

export const equipmentPart = (id: EquipmentId): Equipment => EQUIPMENT[id];

export function shipModel(id: ShipModelId): ShipModel {
  return SHIP_MODELS[id];
}

export function portFits(model: ShipModelId, bounds: Position3) {
  const [width, height, length] = shipModel(model).dimensions;
  return width <= bounds[0] && height <= bounds[1] && length <= bounds[2];
}
