import { Vector3 } from '@/engine/math/linear';
import { surfaceCircle, surfaceCoordinates } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { stormCellsAt } from '@/engine/planetary/stormCells';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { weatherRisk, windHeading } from './surveyWeather';

// Detach the display geometry before a forecast can reuse the engine's storm slots.
// The arrow indicates direction only. Its size follows the cell, not the forecast step.
export function radarCells(body: CelestialDefinition, time: number) {
  return stormCellsAt(body, time).map(({ path, center, inverseWidth, height, stage }) => {
    const up = new Vector3().copy(center);
    const location = surfaceCoordinates(up);
    const radius = Math.acos(1 - 1 / inverseWidth);
    const axis = new Vector3().crossVectors(path.start, path.tangent);
    const forward = new Vector3().crossVectors(axis, up);
    const east = new Vector3(Math.sin(location.longitude), 0, -Math.cos(location.longitude));
    const north = new Vector3().crossVectors(up, east);
    const heading = windHeading({ windEast: forward.dot(east), windNorth: forward.dot(north) });
    const point = (along: number, across = 0) =>
      up
        .clone()
        .addScaledVector(forward, along * radius)
        .addScaledVector(axis, across * radius)
        .normalize();
    const tip = point(0.45);
    return {
      id: path.id,
      location,
      heading,
      speed: path.speed * body.radius,
      height,
      stage,
      risk: weatherRisk(weatherAt(body, time, up)),
      ring: surfaceCircle(location.latitude, location.longitude, radius),
      arrow: [point(-0.45), tip, point(0.12, 0.26), tip, point(0.12, -0.26)],
    };
  });
}
