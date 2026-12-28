import { galleryPlan } from '@/engine/stations/passengerGallery';
import { parts } from './fabrication';
import type { KitSpec } from './kitSpec';
import { kit as cargo } from './kits/cargo';
import { kit as command } from './kits/command';
import { kit as doors } from './kits/doors';
import { kit as elevators } from './kits/elevators';
import { kit as exterior } from './kits/exterior';
import { kit as frontier } from './kits/frontier';
import { kit as habitation } from './kits/habitation';
import { kit as hangars } from './kits/hangars';
import { kit as infrastructure } from './kits/infrastructure';
import { kit as interiors } from './kits/interiors';
import { kit as landscaping } from './kits/landscaping';
import { kit as maritime } from './kits/maritime';
import { kit as medical } from './kits/medical';
import { kit as orbital } from './kits/orbital';
import { kit as power } from './kits/power';
import { kit as resources } from './kits/resources';
import { kit as retail } from './kits/retail';
import { kit as rooms } from './kits/rooms';
import { kit as security } from './kits/security';
import { kit as services } from './kits/services';
import { kit as shipboard } from './kits/shipboard';
import { kit as streets } from './kits/streets';
import { kit as transit } from './kits/transit';
import { kit as vertical } from './kits/vertical';
import { kit as workshops } from './kits/workshops';
import { passengerParts } from './passengerParts';
import { withPortVariant } from './portVariants';

export const passenger: KitSpec = {
  id: '01',
  name: 'Passenger Gallery',
  parts,
  variants: ['Promenade'],
  plan: () => galleryPlan(),
  models: (shop) => passengerParts(shop).models,
};
export const kits: KitSpec[] = [
  passenger,
  rooms,
  doors,
  vertical,
  services,
  interiors,
  workshops,
  hangars,
  exterior,
  landscaping,
  habitation,
  retail,
  cargo,
  medical,
  power,
  transit,
  command,
  infrastructure,
  streets,
  orbital,
  frontier,
  maritime,
  resources,
  shipboard,
  security,
  elevators,
].map(withPortVariant);
