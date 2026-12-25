import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import {
  MAIN_REALM_ID,
  REALMS,
  type RealmId,
  realmAvailable,
} from '@/engine/realms/realmDirectory';
import type { RealmSelection } from '@/engine/realms/realmTypes';
import { lastMainSystem, recentRealms } from './realmStorage';

export function RealmPicker({
  onSelect,
  testsEnabled,
  error,
}: {
  onSelect: (selection: RealmSelection) => void;
  testsEnabled: boolean;
  error?: string | undefined;
}) {
  const [query, setQuery] = useState('');
  const [recent] = useState(recentRealms);
  const matching = REALMS.filter(
    (realm) =>
      realmAvailable(realm, testsEnabled) &&
      `${realm.name} ${realm.type} ${realm.purpose}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const mainSaved = lastMainSystem();
  function enter(id: RealmId) {
    onSelect(
      id === MAIN_REALM_ID && mainSaved ? { realmId: id, systemId: mainSaved } : { realmId: id },
    );
  }
  return (
    <main
      aria-label="Realm selection"
      className="relative min-h-svh bg-space font-mono text-phosphor"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_77%_0%,#16382f_0%,transparent_52%)]"
      />
      <div className="relative mx-auto max-w-6xl px-6 py-10 lg:px-12 lg:py-14">
        <header className="border-b border-line pb-7">
          <p className="text-[11px] uppercase tracking-[0.3em] text-phosphor-dim">Event Horizon</p>
          <h1 className="mt-3 text-5xl font-bold tracking-tight text-phosphor sm:text-6xl">
            Select realm
          </h1>
        </header>
        {error && (
          <p
            role="alert"
            className="mt-5 border border-instrument/60 bg-instrument/10 p-4 text-sm text-instrument"
          >
            {error}
          </p>
        )}
        <section aria-labelledby="main-realms" className="pt-7">
          <h2
            id="main-realms"
            className="mb-3 text-xs uppercase tracking-[0.22em] text-phosphor-dim"
          >
            Main Realms
          </h2>
          <article className="relative grid items-center gap-6 overflow-hidden border border-phosphor/60 bg-console/90 p-6 sm:grid-cols-[1fr_auto] sm:p-8">
            <div
              className="pointer-events-none absolute -top-20 right-[14%] size-64 rounded-full border border-phosphor/15 bg-[radial-gradient(circle_at_35%_62%,#18594d66,transparent_72%)]"
              aria-hidden="true"
            />
            <div className="relative max-w-[42rem]">
              <h3 className="text-3xl font-semibold leading-tight">{REALMS[0].name}</h3>
              <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-phosphor-dim">
                {REALMS[0].purpose}
              </p>
              <p className="mt-4 text-[11px] uppercase tracking-wide text-instrument">
                Offline or multiplayer · Remembers your last system
              </p>
            </div>
            <InstrumentButton
              onClick={() => enter(MAIN_REALM_ID)}
              className="relative justify-self-start"
              data-realm-id={MAIN_REALM_ID}
            >
              {mainSaved ? 'Resume Main Universe' : 'Enter Main Universe'}
            </InstrumentButton>
          </article>
        </section>
        <section aria-labelledby="test-realms" className="pb-6 pt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="test-realms" className="text-xs uppercase tracking-[0.22em] text-phosphor-dim">
              Test Realms
            </h2>
            {testsEnabled && (
              <input
                type="search"
                aria-label="Search test realms"
                placeholder="Search test realms"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-64 max-w-full border border-line bg-console px-3 py-2 text-sm outline-focus"
              />
            )}
          </div>
          {testsEnabled ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matching
                .filter((realm) => realm.category === 'TEST')
                .map((realm) => (
                  <article
                    key={realm.id}
                    className="flex min-h-55 flex-col border border-line bg-console/85 p-5 hover:border-phosphor/50"
                  >
                    <p className="text-[10px] uppercase tracking-wide text-instrument">
                      {realm.type}
                    </p>
                    <h3 className="mt-2 text-xl leading-tight">{realm.name}</h3>
                    <p className="mb-3 mt-2 grow text-sm leading-relaxed text-phosphor-dim">
                      {realm.purpose}
                    </p>
                    <p className="mb-3 text-[10px] uppercase text-phosphor-dim">
                      {realm.multiplayer ? 'Offline or multiplayer' : 'Offline'} · Disposable
                      {recent.includes(realm.id) ? ' · Recently visited' : ''}
                    </p>
                    <InstrumentButton
                      onClick={() => enter(realm.id)}
                      data-realm-id={realm.id}
                      className="self-start"
                      aria-label={`Enter ${realm.name}`}
                    >
                      Enter realm
                    </InstrumentButton>
                  </article>
                ))}
              {!matching.some((realm) => realm.category === 'TEST') && (
                <p className="text-sm text-phosphor-dim">No test realms match this search.</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-phosphor-dim">
              Test realms are available in the development build.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
