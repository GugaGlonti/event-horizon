import { useState } from 'react';
import { FullscreenButton } from '@/components/ui/Fullscreen';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { MAIN_REALM_ID, REALMS, realmAvailable } from '@/engine/realms/realmDirectory';
import { cardCopy, type LauncherCard, performanceCard, RealmArrow, RealmCard } from './RealmCard';
import { lastMainSystem, recentRealms } from './realmStorage';
import type { LauncherSelection } from './testLinks';
import { useRealmScroll } from './useRealmScroll';
import './realmPicker.css';

const pad = (value: number) => String(value).padStart(2, '0');

export function RealmPicker({
  onSelect,
  testsEnabled,
  error,
}: {
  onSelect: (selection: LauncherSelection) => void;
  testsEnabled: boolean;
  error?: string | undefined;
}) {
  const [query, setQuery] = useState('');
  const [recent] = useState(recentRealms);
  const term = query.trim().toLowerCase();
  // Character walks retain their isolated simulation ID behind the Assets entry.
  const cards: LauncherCard[] = REALMS.filter(
    (realm) => realm.id !== 'character-lab' && realmAvailable(realm, testsEnabled),
  );
  if (import.meta.env.DEV && testsEnabled) cards.push(performanceCard);
  const matching = cards.filter((realm) => {
    const { title, description } = cardCopy[realm.id];
    return [
      title,
      description,
      realm.name,
      realm.type,
      realm.purpose,
      `${realm.category} realm`,
      realm.multiplayer ? 'offline / multiplayer' : 'offline',
    ].some((text) => text.toLowerCase().includes(term));
  });
  const mainSaved = lastMainSystem();
  const columns = Math.min(matching.length, Math.ceil(cards.length / 2));
  const { grid, slider, view, step } = useRealmScroll(matching.length);
  const canScroll = matching.length > 1 && !(view.start && view.end);
  return (
    <main
      aria-label="Realm selection"
      className="flex min-h-svh items-center bg-space bg-[radial-gradient(ellipse_at_82%_0%,#14362e,transparent_58%)] font-mono text-phosphor"
    >
      <div
        className={`mx-auto w-full min-w-0 px-[3vw] py-3 [@media(max-height:680px)]:py-1.5 ${testsEnabled ? 'max-w-[110rem]' : 'max-w-lg'}`}
      >
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-3">
          <div>
            <p className="flex items-center gap-2.5 text-xs uppercase tracking-[0.28em] text-phosphor-dim">
              <svg
                aria-hidden="true"
                width="31"
                height="21"
                viewBox="0 0 31 21"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                className="text-phosphor"
              >
                <g transform="rotate(-24 15.5 10.5)">
                  <circle cx="15.5" cy="10.5" r="8.5" />
                  <ellipse cx="15.5" cy="10.5" rx="15.6" ry="3.3" />
                  <path d="M10 8a6 6 0 0 1 11 0" fill="currentColor" stroke="none" />
                </g>
              </svg>
              Event Horizon
            </p>
            <h1 className="mt-2 text-[clamp(2.375rem,4vw,3.5rem)] font-bold leading-none tracking-tight">
              Select realm
            </h1>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <InstrumentButton
              onClick={() => onSelect({ realmId: MAIN_REALM_ID, scenarioId: 'mission-01' })}
            >
              Chapter I
            </InstrumentButton>
            <FullscreenButton />
            {testsEnabled && (
              <>
                <label className="mx-1 flex h-10 items-center gap-2 border border-line bg-console px-3 text-phosphor-dim focus-within:border-phosphor">
                  <svg
                    aria-hidden="true"
                    width="15"
                    height="15"
                    viewBox="0 0 16 16"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    fill="none"
                  >
                    <circle cx="6.5" cy="6.5" r="5" />
                    <path d="m10.5 10.5 4 4" />
                  </svg>
                  <input
                    type="search"
                    aria-label="Search realms"
                    placeholder="Search realms"
                    value={query}
                    onChange={(event) => {
                      if (grid.current) grid.current.scrollLeft = 0;
                      setQuery(event.target.value);
                    }}
                    className="w-[clamp(8rem,15vw,11.5rem)] text-sm text-focus outline-none placeholder:text-phosphor-dim"
                  />
                </label>
                {canScroll && (
                  <>
                    <InstrumentButton
                      aria-label="Previous realm"
                      className="h-10 w-11"
                      disabled={view.start}
                      onClick={() => step(-1)}
                    >
                      <RealmArrow back />
                    </InstrumentButton>
                    <InstrumentButton
                      aria-label="Next realm"
                      className="h-10 w-11"
                      disabled={view.end}
                      onClick={() => step(1)}
                    >
                      <RealmArrow />
                    </InstrumentButton>
                  </>
                )}
              </>
            )}
          </div>
        </header>
        {error && (
          <p
            role="alert"
            className="mt-5 border border-instrument/60 bg-instrument/10 p-4 text-sm text-instrument"
          >
            {error}
          </p>
        )}
        <div
          ref={grid}
          className="relative mt-4 [@media(max-height:680px)]:mt-2 grid auto-rows-fr gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            gridTemplateColumns:
              testsEnabled && columns
                ? `repeat(${columns}, minmax(min(100%, 11.875rem), 24rem))`
                : '1fr',
          }}
        >
          {matching.map((realm) => {
            const systemId = realm.id === MAIN_REALM_ID ? mainSaved : undefined;
            return (
              <RealmCard
                key={realm.id}
                realm={realm}
                columns={columns}
                number={pad(cards.indexOf(realm) + 1)}
                resume={Boolean(systemId)}
                recent={
                  (realm.id !== 'performance' && recent.includes(realm.id)) ||
                  (realm.id === 'structure-lab' && recent.includes('character-lab'))
                }
                onEnter={() =>
                  onSelect(systemId ? { realmId: realm.id, systemId } : { realmId: realm.id })
                }
              />
            );
          })}
          {!matching.length && (
            <p
              role="status"
              className="flex min-h-[clamp(24.25rem,54svh,30rem)] items-center text-phosphor-dim"
            >
              No realms match this search.
            </p>
          )}
        </div>
        {testsEnabled ? (
          <div
            className={
              canScroll
                ? 'mt-2 flex h-6 items-center gap-4 text-xs tracking-widest text-phosphor-dim'
                : 'sr-only'
            }
          >
            <span aria-live="polite">
              {pad(matching.length)} {matching.length === 1 ? 'realm' : 'realms'}
            </span>
            <input
              ref={slider}
              type="range"
              aria-label="Scroll through realms"
              disabled={!canScroll}
              onInput={(event) => {
                if (grid.current) grid.current.scrollLeft = event.currentTarget.valueAsNumber;
              }}
              className="realm-scroll h-6 min-w-0 grow cursor-ew-resize appearance-none outline-focus disabled:invisible"
            />
          </div>
        ) : (
          <p className="mt-5 text-sm text-phosphor-dim">
            Test realms are available in the development build.
          </p>
        )}
      </div>
    </main>
  );
}
