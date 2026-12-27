import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { skyAt } from '@/engine/planetary/telemetry';
import { atmosphericDensity, surfaceHeight } from '@/engine/planetary/terrain';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { sites } from '@/engine/realms/structureSites';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SurfaceInspection } from '@/features/planets/rendering/surfaceInspection';

it.each(sites.filter((s) => s.category === 'Cities'))(
  'tracks the camera above $id through spin and render origin changes',
  (site) => {
    const port = walkingPorts[site.id];
    const system = MAIN_REALM.systems.find((s) => s.id === port.system);
    const body = system?.bodies.find((b) => b.id === port.body);
    const anchor = system?.stations?.find((s) => s.id === port.station)?.surfaceAnchor;
    if (!system || !body || !anchor) throw Error('Missing city anchor');
    const local = surfaceDirection(anchor.latitude, anchor.longitude);
    const radius = body.radius + surfaceHeight(body, local);
    const inspection = new SurfaceInspection(body.id);
    const origin = new RenderOrigin();
    for (const time of [site.times.Day, site.times.Twilight]) {
      const world = new SystemRuntime(system, time);
      const center = world.positions.get(body.id);
      if (!center) throw Error('Missing body');
      const up = new Vector3().copy(local).applyQuaternion(bodyRotation(body, time));
      const ground = new Vector3().copy(center).addScaledVector(up, radius);
      const eye = ground.clone().addScaledVector(up, 2400);
      const down = up.clone().negate();
      for (const reference of [eye, ground]) {
        origin.update(reference);
        const render = origin.toRender(eye, new Vector3());
        inspection.update(world, origin, render, down);
        expect(inspection.altitude).toBeCloseTo(2400, 4);
        expect(inspection.position.distanceTo(eye)).toBeLessThan(0.001);
        expect(inspection.focus.distanceTo(ground)).toBeLessThan(0.001);
        expect(inspection.density).toBeCloseTo(atmosphericDensity(body, 2400));
        expect(inspection.sky?.solarElevation).toBeCloseTo(
          skyAt(world, body, local).solarElevation,
        );
        // No jump to distant districts when panning along the horizon.
        const level = up
          .clone()
          .cross(new Vector3(0, 1, 0))
          .normalize();
        inspection.update(world, origin, render, level);
        expect(inspection.focus.distanceTo(eye)).toBeLessThan(0.001);
        const oblique = level.clone().addScaledVector(down, 2).normalize();
        inspection.update(world, origin, render, oblique);
        expect(
          inspection.focus.distanceTo(ground.clone().addScaledVector(level, 1200)),
        ).toBeLessThan(0.001);
        expect(origin.toLogical(render, new Vector3())).toEqual(eye);
      }
    }
  },
);
