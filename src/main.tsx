import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isMobileDevice } from '@/app/isMobileDevice';
import { RealmLauncher } from '@/app/RealmLauncher';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { Fullscreen } from '@/components/ui/Fullscreen';
import { SceneMessage } from '@/components/ui/SceneMessage';
import '@/styles/index.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Event Horizon could not find its root element.');
}

createRoot(root).render(
  <StrictMode>
    {isMobileDevice(navigator) ? (
      <main aria-label="Event Horizon" className="relative min-h-svh bg-console">
        <SceneMessage title="Mobile devices are not supported">
          Open Event Horizon in a desktop browser to play.
        </SceneMessage>
      </main>
    ) : (
      <SceneErrorBoundary>
        <Fullscreen>
          <RealmLauncher />
        </Fullscreen>
      </SceneErrorBoundary>
    )}
  </StrictMode>,
);
