import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { PerspectiveCamera } from 'three';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import { starts } from '@/engine/fleet/story/chapterOne/bindings';
import { Chapter, type Phase } from '@/engine/fleet/story/chapterOne/mission';
import { prepareRoute } from '@/engine/fleet/story/chapterOne/route';
import { STORY_LAB_NAME } from '@/engine/realms/realmDirectory';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { acquireProductionAsset } from '@/features/assets/useProductionAsset';
import { models } from './set';
import { ChapterSound } from './sound';
import { Stage } from './stage';
import { ChapterSlot } from './storage';

function World({
  m,
  audio,
  publish,
  status,
}: {
  m: Chapter;
  audio: ChapterSound;
  publish: () => void;
  status: (s: string) => void;
}) {
  const gl = useThree((s) => s.gl),
    scene = useThree((s) => s.scene),
    camera = useThree((s) => s.camera);
  const stage = useRef<Stage | null>(null);
  const destination = useRef<Chapter | null>(null);
  const [loop] = useState(() => new FixedStepLoop(1 / 120, 0.1, 12));
  useEffect(() => {
    let live = true;
    const previous = scene.onAfterRender;
    scene.onAfterRender = (...args) => {
      previous.call(scene, ...args);
      const current = destination.current;
      if (current?.covered && !document.hidden) {
        current.destinationFrame();
        destination.current = null;
        publish();
      }
    };
    const leases = models.map((id) => acquireProductionAsset(gl, productionAsset(id)));
    const lost = () => status('Renderer interrupted');
    gl.domElement.addEventListener('webglcontextlost', lost);
    Promise.all(leases.map((l) => l.result))
      .then((assets) => {
        if (!live) return;
        prepareRoute();
        if (!(camera instanceof PerspectiveCamera)) throw Error('Missing perspective camera');
        stage.current = new Stage(scene, camera, assets);
        status('ready');
      })
      .catch((error) => {
        if (live) status(String(error));
      });
    return () => {
      live = false;
      destination.current = null;
      scene.onAfterRender = previous;
      gl.domElement.removeEventListener('webglcontextlost', lost);
      stage.current?.dispose();
      stage.current = null;
      for (const l of leases) l.release();
    };
  }, [gl, camera, scene, status, publish]);
  useFrame((_, dt) => {
    if (!stage.current) return;
    const before = m.phase,
      tick = m.clock;
    if (!m.paused) loop.advance(dt, m.step);
    else loop.reset();
    destination.current = m.covered ? m : null;
    stage.current.draw(m);
    audio.play(m);
    if (
      before !== m.phase ||
      (tick !== m.clock && (m.failed || Math.floor(tick / 12) !== Math.floor(m.clock / 12)))
    )
      publish();
  });
  return null;
}

