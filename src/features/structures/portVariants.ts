import { BoxGeometry, type Group } from 'three';
import { spanCatalogue, spanPlan } from '@/engine/stations/portFrames';
import { type PortModel, portModels, portSample, portVariant } from '@/engine/stations/portModules';
import type { KitPlan } from '@/engine/stations/structureKit';
import { portPart } from '@/features/characters/portParts';
import { Fabricator, type Shop } from './fabrication';
import type { KitSpec } from './kitSpec';
import { bed, imager } from './kits/medical';
import { spanModels } from './portSpans';
import { urbanVariant, withSkyline } from './urbanSamples';

function build(shop: Shop, p: KitPlan) {
  const site =
    shop.style === 'Pelagos Haven'
      ? 'haven'
      : shop.style === 'Solara Orbital'
        ? 'orbital'
        : 'helios';
  const models: Record<string, Group> = {};
  for (const { model } of p.pieces) {
    if (models[model]) continue;
    const b = new Fabricator(shop);
    if (model === 'Diagnostic bed') {
      const modelBed = bed(b, true);
      const arch = imager(b);
      arch.position.z = -0.65;
      modelBed.add(arch);
      modelBed.children.forEach((c) => {
        c.scale.set(0.69, 0.78, 0.94);
      });
      models[model] = modelBed;
      continue;
    }
    if (model === 'Display canopy') {
      const w = p.width,
        h = p.height,
        len = p.length;
      b.block('steel', 0x293f48, 0, h - 0.08, 0, w, 0.16, len);
      for (const s of [-1, 1]) {
        b.block('glass', 0, s * (w / 2 - 0.07), 2.22, 0, 0.1, 3.32, len);
        b.block('enamel', shop.trim, s * (w / 2 - 0.12), 0.42, 0, 0.22, 0.84, len);
        b.block('amber', 0, s * (w / 2 - 0.21), 0.87, 0, 0.082, 0.041, len);
        b.block('enamel', 0xe8ddc8, s * 4.4, h - 0.21, 0, 4.24, 0.16, len);
        b.block('lamp', 0, s * 2.15, h - 0.25, 0, 0.17, 0.12, len);
        b.block('steel', 0x83573c, s * 1.63, 0.005, 0, 0.044, 0.008, len);
        for (let i = -2; i <= 2; i++) {
          b.block('matte', 0x29343b, s * 4.67, 0.008, i * 2, 0.88, 0.01, 0.025);
          b.block('amber', 0, s * 1.95, 0.009, i * 2, 0.28, 0.012, 0.06);
        }
      }
      for (const z of [-5.64, -2.61, 2.61, 5.64]) {
        b.arch('enamel', 0xf3e7d0, w - 0.12, h - 0.12, 1.02, 0.224, z, 0.32, 0);
        b.arch('amber', 0, w - 0.57, h - 0.35, 0.786, 0.034, z, 0.17, 0, 0.82);
      }
    } else if (model === 'Walk surface') {
      b.block('deck', 0x354552, 0, -0.12, 0, p.width, 0.24, p.length);
      if (p.id !== '08') {
        for (let i = -4; i <= 4; i++)
          b.block('matte', 0x38525a, 0, 0.003, 1.32 * i, p.width, 0.006, 0.02);
        for (const s of [-1, 1]) {
          b.block('steel', 0x273c45, s * (p.width / 2 - 0.06), 0.32, 0, 0.12, 0.64, p.length);
          b.block('guide', 0, s * 1.72, 0.007, 0, 0.043, 0.012, p.length);
        }
      }
    } else {
      for (const { matrix, color, lit } of portPart(model as PortModel, site, true)) {
        const finish = lit
          ? color.r < 0.5
            ? 'guide'
            : color.g < 0.6
              ? 'amber'
              : 'lamp'
          : 'enamel';
        b.add(new BoxGeometry().applyMatrix4(matrix), finish, color.getHex(), 0, 0, 0);
      }
    }
    models[model] = b.finish();
  }
  return models;
}
export function withPortVariant(spec: KitSpec): KitSpec {
  const span = spanCatalogue.find((s) => s.id === spec.id);
  if (span) {
    const extended: KitSpec = {
      ...spec,
      variants: [...spec.variants, span.name],
      plan: (variant) => (variant === spec.variants.length ? spanPlan(span) : spec.plan(variant)),
      models: (shop, p) =>
        p.name === span.name
          ? spanModels(
              shop,
              span,
              p.pieces.some((piece) => piece.model === 'Solara array'),
            )
          : spec.models(shop, p),
    };
    return spec.id === '18' ? withSkyline(extended) : extended;
  }
  if (!Object.values<string>(portModels).includes(spec.id)) return spec;
  return {
    ...spec,
    variants: [...spec.variants, portVariant],
    plan: (variant) =>
      variant === spec.variants.length ? portSample(spec.id) : spec.plan(variant),
    models: (shop, p) => (p.name === portVariant ? build(shop, p) : spec.models(shop, p)),
  };
}
export function variantParts(spec: KitSpec, p: KitPlan) {
  return (p.id === '26' && p.name !== spec.name) ||
    urbanVariant(p.name) ||
    p.name === portVariant ||
    spanCatalogue.some((span) => span.name === p.name)
    ? [...new Set(p.pieces.map((piece) => piece.model))]
    : spec.parts;
}
