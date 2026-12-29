import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { Scene } from '@/engine/fleet/story/cinematic';
import type { CinematicSession } from './CinematicSession';
import { btn, field, Inspector, number, track } from './ClipInspector';
import { type Clip, catalogue, clips, decodeDraft, StudioTransport } from './studioTransport';

const rows = ['Camera', 'Socket', 'Pilot', 'Cell', 'Speech', 'Audio', 'Light', 'Titles'];
const colors = [
  'bg-teal-900',
  'bg-sky-900',
  'bg-indigo-900',
  'bg-amber-900',
  'bg-emerald-900',
  'bg-purple-900',
  'bg-rose-900',
  'bg-slate-700',
];
function Clock({ t }: { t: number }) {
  return (
    <span className="shrink-0 tabular-nums text-instrument">
      {(t / 120).toFixed(2)} s · {t}t
    </span>
  );
}
export default function CinematicLab({ direction }: { direction: CinematicSession }) {
  const [studio] = useState(() => new StudioTransport(direction));
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [selected, select] = useState(studio.scene.shots[0]?.id);
  const [error, warn] = useState('');
  const [board, reference] = useState('');
  const [compare, toggle] = useState(false);
  const [notice, setNotice] = useState('Live preview · saves disabled');
  const history = useRef<Scene[]>([]);
  const file = useRef<HTMLInputElement>(null),
    image = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    direction.preview = studio;
    studio.seek(studio.tick);
    const id = setInterval(refresh, 100);
    return () => {
      clearInterval(id);
      studio.dispose();
      direction.preview = undefined;
    };
  }, [studio, direction]);
  useEffect(
    () => () => {
      if (board) URL.revokeObjectURL(board);
    },
    [board],
  );
  const { scene, tick } = studio;
  const all = clips(scene);
  const clip = all.find((c) => c.id === selected) ?? scene.prompt;
  const meter = studio.meter;
  const seek = (at: number) => {
    studio.seek(at);
    refresh();
  };
  const choose = (c: Clip) => {
    select(c.id);
    warn('');
    seek(c.at);
  };
  const run = (action: () => void) => {
    try {
      action();
      warn('');
    } catch (e) {
      warn(e instanceof Error ? e.message.slice(0, 200) : 'Invalid scene');
    }
    refresh();
  };
  function replace(value: unknown) {
    run(() => {
      studio.open(value);
      select(studio.scene.shots[0]?.id);
      history.current = [];
      setNotice(`Validated · ${studio.scene.id}`);
      void studio.waveforms();
    });
  }
  function change(fn: (draft: Scene) => void) {
    run(() => {
      const draft = structuredClone(scene);
      fn(draft);
      draft.cues.sort((a, b) => a.at - b.at);
      draft.shots.sort((a, b) => a.at - b.at);
      const next = clips(draft).find((c) => c.id === selected);
      studio.open(draft, next && next.at !== clip.at ? next.at : tick);
      history.current = [...history.current.slice(-19), scene];
      setNotice('Draft · export to keep changes');
    });
  }
  function update(patch: Partial<Clip>) {
    change((d) => {
      const c = clips(d).find((c) => c.id === clip.id);
      if (c) Object.assign(c, patch);
    });
  }
  function download(metrics = false) {
    run(() => {
      const draft = decodeDraft(scene, direction);
      const data = metrics
        ? {
            id: draft.id,
            revision: draft.revision,
            viewport: [innerWidth, innerHeight],
            shots: Object.fromEntries(studio.records),
          }
        : draft;
      const link = document.createElement('a');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      link.href = url;
      link.download = `${data.id}${metrics ? '.metrics' : ''}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNotice(`Validated and exported · ${data.id}`);
    });
  }
  const duration = scene.exit.at;
  const pct = (at: number) => `${(at * 100) / duration}%`;
  if (studio.handoff)
    return (
      <div className="pointer-events-auto absolute top-4 left-4 z-40 bg-console p-3 font-mono text-phosphor">
        Walking camera · input held · no save{' '}
        <button type="button" className={btn} onClick={() => seek(tick)}>
          Back to edit
        </button>
      </div>
    );
  return (
    <section
      aria-label="Cinematic Laboratory"
      className="pointer-events-auto absolute inset-0 z-40 font-mono text-[12px] leading-4 text-phosphor normal-case"
    >
      <header className="absolute inset-x-0 top-0 flex h-[50px] items-center gap-2 overflow-x-auto border-b border-line bg-console px-3">
        <h2 className="shrink-0 tracking-widest text-instrument">CINE / 14.5</h2>
        <select
          aria-label="Production"
          className={`${btn} bg-console`}
          value={scene.id}
          onChange={(e) => replace(catalogue.find((c) => c.scene.id === e.target.value)?.scene)}
        >
          {catalogue.map((c) => (
            <option value={c.scene.id} key={c.scene.id}>
              {c.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btn}
          disabled={!history.current.length}
          onClick={() => {
            const s = history.current.pop();
            if (s) studio.open(s, tick);
            warn('');
            refresh();
          }}
        >
          Undo
        </button>
        <button type="button" className={btn} onClick={() => file.current?.click()}>
          Open JSON
        </button>
        <input
          aria-label="Scene file"
          ref={file}
          type="file"
          accept=".json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 262144) {
              warn('Scene exceeds 256 KiB');
              return;
            }
            try {
              replace(JSON.parse(await f.text()));
            } catch {
              warn('Unreadable scene file');
            }
          }}
        />
        <button type="button" className={btn} onClick={() => download()}>
          Export JSON
        </button>
        <input
          aria-label="Reference image"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          ref={image}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              reference(URL.createObjectURL(f));
              toggle(true);
            }
          }}
        />
        <button type="button" className={btn} onClick={() => image.current?.click()}>
          Board +
        </button>
        {board && (
          <button
            type="button"
            className={btn}
            aria-pressed={compare}
            onClick={() => toggle(!compare)}
          >
            Compare
          </button>
        )}
        <button
          type="button"
          className={`${btn} ml-auto`}
          onClick={() => {
            studio.exit();
            refresh();
          }}
        >
          Handoff
        </button>
        <span className="shrink-0 text-phosphor-dim">Esc · Menu</span>
      </header>
      <aside className="absolute bottom-0 top-[50px] right-0 w-[302px] overflow-auto border-l border-line bg-console px-4 py-3">
        <p role="status" className={error ? 'mb-3 text-amber-300' : 'mb-3 text-phosphor-dim'}>
          {error || notice}
        </p>
        <p className="text-instrument">
          {direction.view.shot.toUpperCase()}　/　{number(direction.view.fov).toFixed(1)}°
        </p>
        <div className="mb-3 text-[11px] tabular-nums text-phosphor-dim">
          {meter && (
            <>
              {((meter.seconds * 1000) / Math.max(1, meter.frames)).toFixed(1)} ms · peak{' '}
              {meter.worst.toFixed(0)} ms · {meter.calls} draws
              <br />
              {meter.textures} tex · {meter.geometries} geo · {Math.round(meter.triangles / 1000)}k
              tri
              <br />
              Voice wait {meter.stalls.toFixed(2)} s · {meter.longFrames} frames &gt;50 ms
            </>
          )}
        </div>
        <button type="button" className={`${btn} mb-2`} onClick={() => download(true)}>
          Shot report
        </button>
        <label>
          Inspect clip
          <select
            className={`${field} mb-3`}
            aria-label="Inspect clip"
            value={clip.id}
            onChange={(e) => {
              const c = all.find((c) => c.id === e.target.value);
              if (c) choose(c);
            }}
          >
            {all.map((c) => (
              <option key={c.id} value={c.id}>
                {rows[track(c)]} / {c.id}
              </option>
            ))}
          </select>
        </label>
        <Inspector clip={clip} update={update} studio={studio} change={change} />
      </aside>
      <div className="pointer-events-none absolute top-[50px] right-[302px] bottom-[218px] left-0">
        <div className="absolute top-3 left-4 bg-black/70 px-2 py-1 tracking-widest text-white">
          PREVIEW　{scene.id} / v{scene.revision}
        </div>
        {Math.abs(tick - scene.prompt.at) < 18 && (
          <div className="absolute inset-x-0 top-3 mx-auto w-fit bg-black/90 px-3 py-1 text-instrument">
            E · {scene.prompt.text}
          </div>
        )}
        {studio.playingText && (
          <div className="absolute inset-x-6 bottom-4 mx-auto w-fit max-w-[85%] bg-black/80 px-3 py-1.5 text-center text-sm text-white">
            {studio.playingText}
          </div>
        )}
        {compare && board && (
          <img
            src={board}
            alt="Local reference board"
            className="absolute top-3 right-3 h-[36%] w-[39%] border border-line bg-black object-contain"
          />
        )}
      </div>
      <div className="absolute right-[302px] bottom-0 left-0 h-[218px] border-t border-line bg-console px-3">
        <div className="flex h-[42px] items-center gap-1 overflow-x-auto">
          <button
            className={btn}
            type="button"
            aria-label="Previous tick"
            onClick={() => seek(tick - 1)}
          >
            −1
          </button>
          <button
            className={btn}
            type="button"
            onClick={() => {
              studio.play();
              void studio.waveforms();
              refresh();
            }}
          >
            {studio.playing ? 'Pause' : 'Play'}
          </button>
          <button
            className={btn}
            type="button"
            aria-label="Next tick"
            onClick={() => seek(tick + 1)}
          >
            +1
          </button>
          <Clock t={tick} />
          <button
            type="button"
            className={btn}
            aria-pressed={studio.loop}
            onClick={() => {
              studio.stop();
              studio.loop = !studio.loop;
              refresh();
            }}
          >
            Loop shot
          </button>
          <button type="button" className={btn} onClick={() => choose(scene.prompt)}>
            ◆ Prompt
          </button>
          <button
            type="button"
            className={btn}
            aria-pressed={studio.muted}
            onClick={() => {
              studio.stop();
              studio.muted = !studio.muted;
              refresh();
            }}
          >
            Mute
          </button>
          <button
            type="button"
            className={btn}
            aria-pressed={studio.reduced}
            onClick={() => {
              studio.reduced = !studio.reduced;
              seek(tick);
            }}
          >
            Still
          </button>
          <button
            type="button"
            className={btn}
            aria-pressed={studio.low}
            onClick={() => {
              studio.low = !studio.low;
              refresh();
            }}
          >
            Half res
          </button>
        </div>
        <div className="relative ml-[60px] h-[170px]">
          <input
            type="range"
            min={0}
            max={duration - 1}
            aria-label="Scene tick"
            value={tick}
            onChange={(e) => seek(Number(e.target.value))}
            className="block h-[16px] w-full accent-amber-300"
          />
          {rows.map((row, i) => {
            const items = all.filter((c) => track(c) === i);
            return (
              <div className="relative mt-px h-[18px] bg-white/5" key={row}>
                <span className="absolute -left-[60px] text-[11px] text-phosphor-dim">{row}</span>
                {items.map((c, index) => {
                  const n =
                    'duration' in c
                      ? c.duration
                      : 'window' in c
                        ? 24
                        : 'sound' in c
                          ? Math.min(96, (items[index + 1]?.at ?? duration) - c.at)
                          : (items[index + 1]?.at ?? duration) - c.at;
                  const peaks = 'line' in c ? studio.peaks.get(c.line) : null;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      title={`${c.id} · ${(c.at / 120).toFixed(2)} s`}
                      aria-label={`Select ${c.id}`}
                      onClick={() => choose(c)}
                      className={`absolute inset-y-0 min-w-[4px] overflow-hidden border-l border-white/40 px-1 text-left text-[11px] whitespace-nowrap text-white focus-visible:outline-2 focus-visible:outline-white ${colors[i]} ${selected === c.id ? 'z-10 ring-1 ring-amber-300' : ''}`}
                      style={{ left: pct(c.at), width: pct(n) }}
                    >
                      {peaks?.length ? (
                        <svg
                          className="absolute inset-0 h-full w-full text-emerald-300/70"
                          viewBox="0 0 100 2"
                          preserveAspectRatio="none"
                          aria-label="Recorded waveform"
                          role="img"
                        >
                          <title>Recorded waveform</title>
                          <path
                            stroke="currentColor"
                            strokeWidth=".7"
                            d={peaks.map((v, j) => `M${j} ${1 - v}v${v * 2}`).join(' ')}
                          />
                        </svg>
                      ) : null}
                      <span className="relative bg-black/30">{'window' in c ? '◆' : c.id}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          <div
            className="pointer-events-none absolute inset-y-0 border-l border-dashed border-amber-400"
            style={{ left: pct(scene.prompt.at) }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 z-20 border-l border-white"
            style={{ left: pct(tick) }}
          />
        </div>
      </div>
    </section>
  );
}
