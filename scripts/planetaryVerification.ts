/** Loopback-only QA authority. Fixture commands are deliberately absent from the game protocol. */
import { createInterface } from 'node:readline';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';
import {
  celestialViewStages,
  placeCelestialView,
  placeSurveyView,
  placeVerificationPilots,
  setVerificationLight,
  setVerificationWeather,
  surveyViewNames,
  verificationScenarios,
} from './planetaryFixtures';

const game = await createGameServer({ ...serverConfig(), host: '127.0.0.1' });
console.info(
  `QA authority: ws://127.0.0.1:${game.port}. Commands: ${verificationScenarios.join(', ')}, day, night, dawn, dusk, weather, status, damage, view <body-id> <stage> [night], survey <name>, time <seconds>, exit.`,
);
const input = createInterface({ input: process.stdin, output: process.stdout });
input.on('line', (line) => {
  const command = line.trim();
  if (command === 'survey') {
    console.info(surveyViewNames.join(', '));
    return;
  }
  if (command === 'exit') {
    input.close();
    void game.close().then(() => process.exit(0));
    return;
  }
  for (const room of game.rooms) {
    const world = room.world;
    const [action, bodyId, stage, light] = command.split(/\s+/);
    if (!world.pilots.size && command !== 'status') continue;
    if (action === 'time' && bodyId) {
      const time = Number(bodyId);
      if (Number.isFinite(time) && time >= 0 && time <= 1000000) {
        world.traffic.clear();
        world.time = time;
        world.system.update(time);
      }
      continue;
    }
    if (action === 'survey' && bodyId) {
      if (placeSurveyView(world, bodyId)) console.info(`Survey view: ${bodyId}`);
      continue;
    }
    if (action === 'view' && bodyId) {
      const match = celestialViewStages.find((candidate) => candidate === stage);
      if (match && placeCelestialView(world, bodyId, match, light === 'night'))
        console.info(`Celestial view: ${world.system.definition.id}/${bodyId}/${stage}`);
      continue;
    }
    if (command === 'status') {
      console.info(
        JSON.stringify({
          system: world.system.definition.id,
          metrics: room.metrics,
          pilots: [...world.pilots.values()].map((p) => ({
            id: p.id,
            name: p.name,
            health: {
              hull: p.ship.health.hull,
              shields: p.ship.health.shields,
              protection: p.ship.health.invulnerability,
            },
            flight: p.ship.controller.snapshot(),
            docking: world.simulation.stations?.state(p.id),
            autopilot: p.autopilot.readout,
          })),
          events: world.simulation.events.slice(-8),
        }),
      );
      continue;
    }
    if (command === 'day' || command === 'night' || command === 'dawn' || command === 'dusk') {
      console.info(
        setVerificationLight(world, command)
          ? `${world.system.definition.name}: ${command} city fixture ready.`
          : 'Reference body has no rotating settled day/night cycle.',
      );
      continue;
    }
    if (command === 'weather') {
      console.info(
        setVerificationWeather(world)
          ? `${world.system.definition.name}: city weather fixture ready.`
          : 'Reference city has no atmospheric weather.',
      );
      continue;
    }
    if (command === 'damage') {
      for (const pilot of world.pilots.values()) {
        pilot.ship.health.hull = 40;
        pilot.ship.health.shields = 10;
        pilot.ship.health.sinceDamage = 0;
      }
      console.info('Damaged QA ships for service verification.');
      continue;
    }
    const scenario = verificationScenarios.find((s) => s === command);
    if (!scenario || !placeVerificationPilots(world, scenario)) continue;
    console.info(
      `Fixture ${command}: ${world.pilots.size} pilots in ${world.system.definition.id}`,
    );
  }
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    input.close();
    void game.close().then(() => process.exit(0));
  });
