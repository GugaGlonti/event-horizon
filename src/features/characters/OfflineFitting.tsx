import { useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import type { Appearance } from '@/engine/characters/appearance';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { CharacterStage } from './CharacterStage';
import { Wardrobe } from './Wardrobe';

const clips = ['Idle', 'Idle', 'Idle'];
const ignore = () => {};
export function OfflineFitting({
  initial,
  save,
  close,
}: {
  initial: Appearance;
  save: (value: Appearance) => boolean;
  close: () => void;
}) {
  const [look, change] = useState(initial);
  const [seated, preview] = useState(false);
  const [status, update] = useState('Loading pilot…');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_16rem] gap-4 normal-case">
      <div className="relative min-h-80 bg-space">
        <SceneErrorBoundary onError={() => update('Preview unavailable')}>
          <SceneCanvas
            label="Pilot fitting preview"
            pixelRatio={1}
            cameraSettings={{ position: [0, 1, -4], fov: 39, near: 0.025, far: 65 }}
            onContextLost={() => update('Preview unavailable')}
          >
            <CharacterStage
              look={look}
              view={seated ? 'Cockpit' : 'Profile'}
              selected={1}
              lighting="Hangar"
              playing={false}
              proposal={false}
              clips={clips}
              onStatus={update}
              onFit={ignore}
            />
          </SceneCanvas>
        </SceneErrorBoundary>
        <p className="absolute left-3 top-3 bg-space/85 p-2 text-xs text-phosphor">
          {status === 'Ready' ? 'P-8 · Drag to orbit' : status}
        </p>
      </div>
      <Wardrobe look={look} change={change} preview={preview} done={close} save={save} />
    </div>
  );
}
