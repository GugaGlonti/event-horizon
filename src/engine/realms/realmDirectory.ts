export const COMBAT_ARENA_ID = 'combat-arena';
export const CHARACTER_LAB_ID = 'character-lab';
export const FLEET_LAB_ID = 'fleet-lab';
export const STORY_LAB_ID = 'story-lab';
export const MAIN_REALM_ID = 'event-horizon';

// This directory is safe to load before the game and its world catalogue.
export const REALMS = [
  {
    id: MAIN_REALM_ID,
    name: 'Event Horizon — Main Universe',
    category: 'MAIN',
    purpose:
      'Explore the ten-system galaxy, fly and land, or join an authoritative multiplayer room.',
    type: 'Main galaxy',
    multiplayer: true,
    hyperspace: true,
    combat: true,
    persistence: 'LAST_SYSTEM',
  },
  {
    id: 'structure-lab',
    name: 'Assets Realm',
    category: 'TEST',
    purpose:
      'Inspect structures, interiors, cities, stations, animations, pilot fittings and production assets. Compare materials, LODs and reuse or run walking scenarios.',
    type: 'Architecture · Characters · 3D Models · Usage & Statistics',
    multiplayer: false,
    hyperspace: false,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: CHARACTER_LAB_ID,
    name: 'Character & Interior Laboratory',
    category: 'TEST',
    purpose:
      'Customize a pilot, meet the crew at Solara, or walk the Silver Run bank and Port Helios apron.',
    type: 'Pilot fitting, stations and surface walks',
    multiplayer: false,
    hyperspace: false,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: STORY_LAB_ID,
    name: 'Story & Missions Laboratory',
    category: 'TEST',
    purpose:
      'Start a chapter or meet the survey crew at Port Helios. Disposable fleet and journal.',
    type: 'Solo mission and recovery lab',
    multiplayer: false,
    hyperspace: true,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'flight-range',
    name: 'Flight & Ship Laboratory',
    category: 'TEST',
    purpose:
      'Try continuous flight in vacuum and over Pelagos, compare the original course or inspect the Kestrel.',
    type: 'Flight and visual lab',
    multiplayer: false,
    hyperspace: false,
    combat: true,
    persistence: 'DISPOSABLE',
  },
  {
    id: FLEET_LAB_ID,
    name: 'Spacecraft & Shipyard Laboratory',
    category: 'TEST',
    purpose:
      'Test shipyards, trade, wing orders and squadron comms. Answer the Daybreak fleet call from Operations.',
    type: 'Spacecraft, ownership and multiplayer test',
    multiplayer: true,
    hyperspace: false,
    combat: true,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'planetary-lab',
    name: 'Planetary Laboratory',
    category: 'TEST',
    purpose: 'Start at known heights over Pelagos or compare production planetary archetypes.',
    type: 'Planetary and terrain lab',
    multiplayer: false,
    hyperspace: false,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'capital-lab',
    name: 'Capital & Weather Laboratory',
    category: 'TEST',
    purpose:
      'Follow capital approaches, exercise district streaming and compare weather and lighting.',
    type: 'City and atmosphere lab',
    multiplayer: false,
    hyperspace: false,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'docking-lab',
    name: 'Pad Landing Laboratory',
    category: 'TEST',
    purpose: 'Stage a clear approach to an orbital hangar, an external berth or a surface pad.',
    type: 'Gameplay test',
    multiplayer: false,
    hyperspace: false,
    combat: false,
    persistence: 'DISPOSABLE',
  },
  {
    id: COMBAT_ARENA_ID,
    name: 'Combat & Debris Arena',
    category: 'TEST',
    purpose:
      'Run bounded encounters in open space or fly through a fixed field of collidable asteroids.',
    type: 'Combat and performance test',
    multiplayer: false,
    hyperspace: false,
    combat: true,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'transition-range',
    name: 'Hyperspace & Multiplayer Range',
    category: 'TEST',
    purpose:
      'Repeat real jumps between Solara, Vesper and Aether, visit Nacre’s rings, and test shared flight in a separate room.',
    type: 'Multiplayer and transition test',
    multiplayer: true,
    hyperspace: true,
    combat: true,
    persistence: 'DISPOSABLE',
  },
  {
    id: 'sandbox',
    name: 'Experimental Sandbox',
    category: 'TEST',
    purpose:
      'Configure a bounded debris field or stage experiments near Pelagos and Solara Orbital.',
    type: 'Scenario workshop',
    multiplayer: false,
    hyperspace: false,
    combat: true,
    persistence: 'DISPOSABLE',
  },
] as const;

export type RealmMetadata = (typeof REALMS)[number];
export type RealmId = RealmMetadata['id'];

export const realmMetadata = (id: string) => REALMS.find((entry) => entry.id === id);
export const isRealmId = (id: string): id is RealmId => Boolean(realmMetadata(id));
export const realmAvailable = (realm: RealmMetadata, testsEnabled: boolean) =>
  realm.category === 'MAIN' || testsEnabled;

export const INSTANCE_PATTERN = /^[a-z0-9][a-z0-9-]{0,23}$/;
