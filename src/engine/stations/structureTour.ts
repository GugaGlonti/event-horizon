import { plan as doors } from './kits/doors';
import { plan as exterior } from './kits/exterior';
import { plan as hangars } from './kits/hangars';
import { plan as interiors } from './kits/interiors';
import { plan as rooms } from './kits/rooms';
import { plan as services } from './kits/services';
import { plan as vertical } from './kits/vertical';
import { plan as workshops } from './kits/workshops';
import { galleryPlan } from './passengerGallery';
import { joinKits } from './structureKit';

export function structureTour() {
  const gallery = galleryPlan(['Glazing', 'Airlock', 'Seating'], true);
  gallery.spawn = [0, 0, -1];
  return joinKits([
    gallery,
    rooms(),
    doors(),
    vertical(),
    services(),
    interiors(),
    workshops(),
    hangars(),
    exterior(),
  ]);
}
