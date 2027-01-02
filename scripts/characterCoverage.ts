import type { Face } from '../src/engine/fleet/career';

// Art direction for the tracker. Proposed movements are planning targets, not game requirements.
const shared = [
  'Idle',
  'Walk',
  'Run',
  'Jump',
  'Turn',
  'Sit',
  'Stand',
  'Listen',
  'Talk',
  'Happy',
  'Angry',
  'Serious',
  'Stressed',
  'Laugh',
];
const canine = [...shared, 'Blink', 'Stop', 'Climb', 'Controls'];
export function movementPlan(faction: string, id: string) {
  switch (faction) {
    case 'dogs':
      return canine;
    case 'bears':
      return [...shared, 'Study'];
    case 'birds': {
      if (id === 'spur') return shared;
      if (id === 'sounder') return [...shared.filter((clip) => clip !== 'Run'), 'Swim', 'Dive'];
      const flight = [...shared, 'Takeoff', 'Fly', 'Land', 'Perch'];
      if (id === 'plummet') return [...flight, 'Swim', 'Dive'];
      return id === 'riptide' ? [...flight, 'Dive'] : flight;
    }
    case 'primates':
      return [...shared, 'Climb', 'Grasp'];
    case 'felines':
      return [...shared, 'Crouch', 'Pounce'];
    case 'reptiles': {
      const base = shared.filter((clip) => !['Jump', 'Run', 'Sit', 'Stand'].includes(clip));
      if (id === 'cowl' || id === 'torque') {
        return [
          ...base.filter((clip) => clip !== 'Walk'),
          'Slither',
          'Coil',
          id === 'cowl' ? 'Hood' : 'Climb',
        ];
      }
      if (id === 'bastion') return [...base, 'Retract'];
      if (['glint', 'plumbline', 'damson', 'brindle'].includes(id)) return [...base, 'Climb'];
      if (['skid', 'silt', 'keels', 'plimsoll', 'warden'].includes(id)) return [...base, 'Swim'];
      return base;
    }
    default:
      return shared;
  }
}

// Authored visual notes from the Blender recipes. A baked uniform is not an equippable item.
export const pilotGear =
  'Chest harness, side holster and longarm sling. All eleven firearms follow the jaw through aiming, recoil and cell replacement. The walking rig also handles drawing, stowing and canine attacks.';
export const gear: Partial<Record<Face, string>> = {
  pip: 'Headset, plum saddlebags',
  socket: 'Goggles, orange tool pouches',
  voss: 'Peaked cap, rank bars, shoulder boards',
  latch: 'Rank bars, shoulder boards',
  kite: 'Officer collar, rank bars',
  needle: 'Officer collar, rank bars',
  patch: 'High collar, rank bars',
  vector: 'High collar, rank bars',
  fetch: 'Headset, high collar',
  whiteout: 'High collar',
  morrow: 'High collar',
  shortstack: 'Uniform collar',
  snooze: 'Uniform collar',
  corkscrew: 'Rounded jacket, cuffs',
  kulula: 'Pink-trimmed flight jacket, heart pendant, gold spiral earrings',
  ballast: 'Uniform collar',
  bulkhead: 'Uniform collar',
  miso: 'Ivory headset and ochre flight scarf',
  sable: 'High collar with pewter piping',
  rake: 'Teal diving goggles with brass frames',
  regent: 'Burgundy mantle and gold trim',
  saffron: 'Orange neckerchief and field harness',
  ripple: 'Charcoal collar and rescue-orange trim',
  spool: 'Gold collar and blue shoulder harness',
  meridian: 'Compact headset with cream-trimmed harness',
  lodestar: 'Shearling collar and rust harness',
  inkwell: 'Teal high collar with gold piping',
  fizz: 'Red racing harness and cream trim',
  ruckus: 'Olive scarf and brown tow harness',
  ricochet: 'Grey headset with blue harness',
  velvet: 'Purple collar and ruby brooch',
  lien: 'Burgundy mantle and pale metal clasp',
  vespers: 'Orange headset with grey collar',
  bramble: 'Orange field jacket',
  plumb: 'Brass spectacles and navy coat',
  rattle: 'Work goggles and orange jacket',
  gaunt: 'Teal dress collar',
  thimble: 'Medic cross and lapel radio',
  larkspur: 'Brass bearing crown',
  blende: 'Red parka and brass clasp',
  sextant: 'Gold shoulder boards',
  chisel: 'Spectacles and welding jacket',
  tocsin: 'Pressure collar',
  shank: 'Red goggles and shearling collar',
  tumble: 'Ear defenders and aviator goggles',
  wick: 'Green work jacket',
  prefect: 'Gold epaulettes',
  auger: 'Violet collar embroidery',
  masque: 'Green formal jacket with silver leaves',
  hearth: 'Rescue radio',
  north: 'Striped ice collar',
  gravel: 'Tow harness',
  guile: 'High burgundy collar',
  kettle: 'Orange kerchief and brass knot',
  fennel: 'Round glasses and leaf pin',
  trestle: 'Striped safety collar',
  truffle: 'Fleece-lined jacket',
  ember: 'Blue knit scarf',
  dory: 'Plum coat with two rank bars',
  sorrel: 'Striped medic jacket',
  button: 'Brass spectacles',
  marzipan: 'Orange jacket and harness',
  brine: 'Red cap and sailor stripes',
  pike: 'Brass neck clasp and harness',
  pewter: 'Gold-trimmed collar and ruby clasp',
  guga: 'Gold aviator glasses, black leather jacket and mandarin pin',
  juniper: 'Teal collar and russet flight harness',
  crosswind: 'Navy collar and silver webbing',
  crowbar: 'Rust neckerchief and leather webbing',
  spur: 'Charcoal inspection coat and brass buckles',
  keening: 'Teal high collar and khaki harness',
  plummet: 'Orange rescue webbing and navy flight vest',
  sundial: 'Burgundy dress coat and gold shoulder boards',
  sounder: 'Fleece-lined blue parka and orange straps',
  finial: 'Green jacket and gold shoulder bars',
  vellum: 'Dark blue coat and gold sunburst pin',
  sprig: 'Cream coat and green clinic pin',
  tiller: 'Leather jacket and shoulder radio',
  clinker: 'Bronze studded collar',
  riptide: 'Red neckerchief and tow harness',
  pyre: 'Burgundy high collar and gold chain',
  cinder: 'Navy coat with ivory trim and star pin',
  glint: 'Head torch',
  bastion: 'Burgundy high collar',
  skid: 'Amber suit and goggles',
  silt: 'Black and gold command collar',
  plumbline: 'Headset and orange harness',
  keels: 'Navy collar and crescent pin',
  cowl: 'Maroon scarf and clasp',
  knurl: 'Gold ear defenders and navy harness',
  ephemeris: 'Star-embroidered collar',
  plimsoll: 'Yellow field jacket and zip',
  damson: 'Dispatch headset and red jacket',
  kiln: 'Chef hat and apron',
  shingle: 'Racing goggles and burgundy jacket',
  brindle: 'Boom mic and blue collar',
  warden: 'Ivory coat and chains',
  torque: 'Gold collar with amber jewel',
};
