import { profileFor, type Report, readReport, type Side } from './reports';
import { baySegments, type Flight, surfaceSegments } from './trajectory';

// Only reached through the development launcher. The first 13.11.1 capture
// used a different format and mixed power sources, without paired aggregates.
const files = import.meta.glob<string>(
  ['/docs/benchmarks/rendering-13.11.*.json', '!/docs/benchmarks/rendering-13.11.1.json'],
  { eager: true, query: '?raw', import: 'default' },
);
export const unavailable: string[] = [];
export const reports = Object.entries(files)
  .flatMap(([path, source]) => {
    const id = path.slice(path.lastIndexOf('rendering-') + 10, -5);
    try {
      const report = readReport(id, JSON.parse(source));
      if (report) return [report];
    } catch {
      // An incomplete export should not hide previous reports.
    }
    unavailable.push(id);
    return [];
  })
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));

// Index paths only. No high-resolution photography or raw traces load on launch.
const photos = new Set(Object.keys(import.meta.glob('/docs/verification/milestone-13.11/*/*.png')));
const traces = new Set(
  Object.keys(
    import.meta.glob(
      '/test-results/13.11/*/{before,after}-frame-{surface,helios,solara}/*-profile.json',
    ),
  ),
);
export function tracePath(folder: string | undefined, id: string, file: string) {
  const path = `/test-results/13.11/${folder}/${id}/${file}-profile.json`;
  return traces.has(path) ? path : undefined;
}
const recordings = new Set(
  Object.keys(
    import.meta.glob([
      '/test-results/13.11/*/{before,after}-frame-surface/docking-lab-surface.json',
      '/test-results/13.11/*/{before,after}-bay/{in,out}.json',
    ]),
  ),
);

async function readRecording(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw Error('Missing recording');
  return response.json();
}

export function trajectorySource(report: Report, flight: Flight, side: Side) {
  const dir = `/test-results/13.11/${report.folder}`;
  if (flight === 'surface') {
    const p = profileFor(report, flight, side);
    if (!p) return;
    const positions = `${dir}/${p.id}/docking-lab-surface.json`;
    const frames = tracePath(report.folder, p.id, p.file);
    if (!frames || !recordings.has(positions)) return;
    return {
      files: [positions, frames],
      async load(signal: AbortSignal) {
        const [samples, trace] = await Promise.all([
          readRecording(positions, signal),
          readRecording(frames, signal),
        ]);
        if (!signal.aborted) return surfaceSegments(report, side, samples, trace);
      },
    };
  }
  const leg = flight === 'approach' ? 'in' : 'out';
  const file = `${dir}/${side}-bay/${leg}.json`;
  const reference = report.crossings?.[`${side}-bay-${leg}`];
  if (!reference || !recordings.has(file)) return;
  return {
    files: [file],
    async load(signal: AbortSignal) {
      return baySegments(await readRecording(file, signal), reference);
    },
  };
}

const views: Record<string, string> = {
  approach: 'Port Helios · Approach',
  landed: 'Port Helios · Landed',
  'helios-steady': 'Port Helios · Skyline',
  helios: 'Port Helios · City',
  'helios-matched': 'Port Helios · Matched city',
  arrivals: 'Port Helios · Arrivals',
  arena: 'Combat Arena · Patrol',
  fire: 'Combat Arena · Cannon fire',
  'arrivals-matched': 'Port Helios · Arrivals at matched time',
  powered: 'Port Helios · Powered',
  blackout: 'Port Helios · Blackout',
  restored: 'Port Helios · Power restored',
  partial: 'Port Helios · Landing marks',
  intact: 'Port Helios · Intact district',
  recovery: 'Port Helios · Damaged district',
  solara: 'Solara Orbital · Exterior',
  alignment: 'Solara Orbital · Docking alignment',
  gallery: 'Solara Orbital · Gallery',
  reboarding: 'Solara Orbital · Reboarding',
  hyperspace: 'Solara to Vesper · Hyperspace',
  reveal: 'Vesper · Arrival',
  pad: 'Landed P-8',
};
export function pictures(id: string) {
  return Object.entries(views).flatMap(([key, title]) => {
    const [name, variant] = key.split('-');
    // The review explicitly retained the retest's live docking photography.
    const source =
      id === '13.11.2-review' && (key === 'approach' || key === 'landed') ? '13.11.2-ac' : id;
    const path = (side: string) =>
      `/docs/verification/milestone-13.11/${source}/${name}-${side}${variant ? `-${variant}` : ''}.png`;
    const before = path('before'),
      after = path('after');
    return photos.has(before) && photos.has(after) ? [{ key, title, before, after }] : [];
  });
}
