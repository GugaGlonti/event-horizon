import { PAINT_COLORS, type ShipModelId, shipModel } from '@/engine/fleet/definitions';
import type { ShipAppearance } from '@/engine/fleet/fleetTypes';

export function shipColors(model: ShipModelId, appearance: ShipAppearance) {
  const regions = shipModel(model).paintRegions;
  const colors: Record<string, string> = {};
  regions.forEach((region, index) => {
    const color = PAINT_COLORS[appearance[index] ?? 0];
    if (color) colors[region] = color;
  });
  return colors;
}
