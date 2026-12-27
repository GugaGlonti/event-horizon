import { destination, instance, radial, snap } from './destination';
import { crossroads } from './interchange';
import { plan as frontier } from './kits/frontier';
import { plan as terminal } from './kits/infrastructure';
import { plan as maritime } from './kits/maritime';
import { plan as orbital } from './kits/orbital';
import { plan as resources } from './kits/resources';
import { plan as security } from './kits/security';
import { plan as shipboard } from './kits/shipboard';
import { plan as streets } from './kits/streets';
import { plan as vertical } from './kits/vertical';
import { galleryPlan } from './passengerGallery';

export function expedition() {
  const south = instance('south', crossroads('Terminal Square'));
  const boulevard = snap(south, 'exit', 'avenue', streets());
  const north = snap(boulevard, 'exit', 'north', crossroads('Orbital Exchange'));
  const ice = snap(north, 'east', 'shelter', frontier());
  const east = snap(ice, 'exit', 'east', crossroads('Lookout Plaza'), 'west');
  const pier = snap(south, 'east', 'pier', maritime());
  const dock = snap(pier, 'exit', 'dock', crossroads('Harbour Steps'), 'west');
  const farm = snap(dock, 'exit', 'farm', resources());
  const guard = snap(east, 'east', 'post', security());
  const stairs = snap(north, 'exit', 'stairs', vertical());
  const bridge = snap(stairs, 'exit', 'airbridge', orbital());
  const cutter = snap(bridge, 'exit', 'cutter', shipboard());
  const gallery = snap(south, 'entry', 'promenade', galleryPlan(['Glazing', 'Seating']), 'exit');
  const field = snap(gallery, 'entry', 'terminal', terminal(), 'exit');
  return destination('expedition', [
    south,
    boulevard,
    north,
    stairs,
    bridge,
    cutter,
    ice,
    east,
    guard,
    farm,
    dock,
    pier,
    gallery,
    field,
  ]);
}
export function habitationWheel() {
  return radial('habitation-wheel', orbital(1), 8);
}
