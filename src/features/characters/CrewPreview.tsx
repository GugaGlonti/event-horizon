import { useMemo, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { standard } from '@/engine/characters/appearance';
import { type Face, roster } from '@/engine/fleet/career';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { CharacterStage } from './CharacterStage';
import { families } from './characterLineups';

const ignore = () => {};

// A crew file previews one named actor. Its wardrobe is part of the skin
// and is independent of the pilot's saved appearance.
export function CrewPreview({ face, close }: { face: Face; close: () => void }) {
  const person = roster[face];
  const family = families.find((id) => person.folder.startsWith(`${id}/`));
  const models = useMemo(() => [productionAsset(`crew-${face}`)], [face]);
  const reduced = useReducedMotion();
  const [playing, play] = useState(!reduced);
  const [portrait, frame] = useState(true);
  const [clip, select] = useState('Idle');
  const [status, update] = useState('Loading model…');
  const clips = useMemo(() => [clip], [clip]);
  return (
    <section aria-label={`${person.name} crew file`} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-instrument">
          {person.name} · {person.species}
        </h3>
        <InstrumentButton onClick={close}>Back to portraits</InstrumentButton>
      </div>
      <div className="relative h-[clamp(17rem,46vh,34rem)] border border-line bg-space">
        <SceneErrorBoundary onError={() => update('Preview unavailable')}>
          <SceneCanvas
            label={`${person.name} 3D preview`}
            cameraSettings={{ position: [0, 1, -4], fov: 39, near: 0.025, far: 65 }}
            onContextLost={() => update('Preview unavailable')}
          >
            <CharacterStage
              roster={models}
              family={family ?? 'dogs'}
              look={standard}
              view={portrait ? 'Portrait' : 'Profile'}
              selected={0}
              lighting="Hangar"
              playing={playing}
              proposal={false}
              clips={clips}
              onStatus={update}
              onFit={ignore}
            />
          </SceneCanvas>
        </SceneErrorBoundary>
        <p className="pointer-events-none absolute bottom-2 left-2 bg-space/85 p-2 text-xs">
          {status === 'Ready' ? 'Drag to orbit · Scroll to zoom' : status}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <InstrumentButton aria-pressed={portrait} onClick={() => frame(true)}>
          Portrait
        </InstrumentButton>
        <InstrumentButton aria-pressed={!portrait} onClick={() => frame(false)}>
          Full body
        </InstrumentButton>
        <select
          aria-label="Crew animation"
          className="ml-auto border border-line bg-space p-2 text-sm focus-visible:outline-focus"
          value={clip}
          onChange={(event) => select(event.currentTarget.value)}
        >
          {models[0]?.animations.map(({ name }) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <InstrumentButton onClick={() => play(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </InstrumentButton>
      </div>
    </section>
  );
}
