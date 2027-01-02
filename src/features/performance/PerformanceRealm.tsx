import { useEffect, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { performanceCard } from '@/features/realms/launcherCards';
import { RealmArrow } from '@/features/realms/RealmCard';
import { writeTestLink } from '@/features/realms/testLinks';
import { reports, unavailable } from './catalogue';
import { FrameAnalysis } from './FrameAnalysis';
import { History } from './History';
import { Overview } from './Overview';
import { eyebrow, input } from './presentation';
import { type Metric, type Route, routeIds, routes, site } from './reports';
import { Screens } from './Screens';
import { Trajectories } from './Trajectories';

const pages = ['Overview', 'Frame analysis', '3D trajectories', 'History', 'Screenshots'] as const;
type Page = (typeof pages)[number];

export function PerformanceRealm({ onLeave }: { onLeave: () => void }) {
  const [link, setLink] = useState(() => new URLSearchParams(location.search));
  const [id, setId] = useState(
    () => (link.has('trajectory') && link.get('perfReport')) || reports.at(-1)?.id,
  );
  const [route, setRoute] = useState<Route>('surface');
  const [metric, setMetric] = useState<Metric>('fps');
  const [page, setPage] = useState<Page>(link.has('trajectory') ? '3D trajectories' : 'Overview');
  const report = reports.find((r) => r.id === id);
  function clearLink() {
    setLink(new URLSearchParams());
    writeTestLink({ realm: 'performance' }, true);
  }
  useEffect(() => {
    function onEscape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) onLeave();
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [onLeave]);
  const shared = { route, metric, setMetric };
  return (
    <main
      aria-label={performanceCard.name}
      data-active-realm="performance"
      className="min-h-svh select-text bg-[#060e0e] bg-[radial-gradient(ellipse_at_75%_0%,#12362c80,transparent_63%)] px-[3vw] py-3 [@media(min-height:840px)]:py-5 font-mono text-copy"
    >
      <div className="mx-auto max-w-[94rem]">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <svg
              aria-hidden="true"
              viewBox="0 0 52 52"
              className="size-13 text-phosphor"
              fill="none"
              stroke="currentColor"
            >
              <circle cx="26" cy="26" r="22" opacity=".6" strokeDasharray="1 3" strokeWidth="4" />
              <path d="M1 27H14l5-8 6 18 7-25 5 15h14" strokeWidth="2.5" strokeLinejoin="round" />
            </svg>
            <div>
              <p className={eyebrow}>Event Horizon / Development Tools</p>
              <h1 className="text-4xl leading-tight tracking-tight text-[#d9ffe1]">
                {performanceCard.name}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <span className={eyebrow}>Read only</span>
            {reports.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-phosphor-dim">
                Report
                <select
                  className={input}
                  value={id}
                  onChange={(e) => {
                    if (page === '3D trajectories') clearLink();
                    setId(e.target.value);
                  }}
                >
                  {!report && (
                    <option value={id} disabled>
                      Report unavailable
                    </option>
                  )}
                  {reports.toReversed().map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <InstrumentButton onClick={onLeave} aria-label="Return to realm selection">
              <RealmArrow back /> Realms
            </InstrumentButton>
          </div>
        </header>
        {unavailable.length > 0 && (
          <p role="status" className="my-4 text-instrument">
            Skipped unreadable reports · {unavailable.join(', ')}
          </p>
        )}
        {report ? (
          <>
            <div className="my-3 [@media(min-height:840px)]:my-4 flex flex-wrap items-center justify-between gap-2 border-y border-line py-1.5">
              <nav aria-label="Performance views" className="flex flex-wrap gap-1">
                {pages.map((p) => (
                  <InstrumentButton
                    variant="hud"
                    key={p}
                    aria-pressed={p === page}
                    onClick={() => {
                      if (page === '3D trajectories' && page !== p) clearLink();
                      setPage(p);
                    }}
                  >
                    {p}
                  </InstrumentButton>
                ))}
              </nav>
              {page === 'History' || page === 'Frame analysis' ? (
                <select
                  aria-label="Scenario"
                  className={input}
                  value={route}
                  onChange={(e) => setRoute(e.target.value as Route)}
                >
                  {routeIds.map((r) => (
                    <option key={r} value={r}>
                      {site(r)} · {routes[r]}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm uppercase tracking-wide text-phosphor-dim">
                  {report.graphics} · {report.css.join(' × ')} · DPR {report.dpr} · AC
                </p>
              )}
            </div>
            {page === 'Overview' && (
              <Overview report={report} {...shared} setRoute={setRoute} open={setPage} />
            )}
            {page === 'History' && <History report={report} {...shared} />}
            {page === '3D trajectories' && (
              <Trajectories key={report.id} report={report} route={route} link={link} />
            )}
            {page === 'Frame analysis' && (
              <FrameAnalysis key={report.id + route} report={report} route={route} />
            )}
            {page === 'Screenshots' && <Screens key={report.id} report={report} route={route} />}
            <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3 text-sm text-phosphor-dim">
              <span>
                {report.hardware} · {report.graphics} · DPR {report.dpr}
              </span>
              <a
                className="underline underline-offset-4 hover:text-phosphor focus-visible:outline-focus"
                href={`/docs/benchmarks/rendering-${report.id}.json`}
                target="_blank"
                rel="noreferrer"
              >
                Source report ↗
              </a>
            </footer>
          </>
        ) : (
          <p
            role="status"
            data-trajectory-state={page === '3D trajectories' ? 'unavailable' : undefined}
            className="my-12 text-instrument"
          >
            {reports.length
              ? 'This report is unavailable. Select another report.'
              : 'No compatible 13.11 reports found in docs/benchmarks.'}
          </p>
        )}
      </div>
    </main>
  );
}