function readout(m: Chapter) {
  const f = m.flight,
    a = m.chase;
  switch (m.phase) {
    case 'forest':
      return `${m.run.pistol.spec.name} cell ${m.run.pistol.loaded} / ${m.run.pistol.ammo.reserve}   ·   Health ${m.run.health}   /   ${Math.max(0, Math.ceil(47.8 - m.run.distance))} m`;
    case 'aft':
      return `${Math.max(0, Math.ceil(m.aftDistance))} m`;
    case 'turret':
      return (
        'Shield ' +
        Math.ceil(a.shield) +
        '   /   ' +
        (a.wave === 2 ? `Launch in ${Math.ceil(23 - a.elapsed)} s` : `${a.losses} of 3`)
      );
    case 'attack':
    case 'retreat':
      return (
        'Hull ' +
        f.hull +
        '   /   Shields ' +
        f.shield +
        '   /   ' +
        (m.phase === 'attack'
          ? `${Math.round(f.distance)} m   /   ${f.scars} hits`
          : m.time < 11
            ? 'Drives charging'
            : f.aligned
              ? 'ENTER   Jump'
              : 'Align with departure')
      );
    default:
      return '';
  }
}
function Overlay({ m }: { m: Chapter }) {
  const t = m.time,
    f = m.flight,
    a = m.chase,
    p = m.phase;
  const line = m.line,
    scope = p === 'clearing' && t >= 104 && t < 115;
  const flight = p === 'attack' || p === 'retreat';
  const blackout = p === 'failure' && t >= 47;
  const hit =
    (m.run.hurt && p === 'forest') ||
    (f.hurt && flight) ||
    (p === 'turret' && a.wave === 2 && a.elapsed < 0.43);
  const title = p === 'credits' || (p === 'clearing' && t < 4);
  return (
    <div
      className="pointer-events-none absolute inset-0 text-white"
      style={{
        background: hit
          ? 'radial-gradient(transparent 35%,#9f180caa)'
          : scope
            ? 'radial-gradient(circle,transparent 28vh,black 30vh)'
            : 'radial-gradient(ellipse,transparent 42%,#0007 100%)',
        boxShadow: m.skippable ? 'inset 0 7vh black, inset 0 -7vh black' : 'none',
      }}
    >
      {title && (
        <div
          className="absolute inset-0 grid place-items-center bg-black font-serif uppercase tracking-[.38em]"
          style={{ fontSize: p === 'credits' ? '1.35rem' : '2.3rem' }}
        >
          {p === 'credits' ? 'Event Horizon' : 'Chapter I'}
        </div>
      )}
      {m.skippable && (
        <p className="absolute right-7 bottom-3 text-xs uppercase tracking-widest text-white/60">
          Enter &nbsp; Skip
        </p>
      )}
      {p === 'pin' && (
        <div className="absolute top-[59%] left-1/2 -translate-x-1/2 bg-black/80 px-8 py-4 text-center text-xl tracking-widest uppercase">
          E &nbsp; Counter
          <div
            className="mt-2 h-1 bg-amber-300"
            style={{ width: `${100 * (1 - t / m.window)}%` }}
          />
        </div>
      )}
      {m.objective && p !== 'pin' && (
        <div className="absolute top-6 left-7 border-l-2 border-amber-200 bg-black/70 px-4 py-2 uppercase tracking-wider">
          <h2 className="text-base text-amber-200">{m.objective}</h2>
          <p className="mt-1 text-xs">{readout(m)}</p>
        </div>
      )}
      {flight && (
        <p className="absolute top-[40%] left-1/2 -translate-x-1/2 bg-black/60 px-3 text-sm text-amber-200">
          {(p === 'attack' ? f.onTarget : f.aligned)
            ? p === 'attack'
              ? 'ARRAY  •  FIRE'
              : t >= 11
                ? 'ENTER  •  JUMP'
                : 'ALIGNED'
            : f.bearing.x > 0
              ? 'TURN RIGHT  ›'
              : '‹  TURN LEFT'}
        </p>
      )}
      {(scope || flight) && (
        <div className="absolute top-1/2 left-1/2 h-10 w-10 -translate-1/2 rounded-full border border-white/80 text-center text-3xl leading-9">
          +
        </div>
      )}
      {p === 'turret' && (
        <div className="absolute inset-0 rounded-[35%] border-x-[4vw] border-b-[9vh] border-slate-950/85" />
      )}
      {p === 'turret' && a.wave === 2 && a.elapsed > 22.4 && (
        <div
          className="absolute inset-0 bg-sky-100"
          style={{ opacity: (a.elapsed - 22.4) / 0.6 }}
        />
      )}
      {p === 'failure' && t < 8 && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-black/75 p-4">
          L &nbsp; <meter max={8} value={t < 2 ? t : 2 + Math.sin(7 * t)} /> &nbsp; R &nbsp;{' '}
          <meter max={8} value={t} />
        </div>
      )}
      {m.objective && p !== 'pin' && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-black/75 px-5 py-2 text-xs whitespace-nowrap tracking-wider uppercase">
          {p === 'forest'
            ? 'WASD  Run   ·   ← →  Aim   ·   R  Reload'
            : p === 'aft'
              ? 'WASD  Walk to rear gun'
              : p === 'turret'
                ? 'Arrows  Aim'
                : 'W S  Thrust   ·   Arrows  Turn   ·   A D  Evade   ·   C  Camera'}
          {p !== 'aft' && '   ·   Hold Tab  Assist'}
          {p === 'forest'
            ? '   ·   Click or tap Space  Fire'
            : p !== 'aft' && p !== 'retreat' && '   ·   Space  Fire'}{' '}
          · Esc Pause
        </div>
      )}
      {line && (
        <div className="absolute inset-x-0 bottom-[12%] text-center">
          <div className="inline-block max-w-[74%] bg-black/80 px-5 py-2 font-sans text-[clamp(18px,2.4vh,30px)]">
            <span className="mr-3 font-mono text-[.79em] tracking-wider text-amber-200">
              {line.speaker}
            </span>
            {line.text}
          </div>
        </div>
      )}
      {((p === 'arrival' && t < 0.9) || (p === 'tunnel' && t > 139)) && (
        <div
          className="absolute inset-0 bg-sky-100"
          style={{ opacity: p === 'arrival' ? 1 - t / 0.9 : t - 139 }}
        />
      )}
      {blackout && (
        <div
          className="absolute inset-0 bg-black backdrop-blur-xs"
          style={{
            opacity:
              t < 50 ? Math.max(0.15, 1 - Math.abs(t - 49.2) * 2) : Math.min(1, (t - 50) / 2.8),
          }}
        />
      )}
    </div>
  );
}

