import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Icon } from './Icon';
import { InstrumentButton } from './InstrumentButton';

const FullscreenContext = createContext<{ active: boolean; toggle: () => void } | null>(null);

async function enterFullscreen() {
  // Supporting browsers can deliver Escape to the game and reserve a long press for exit.
  const options = { navigationUI: 'hide', keyboardLock: 'browser' } as const;
  try {
    await document.documentElement.requestFullscreen(options);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotSupportedError')) throw error;
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  }
}

/** Fullscreen belongs to the desktop document, so switching realms preserves it. */
export function Fullscreen({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  const [error, setError] = useState('');
  const toggle = useCallback(async () => {
    if (!document.fullscreenEnabled && !document.fullscreenElement) {
      setError('Fullscreen is unavailable in this browser window.');
      return;
    }
    setError('');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await enterFullscreen();
    } catch {
      setError(
        document.fullscreenElement
          ? 'Use your browser’s fullscreen exit shortcut.'
          : 'Fullscreen unavailable. Check your browser’s site permissions.',
      );
    }
  }, []);

  useEffect(() => {
    function sync() {
      setActive(Boolean(document.fullscreenElement));
      setError('');
    }
    function shortcut(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.key !== 'Enter' ||
        target?.isContentEditable ||
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(target?.tagName ?? '')
      )
        return;
      event.preventDefault();
      if (!event.repeat) void toggle();
    }
    document.addEventListener('fullscreenchange', sync);
    window.addEventListener('keydown', shortcut);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      window.removeEventListener('keydown', shortcut);
    };
  }, [toggle]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(''), 4500);
    return () => window.clearTimeout(timer);
  }, [error]);

  return (
    <FullscreenContext value={{ active, toggle }}>
      {children}
      {error && (
        <p
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border border-instrument bg-console px-4 py-2 font-mono text-sm text-instrument"
        >
          {error}
        </p>
      )}
    </FullscreenContext>
  );
}

export function FullscreenButton({ compact = false }: { compact?: boolean }) {
  const fullscreen = useContext(FullscreenContext);
  if (!fullscreen) return null;
  const unavailable = !fullscreen.active && !document.fullscreenEnabled;
  const label = unavailable
    ? 'Fullscreen unavailable'
    : fullscreen.active
      ? 'Exit fullscreen'
      : 'Fullscreen';
  return (
    <InstrumentButton
      variant={compact ? 'quiet' : 'panel'}
      aria-label={label}
      aria-keyshortcuts="Alt+Enter"
      disabled={unavailable}
      onClick={fullscreen.toggle}
    >
      {compact && <Icon name="fullscreen" />}
      {label}
      {!unavailable && <kbd className="font-mono text-xs text-phosphor-dim">Alt+Enter</kbd>}
    </InstrumentButton>
  );
}
