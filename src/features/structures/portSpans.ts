import { Group, Mesh } from 'three';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { PortSpan } from '@/engine/stations/portFrames';
import { gallery } from '@/engine/stations/terminalApron';
import { havenSpan } from '@/features/stations/havenGeometry';
import { heliosSpan } from '@/features/stations/heliosSpan';
import { RimeBuilder, rimeFinish } from '@/features/stations/rimeBuilder';
import { rimeSpan } from '@/features/stations/rimeSpan';
import { solaraArray, solaraSpan } from '@/features/stations/solaraFrames';
import { PortBatch, pelagosGallery } from '@/features/stations/terminalGeometry';
import { Fabricator, type Shop } from './fabrication';

// Re-batch the production geometry with the inspection stage's light controls.
// Only geometry is owned here. Materials live with the current finish.
export function spanModels(shop: Shop, span: PortSpan, includeArray: boolean) {
  const models: Record<string, Group> = {};
  if (span.id === '21') {
    const b = new RimeBuilder();
    rimeSpan(b);
    const part = new Fabricator(shop);
    b.measure((g, kind) => {
      if (!kind) return;
      const paint = typeof kind === 'number' ? kind : rimeFinish[kind];
      const finish =
        kind === 'glass'
          ? 'glass'
          : kind === 'amber'
            ? 'amber'
            : kind === 'white'
              ? 'lamp'
              : kind === 'cyan'
                ? 'guide'
                : 'enamel';
      part.add(g.clone(), finish, paint, 0, 0, 0);
    });
    models[span.model] = part.finish();
    return models;
  }
  function model(build: (m: PortBatch, l: PortBatch, g: PortBatch) => void) {
    const m = new PortBatch(),
      light = new PortBatch(),
      glass = new PortBatch();
    build(m, light, glass);
    const group = new Group();
    for (const [batch, material] of [
      [m, shop.materials.enamel],
      [light, shop.materials.lampBatch],
      [glass, shop.materials.glass],
    ] as const) {
      const g = batch.build(true);
      if (!g.getAttribute('position').count) {
        g.dispose();
        continue;
      }
      if (span.id === '01') g.translate(0, -8 - surveyDeckY, -(gallery.front + gallery.mouth) / 2);
      if (batch === light && shop.light !== 'Daylight') {
        const colors = g.getAttribute('color');
        const c = shop.light === 'Blackout' ? 0.1 : 0.9;
        for (let i = 0; i < colors.count; i++)
          colors.setXYZ(
            i,
            colors.getX(i) * c,
            colors.getY(i) * (shop.light === 'Emergency' ? 0.18 : c),
            colors.getZ(i) * c,
          );
      }
      group.add(new Mesh(g, material));
    }
    return group;
  }
  models[span.model] = model(
    span.id === '01'
      ? pelagosGallery
      : span.id === '18'
        ? heliosSpan
        : span.id === '22'
          ? havenSpan
          : solaraSpan,
  );
  if (span.id === '20' && includeArray) models['Solara array'] = model(solaraArray);
  return models;
}