const controls = new Set([
  'Enter',
  'Tab',
  'KeyE',
  'KeyR',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyC',
  'Space',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
]);
export function ChapterGame({
  start,
  lab,
  onLeave,
}: {
  start: string;
  lab: boolean;
  onLeave: () => void;
}) {
  const [slot] = useState(() => new ChapterSlot(lab));
  const [audio] = useState(() => new ChapterSound());
  const [status, setStatus] = useState('loading');
  const [attempt, retry] = useReducer((x) => x + 1, 0);
  const [, publish] = useReducer((x) => x + 1, 0);
  const initial = lab && starts.some((s) => s.id === start) ? (start as Phase) : 'credits';
  const [m, replace] = useState(() => {
    const mission = new Chapter(initial, slot.write);
    mission.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return mission;
  });
  const [started, begin] = useState(false);
  const resume = useCallback(() => {
    if (!m.quiet) audio.mix.unlock();
    m.blocked.clear();
    m.paused = false;
    begin(true);
    publish();
  }, [m, audio]);
  const reset = (phase: Phase, scars = 0) => {
    audio.stop();
    const next = new Chapter(phase, slot.write, scars);
    next.extended = m.extended;
    next.reduced = m.reduced;
    next.quiet = m.quiet;
    replace(next);
    begin(false);
  };
  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => {
    const pause = () => {
      m.pause();
      audio.stop();
      publish();
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (!e.repeat && status === 'ready' && m.phase !== 'black') {
          if (m.paused && started) resume();
          else pause();
        }
        return;
      }
      if (m.paused || !controls.has(e.code) || m.phase === 'black') return;
      e.preventDefault();
      if (!e.repeat) {
        m.down(e.code);
        publish();
      }
    };
    const up = (e: KeyboardEvent) => m.up(e.code);
    const fire = (e: MouseEvent) => {
      if (
        e.button === 0 &&
        e.target instanceof HTMLCanvasElement &&
        m.phase === 'forest' &&
        !m.paused &&
        !m.failed
      ) {
        m.down('Space');
        m.up('Space');
      }
    };
    const hidden = () => {
      if (document.hidden) pause();
    };
    if (status !== 'ready') pause();
    window.addEventListener('mousedown', fire);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('mousedown', fire);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [m, audio, resume, started, status]);
  const pin = m.phase === 'pin' && !m.paused && !m.failed;
  useEffect(() => {
    if (!pin) return;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        m.presented = true;
      });
    });
    return () => {
      cancelAnimationFrame(id);
      m.presented = false;
    };
  }, [pin, m]);
  const done = m.phase === 'black';
  const saved = m.paused ? slot.read() : undefined;
  const name = starts.find((s) => s.id === m.phase)?.name;
  return (
    <main
      className="fixed inset-0 bg-black font-mono text-white"
      data-chapter={m.phase}
      data-time={m.time.toFixed(1)}
      data-objective={m.objective}
    >
      <Canvas
        key={attempt}
        dpr={[1, 1.25]}
        camera={{ near: 0.025, far: 8000, fov: 50 }}
        gl={{ antialias: true }}
      >
        <World m={m} audio={audio} publish={publish} status={setStatus} />
      </Canvas>
      {done ? (
        <div className="absolute inset-0 grid place-content-center gap-6 bg-black text-center">
          <p className="tracking-[.35em] uppercase">End of Chapter I</p>
          {slot.unavailable && <p>Save unavailable</p>}
          <Button onClick={onLeave}>Return to launcher</Button>
        </div>
      ) : m.paused ? (
        <div className="absolute inset-0 flex items-center overflow-y-auto bg-gradient-to-r from-black via-black/65 to-transparent px-[8vw] py-5">
          <section className="my-auto max-w-xl">
            <p className="text-xs tracking-[.32em] text-amber-200 uppercase">
              {lab ? STORY_LAB_NAME : 'Event Horizon   /   Solo'}
            </p>
            <h1 className="mt-4 mb-7 font-serif text-5xl tracking-[.15em] uppercase">Chapter I</h1>
            {status === 'ready' ? (
              <>
                <div className="flex flex-wrap gap-3">
                  <Button primary onClick={resume}>
                    {started ? 'Resume' : name ? `Play · ${name}` : 'Start chapter'}
                  </Button>
                  {!started &&
                    saved &&
                    saved.checkpoint !== 'black' &&
                    saved.checkpoint !== m.phase && (
                      <Button onClick={() => reset(saved.checkpoint, saved.scars)}>
                        Continue · {saved.checkpoint}
                      </Button>
                    )}
                  {started && <Button onClick={() => reset(initial)}>Restart</Button>}
                  <Button onClick={onLeave}>Leave chapter</Button>
                </div>
                <div className="mt-8 grid gap-3 text-sm">
                  {(['extended', 'reduced', 'quiet'] as const).map((field, i) => (
                    <label key={field}>
                      <input
                        type="checkbox"
                        className="mr-3"
                        checked={m[field]}
                        onChange={() => {
                          m[field] = !m[field];
                          publish();
                        }}
                      />
                      {['Long counter window · 12 s', 'Reduced motion', 'Mute audio'][i]}
                    </label>
                  ))}
                  {lab && import.meta.env.DEV && (
                    <label>
                      Start at{' '}
                      <select
                        className="ml-2 bg-black p-2"
                        value={m.phase}
                        onChange={(e) => reset(e.target.value as Phase)}
                      >
                        <option value="credits">Credits</option>
                        {starts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.panel} · {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {slot.unavailable && <p>Checkpoint storage unavailable</p>}
                </div>
              </>
            ) : (
              <>
                <p className="mb-4">{status === 'loading' ? 'Preparing chapter…' : status}</p>
                {status !== 'loading' && (
                  <Button
                    onClick={() => {
                      setStatus('loading');
                      retry();
                    }}
                  >
                    Retry
                  </Button>
                )}
                <Button onClick={onLeave}>Cancel</Button>
              </>
            )}
          </section>
        </div>
      ) : m.failed ? (
        <div className="absolute inset-0 grid place-content-center bg-black/70 text-center">
          <h2 className="mb-4 text-xl">{m.failed}</h2>R · Retry checkpoint
        </div>
      ) : (
        <Overlay m={m} />
      )}
    </main>
  );
}
