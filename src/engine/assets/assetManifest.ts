import { z } from 'zod';

const number = z.number().finite();
const count = z.number().int().nonnegative();
const vector = z.tuple([number, number, number]);
const rotation = z
  .tuple([number, number, number, number])
  .refine((value) => Math.abs(Math.hypot(...value) - 1) < 0.001);
const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const extent = vector.refine((value) => value.every((axis) => axis > 0));
const collision = z.discriminatedUnion('shape', [
  z.object({ shape: z.literal('sphere'), center: vector, radius: number.positive() }),
  z.object({ shape: z.literal('box'), center: vector, halfExtents: extent }),
]);
const attachment = z.object({
  name: z.string().regex(/^AP_[a-z]+_[a-z0-9-]+$/),
  kind: z.enum([
    'cockpit',
    'camera',
    'engine',
    'thruster',
    'weapon',
    'projectile',
    'effect',
    'marking',
    'gear',
    'light',
    'sensor',
    'dock',
    'equipment',
    'turret',
    'hangar',
    'audio',
  ]),
  translation: vector,
  rotation,
  radius: number.positive().optional(),
});

export const assetCategory = z.enum([
  'character',
  'spacecraft',
  'capital',
  'station',
  'building',
  'environment',
  'equipment',
]);

const representation = z.object({
  node: z.string().regex(/^LOD[0-4]$/),
  triangles: count.positive(),
  vertices: count.positive(),
  draws: count.positive(),
  minimum: vector,
  maximum: vector,
});

const hash = z.string().regex(/^[a-f0-9]{64}$/);

export const assetEntry = z.object({
  id,
  name: z.string().min(1),
  role: z.string().min(1),
  category: assetCategory,
  source: z.string().regex(/^assets-source\/[a-zA-Z0-9_/-]+\.(?:py|blend)$/),
  sourceHash: hash,
  file: z.string().regex(/^[a-z0-9-]+\.[a-f0-9]{12}\.glb$/),
  hash,
  license: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.+-]{1,79}$/),
  attribution: z.object({ creator: z.string().min(1), sourceUrl: z.url() }).optional(),
  seed: count,
  dimensions: extent,
  lods: z.array(representation).min(1).max(5),
  collision: z.array(collision).max(32),
  attachments: z.array(attachment).max(64),
  paint: z.array(z.string()),
  animations: z.array(z.object({ name: z.string().min(1), seconds: number.positive() })),
  textures: z.array(
    z.object({
      name: z.string(),
      width: count.positive(),
      height: count.positive(),
      bytes: count.positive(),
      mipLevels: count.positive(),
      mime: z.enum(['image/png', 'image/jpeg', 'image/ktx2']),
    }),
  ),
  materials: z.array(z.string()).min(1),
  extensions: z.array(z.string()),
  bytes: count.positive(),
  rawBytes: count.positive(),
});

export const assetManifest = z.object({
  version: z.literal(1),
  assets: z
    .array(assetEntry)
    .refine(
      (assets) => new Set(assets.map((asset) => asset.id)).size === assets.length,
      'Duplicate asset ID',
    ),
});

export type AssetEntry = z.infer<typeof assetEntry>;
