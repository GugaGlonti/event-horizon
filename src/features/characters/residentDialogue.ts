import { clockLabel } from '@/engine/characters/residentDay';
import type { ResidentContact } from '@/engine/characters/residentTraffic';
import type { HangarVisit } from './hangarVisit';

const jobs = {
  courier: [
    'Courier',
    'I’ve got a few minutes before the next collection.',
    'I take sealed parcels across the district. I always check the tag twice. One wrong digit and somebody’s tools go into orbit.',
  ],
  inspector: [
    'Inspector',
    'Have you noticed any broken lights on your way here?',
    'I check the lane markers and the ground under them. A loose panel can trip a whole shift before anyone reports it.',
  ],
  watch: [
    'Patrol',
    'Good to see another pair of eyes out here.',
    'I walk both ends of this stretch and check the blind spots. When the street gets busy I wait for a gap.',
  ],
  porter: [
    'Porter',
    'Mind the pressure door. I’ll keep the aisle clear for you.',
    'I keep the crossing clear when ships arrive. I can tell who just landed by the way they walk in gravity.',
  ],
  attendant: [
    'Attendant',
    'Welcome in. It’s a bit quieter on this side of the door.',
    'I check deliveries and keep the entrance clear. When the shutter opens I take a step back and let the crowd through.',
  ],
  visitor: [
    'Traveller',
    'Waiting for a ride too?',
    'I came up to watch the ships. If you stand here long enough you can tell which ones are coming in heavy.',
  ],
};
export function residentDialogue(actor: ResidentContact, visit: HangarVisit) {
  const { job, route, agenda } = actor;
  const [role, greeting, work] = jobs[job];
  const shift = route
    ? `I start at ${clockLabel(route.starts)} and hand over at ${clockLabel(route.starts + 12)}. I take a meal break at ${clockLabel(route.starts + route.meal)}.`
    : job === 'visitor'
      ? 'No shift for me. I’m just passing the time in the lounge.'
      : job === 'porter'
        ? 'I’m on the door whenever a ship is in this berth. I take my breaks between arrivals.'
        : 'I stay by this entrance while the room is open. I check the aisle between deliveries.';
  const street = visit.outdoors?.roaming || visit.field;
  const local = street
    ? visit.station
      ? 'Press B to find the ramp back to the apron. The green lane leads back to the pressure door.'
      : 'The widest roads lead out of town. Press B and follow the amber ring to find your ship.'
    : visit.station?.surface
      ? 'The amber ramp takes you to the public apron. Follow the green lane past the building to reach the street.'
      : 'Pip keeps an eye on the crate by the lift. For ship repairs, try the terminal just past Socket’s bench.';
  return {
    name: actor.name,
    role: `${role} · ${clockLabel(visit.residents.hour)} local`,
    shift,
    local,
    work:
      job === 'courier' && !street
        ? 'I move parcels between the berth and the collection point. That orange pack means I still have a delivery to make.'
        : work,
    greeting:
      agenda === 'meal'
        ? 'You caught me on my meal break. Pull up a spot.'
        : agenda === 'off duty'
          ? 'I’m off duty. Just stretching my legs.'
          : agenda === 'briefing'
            ? 'We’re about to start our rounds. What’s on your mind?'
            : agenda === 'handover'
              ? 'My relief is due soon. What can I do for you?'
              : greeting,
  };
}
