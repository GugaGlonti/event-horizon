import { lazy, Suspense, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Appearance } from '@/engine/characters/appearance';
import { ASSET_LIBRARY_NAME, CHARACTER_LAB_NAME } from '@/engine/realms/realmDirectory';
import { assetTabs, InitialAssetLink, option } from './assetLinks';
import { Statistics } from './Statistics';
import { UsageButton, UsageProvider } from './UsagePanel';
import type { AssetTarget } from './usage';

const Structures = lazy(() =>
  import('@/features/structures/StructureLaboratory').then((m) => ({
    default: m.StructureLaboratory,
  })),
);
const Characters = lazy(() =>
  import('@/features/characters/CharacterLaboratory').then((m) => ({
    default: m.CharacterLaboratory,
  })),
);
const Production = lazy(() =>
  import('./AssetLaboratory').then((m) => ({ default: m.AssetLaboratory })),
);
const tabs = ['Architecture', CHARACTER_LAB_NAME, '3D Models', 'Usage & Statistics'] as const;
type Tab = (typeof tabs)[number];

export function AssetsRealm({
  characters,
  onLeave,
  onStart,
}: {
  characters: boolean;
  onLeave: () => void;
  onStart: (id: string, resume?: boolean) => void;
}) {
  const initial = useRef(true);
  const [tab, select] = useState<Tab>(() => {
    const linked = option(assetTabs, new URLSearchParams(globalThis.location?.search).get('tab'));
    return (linked && tabs[assetTabs.indexOf(linked)]) ?? (characters ? tabs[1] : tabs[0]);
  });
  const [draft, setDraft] = useState<Appearance>();
  const [target, setTarget] = useState<Exclude<AssetTarget, { type: 'visit' }>>();
  const [inspection, setInspection] = useState(0);
  function switchTo(next: Tab) {
    if (tab === next) return;
    setTarget(undefined);
    select(next);
  }
  function navigate(next: AssetTarget) {
    if (next.type === 'visit') return onStart(next.id);
    if (next.type === 'production') setInspection((n) => n + 1);
    setTarget({ ...next });
    select(next.type === 'stage' ? tabs[1] : next.type === 'production' ? tabs[2] : tabs[0]);
  }
  return (
    <UsageProvider navigate={navigate}>
      <div className="group/realm flex h-svh flex-col overflow-hidden bg-[#06141c] font-mono text-[clamp(12px,1vw,16px)] text-[#acf1dd] [--color-console:#0b2029] [--color-space:#06141c] [--color-line:#365b5d] [--color-phosphor:#acf1dd] [--color-phosphor-dim:#90b6b5] [--color-instrument:#ffce85]">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#598880] bg-[#0a1e27] px-[1.65vw] group-has-[[data-hide-assets],[data-walk]]/realm:hidden">
          <h1 className="flex items-center gap-2 pl-[4.5rem] max-[1280px]:pl-0 max-[1280px]:pt-3 max-[1280px]:tracking-normal font-bold text-[#ffedcc] uppercase tracking-[.18em]">
            <svg
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#ffc053"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <path d="m12 2 10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5v5" />
            </svg>
            {ASSET_LIBRARY_NAME}
          </h1>
          <div role="tablist" aria-label={ASSET_LIBRARY_NAME} className="flex">
            {tabs.map((name, i) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                tabIndex={tab === name ? 0 : -1}
                aria-controls="assets-content"
                className="cursor-pointer whitespace-nowrap border-b-2 border-transparent px-[1.1vw] py-3 uppercase tracking-wider max-[1280px]:tracking-normal max-[1280px]:px-2 hover:bg-[#14333d] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-selected:border-[#ffbc55] aria-selected:bg-[#32281c] aria-selected:text-[#ffce85]"
                onClick={() => switchTo(name)}
                onKeyDown={(e) => {
                  const next = (
                    {
                      ArrowLeft: (i + tabs.length - 1) % tabs.length,
                      ArrowRight: (i + 1) % tabs.length,
                      Home: 0,
                      End: tabs.length - 1,
                    } as Record<string, number>
                  )[e.key];
                  if (next === undefined) return;
                  e.preventDefault();
                  switchTo(tabs[next] ?? tabs[0]);
                  e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <UsageButton />
            <InstrumentButton
              variant="hud"
              aria-label={tab === tabs[1] ? 'Return to realm selection' : 'Exit library'}
              onClick={onLeave}
            >
              Exit library
            </InstrumentButton>
          </div>
        </header>
        <div
          id="assets-content"
          role="tabpanel"
          aria-label={tab}
          className="relative min-h-0 flex-1"
        >
          <Suspense
            fallback={
              <p className="p-6" role="status">
                Opening {tab}…
              </p>
            }
          >
            <InitialAssetLink.Provider value={initial}>
              {tab === tabs[0] && (
                <Structures
                  target={
                    target?.type === 'stage' || target?.type === 'production' ? undefined : target
                  }
                  onLeave={onLeave}
                />
              )}
              {tab === tabs[1] && (
                <Characters
                  draft={draft}
                  setDraft={setDraft}
                  target={target?.type === 'stage' ? target : undefined}
                  onStart={onStart}
                  onLeave={onLeave}
                />
              )}
              {tab === tabs[2] && (
                <Production
                  key={inspection}
                  target={target?.type === 'production' ? target : undefined}
                  onLeave={onLeave}
                />
              )}
              <Statistics active={tab === tabs[3]} onLeave={onLeave} />
            </InitialAssetLink.Provider>
          </Suspense>
        </div>
      </div>
    </UsageProvider>
  );
}
