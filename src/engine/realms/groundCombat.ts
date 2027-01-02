import { surveyDeckY } from '@/engine/characters/deck';
import { entrance, sections } from '@/engine/stations/combatSections';
import { firingLine, trainingFacility, trainingPadY } from '@/engine/stations/trainingFacility';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import type { RealmScenario } from './realmTypes';

// Pelagos' analytical rotation and weather clock at the survey site.
export const trainingTimes = { Day: 0, Night: 36900, Rain: 6300 };

export function groundCombat(system: StarSystemDefinition) {
  const body = system.bodies.find((b) => b.id === 'pelagos');
  const zone = body?.landingZones?.find((z) => z.id === 'pelagos-survey');
  if (!zone || !body) throw Error('Missing Pelagos survey site');
  // The precision backstop is beyond the original 350 m clearing. Extend
  // only this start's survey earthworks through the normal terrain catalogue.
  const bodies = system.bodies.map((b) =>
    b === body
      ? {
          ...b,
          landingZones: (b.landingZones ?? []).map((z) =>
            z === zone ? { ...z, radius: 1100 } : z,
          ),
        }
      : b,
  );
  const station = trainingFacility(
    {
      latitude: zone.latitude,
      longitude: zone.longitude + 100 / body.radius,
      elevation: zone.elevation,
    },
    trainingPadY + surveyDeckY,
  );
  const base = {
    systemId: system.id,
    time: trainingTimes.Day,
    fleetModel: 'peregrine',
    location: { kind: 'berth', station: station.id, port: 'pad-1' },
  } as const;
  const walk = (x: number, z: number, yaw = 0) => ({ x, z, yaw, orbit: yaw, pitch: 0.085 });
  const scenarios: RealmScenario[] = [
    { ...base, id: 'free', name: 'Free exploration', parked: true, walkingStart: walk(-3, -34) },
    {
      ...base,
      id: 'range',
      name: 'Firing range',
      parked: true,
      walkingStart: walk(-15, firingLine),
    },
    {
      ...base,
      id: 'course',
      name: 'Movement course',
      parked: true,
      walkingStart: walk(22, -29, -Math.PI / 2),
    },
    {
      ...base,
      id: 'traversal',
      name: 'Animal traversal',
      parked: true,
      walkingStart: walk(59.3, -27.1, 1.69),
      patrol: [
        { x: 55, z: -20.5 },
        { x: 55, z: -46 },
      ],
      combatSetup: { family: 'bear', weapon: 'rifle' },
    },
    {
      ...base,
      id: 'precision',
      name: 'Sniper range',
      parked: true,
      walkingStart: { ...walk(-24, firingLine), pitch: -0.105 },
    },
    { ...base, id: 'melee', name: 'Melee practice', parked: true, walkingStart: walk(-11, -28.15) },
    {
      ...base,
      id: 'armory',
      name: 'Armory and first aid',
      parked: true,
      walkingStart: walk(-2.51, -22),
      pilotHealth: 40,
    },
    {
      ...base,
      id: 'throwables',
      name: 'Throwables · distance rings',
      parked: true,
      walkingStart: { ...walk(13, -23), pitch: -0.01 },
    },
    {
      ...base,
      id: 'energy',
      name: 'Energy lab · spread board',
      parked: true,
      walkingStart: { ...walk(5.57, -20.4), pitch: -0.105 },
    },
    {
      ...base,
      id: 'inspection',
      name: 'Armory · turntable',
      parked: true,
      walkingStart: { ...walk(2.39, -23.65, -Math.PI / 2), pitch: -0.19 },
    },
    {
      ...base,
      id: 'raven',
      name: 'A · Raven flyby',
      parked: true,
      walkingStart: entrance(sections[0]),
      combatSetup: { family: 'bird', weapon: 'pistol' },
    },
    ...sections.map((s) => ({
      ...base,
      id: s.id,
      name: `${s.letter} · ${s.name}`,
      parked: true as const,
      walkingStart: entrance(s),
    })),
    { ...base, id: 'ship', name: 'Ship arrival', parked: true },
    {
      ...base,
      id: 'approach',
      name: 'Approach and landing',
      location: { ...base.location, pitch: -0.45 },
      initialTarget: station.id,
    },
  ];
  return {
    systems: [{ ...system, bodies, stations: [...(system.stations ?? []), station] }],
    startSystemId: system.id,
    scenarios,
  };
}
