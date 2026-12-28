import type { AssetEntry } from '@/engine/assets/assetManifest';
import { face } from '@/engine/fleet/career';
import { PortraitName } from '@/features/fleet/Portrait';

export function ActorName({ actor }: { actor: AssetEntry }) {
  // The configurable flight pilot has no fixed roster portrait.
  const character = face.safeParse(actor.id.replace(/^crew-/, ''));
  return character.success ? (
    <PortraitName face={character.data} size={18}>
      {actor.name}
    </PortraitName>
  ) : (
    actor.name
  );
}
