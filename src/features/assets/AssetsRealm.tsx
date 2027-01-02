import { lazy, type RefObject, Suspense } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { courseIds } from '@/engine/realms/courseIds';
import { ASSET_LIBRARY_NAME, CHARACTER_LAB_NAME } from '@/engine/realms/realmDirectory';
import {
  type AssetDestination,
  type AssetTab,
  assetTabs,
} from '@/features/realms/launchDestinations';
import { LibraryContext, option } from './assetLinks';
import { Statistics } from './Statistics';
import { UsageBrowser, UsageButton, UsageProvider } from './UsagePanel';
import { type LibraryReturn, useLibraryNavigation } from './useLibraryNavigation';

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
const labels: Record<AssetTab, string> = {
  all: 'All Assets',
  architecture: 'Architecture',
  characters: CHARACTER_LAB_NAME,
  models: '3D Models',
  statistics: 'Usage & Statistics',
};
export function AssetsRealm({
  destination,
  historyGuard,
  restore,
  onLeave,
  onStart,
}: {
  destination: AssetDestination;
  historyGuard: RefObject<(() => boolean) | null>;
  onLeave: () => void;
  restore?: LibraryReturn | undefined;
  onStart: (id: string, resume: boolean, source: LibraryReturn) => void;
}) {
  const nav = useLibraryNavigation(destination, onLeave, onStart, historyGuard, restore);
  const { tab, target, revision, modal, home, position, notice, params } = nav.route;
  return (
    <UsageProvider
      survey={nav.survey}
      navigate={nav.navigate}
      searches={nav.searches}
      choices={nav.choices}
      choose={nav.choose}
      play={nav.play}
      modal={modal}
      notice={notice}
      position={position}
      change={nav.browse}
    >
      <div className="group/realm flex h-svh flex-col overflow-hidden bg-[#06141c] font-mono text-[clamp(12px,1vw,16px)] text-[#acf1dd] [--color-console:#0b2029] [--color-space:#06141c] [--color-line:#365b5d] [--color-phosphor:#acf1dd] [--color-phosphor-dim:#90b6b5] [--color-instrument:#ffce85]">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#598880] bg-[#0a1e27] px-[1.65vw] group-has-[[data-hide-assets],[data-walk]]/realm:hidden">
          <h1 className="flex items-center gap-2 max-[1150px]:sr-only max-[1280px]:tracking-normal font-bold text-[#ffedcc] uppercase tracking-[.18em]">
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
            {assetTabs.map((name, i) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                tabIndex={tab === name ? 0 : -1}
                aria-controls="assets-content"
                className="cursor-pointer whitespace-nowrap border-b-2 border-transparent px-[1.1vw] py-3 uppercase tracking-wider max-[1280px]:tracking-normal max-[1280px]:px-2 hover:bg-[#14333d] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-selected:border-[#ffbc55] aria-selected:bg-[#32281c] aria-selected:text-[#ffce85]"
                onClick={() => nav.switchTo(name)}
                onKeyDown={(e) => {
                  const next = (
                    {
                      ArrowLeft: (i + assetTabs.length - 1) % assetTabs.length,
                      ArrowRight: (i + 1) % assetTabs.length,
                      Home: 0,
                      End: assetTabs.length - 1,
                    } as Record<string, number>
                  )[e.key];
                  if (next === undefined) return;
                  e.preventDefault();
                  nav.switchTo(assetTabs[next] ?? 'all');
                  e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
                }}
              >
                {labels[name]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {nav.backToRanking && (
              <InstrumentButton variant="hud" onClick={nav.backToRanking}>
                Back to ranking
              </InstrumentButton>
            )}
            {nav.route.local ? (
              <InstrumentButton variant="hud" onClick={nav.returnFromTest}>
                Back to library
              </InstrumentButton>
            ) : (
              tab !== 'all' && <UsageButton />
            )}
            <InstrumentButton
              variant="hud"
              aria-label={tab === 'characters' ? 'Return to realm selection' : 'Exit library'}
              onClick={nav.exit}
            >
              Exit library
            </InstrumentButton>
          </div>
        </header>
        {notice && !modal && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-line bg-[#382410] px-5 py-1 text-instrument"
          >
            <span className="truncate">{notice}</span>
            <button
              type="button"
              className="cursor-pointer underline focus-visible:outline-2"
              onClick={nav.dismiss}
            >
              Dismiss
            </button>
          </div>
        )}
        <div
          id="assets-content"
          role="tabpanel"
          aria-label={labels[tab]}
          data-selected-asset={nav.key}
          className="relative min-h-0 flex-1"
        >
          <Suspense
            fallback={
              <p className="p-6" role="status">
                Opening {labels[tab]}…
              </p>
            }
          >
            <LibraryContext.Provider key={revision} value={nav.context}>
              {tab === 'all' && !modal && (
                <main className="mx-auto flex h-full max-w-[1640px] flex-col gap-3 px-[2.4vw] py-4">
                  <UsageBrowser
                    selection={home}
                    position={position}
                    update={nav.browse}
                    go={nav.navigate}
                  />
                </main>
              )}
              {tab === 'architecture' && <Structures onLeave={nav.back} />}
              {tab === 'characters' && (
                <Characters
                  initialCourse={option(Object.values(courseIds), params.get('course'))}
                  draft={nav.draft}
                  setDraft={nav.setDraft}
                  target={target?.type === 'stage' ? target : undefined}
                  onStart={nav.launch}
                  returnTo={
                    nav.route.local ? (nav.route.local.stage ? 'stage' : 'library') : undefined
                  }
                  onLeave={nav.back}
                />
              )}
              {tab === 'models' && (
                <Production
                  target={target?.type === 'production' ? target : undefined}
                  onStage={() => nav.switchTo('characters', 'stage')}
                />
              )}
              {tab === 'statistics' && <Statistics position={nav.ranking} />}
            </LibraryContext.Provider>
          </Suspense>
        </div>
      </div>
    </UsageProvider>
  );
}
