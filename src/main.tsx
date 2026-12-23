import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { isMobileDevice } from '@/app/isMobileDevice';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { SceneMessage } from '@/components/ui/SceneMessage';
import '@/styles/index.css';

const App = lazy(() => import('@/app/App').then(({ App }) => ({ default: App })));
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
        <Suspense
          fallback={
            <SceneMessage title="Preparing the flight deck…">
              Plotting a course through Solara.
            </SceneMessage>
          }
        >
          <App />
        </Suspense>
      </SceneErrorBoundary>
    )}
  </StrictMode>,
);
