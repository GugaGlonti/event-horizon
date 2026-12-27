import { plan as cargo } from './kits/cargo';
import { plan as command } from './kits/command';
import { plan as doors } from './kits/doors';
import { plan as exterior } from './kits/exterior';
import { plan as habitation } from './kits/habitation';
import { plan as hangars } from './kits/hangars';
import { plan as interiors } from './kits/interiors';
import { plan as landscaping } from './kits/landscaping';
import { plan as medical } from './kits/medical';
import { plan as power } from './kits/power';
import { plan as retail } from './kits/retail';
import { plan as rooms } from './kits/rooms';
import { plan as services } from './kits/services';
import { plan as transit } from './kits/transit';
import { plan as vertical } from './kits/vertical';
import { plan as workshops } from './kits/workshops';
import { galleryPlan } from './passengerGallery';
import { districtAssembly } from './structureDistricts';
import { joinKits } from './structureKit';

function terminalSections() {
  const gallery = galleryPlan(['Glazing', 'Seating', 'Airlock']);
  gallery.spawn = [0, 0, -1];
  return [hangars(), workshops(), doors(), gallery, rooms()];
}

export function passengerTerminal() {
  return joinKits(terminalSections());
}

export function spaceport() {
  return districtAssembly(terminalSections(), [
    { label: 'A   CARGO  /  POWER', plans: [cargo(), services(), power()] },
    { label: 'B   GARDEN  /  CLINIC', plans: [landscaping(), medical()] },
    { label: 'C   UPPER COMMAND', plans: [vertical(), command()] },
    { label: 'D   MARKET  /  LOUNGE', plans: [retail(), interiors()] },
    { label: 'E   TRAM  /  RESIDENCES', plans: [exterior(), transit(), habitation()] },
  ]);
}
