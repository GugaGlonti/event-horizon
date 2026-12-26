import { useMemo } from 'react';
import type { AssetEntry } from '@/engine/assets/assetManifest';
import { equipmentPart, SLOT_IDS, shipModel } from '@/engine/fleet/definitions';
import type { ShipFit } from '@/engine/fleet/fleetTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { ProductionAsset } from '@/features/assets/ProductionAsset';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import type { EngineLighting } from '../engineLighting';

const upgradeSlots = ['weapon', 'engine'] as const;

interface EquipmentProps {
  fit: ShipFit;
  hull: AssetEntry;
  engineLighting: EngineLighting;
}

function EquipmentSlot({
  slot,
  fit,
  hull,
  engineLighting,
}: EquipmentProps & {
  slot: (typeof upgradeSlots)[number];
}) {
  const part = fit.equipment[SLOT_IDS.indexOf(slot)];
  const installed = part ? equipmentPart(part).asset : undefined;
  const entry =
    installed && part !== shipModel(fit.model).mandatory[slot]
      ? productionAsset(installed)
      : undefined;
  const loaded = useProductionAsset(entry);
  const sockets = useMemo(
    () =>
      hull.attachments.filter(({ kind }) => kind === (slot === 'weapon' ? 'projectile' : 'engine')),
    [hull, slot],
  );
  if (loaded.status !== 'ready') return null;
  const { asset } = loaded;
  const muzzle = asset.entry.attachments.find(({ kind }) => kind === 'projectile')?.translation;
  return sockets.map(({ name, translation, rotation, radius }) => (
    <group key={name} position={translation} quaternion={rotation}>
      <group
        position={muzzle ? [-muzzle[0], -muzzle[1], -muzzle[2]] : [0, 0, 0]}
        scale={slot === 'engine' ? (radius ?? 0.31) / 0.31 : 1}
      >
        <ProductionAsset asset={asset} lod="auto" surfaceEffect={engineLighting} />
      </group>
    </group>
  ));
}

export function MountedEquipment(props: EquipmentProps) {
  return upgradeSlots.map((slot) => <EquipmentSlot key={slot} slot={slot} {...props} />);
}
