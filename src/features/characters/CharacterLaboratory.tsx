import { useEffect, useRef, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { characterStarts } from '@/engine/realms/characterLab';
import { CHARACTER_LAB_ID } from '@/engine/realms/realmDirectory';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { LabSelector, panelInput, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { CharacterStage, lights, type View, views } from './CharacterStage';
import {
  crew as baseCrew,
  crewIds,
  type Family,
  families,
  groupClips,
  lineups,
} from './characterLineups';
import type { inspectFit } from './fitReview';
import { readVisit } from './hangarVisit';
import { readAppearance, standard } from './pilotAppearance';
import { WalkingLaboratory } from './WalkingLaboratory';
import { Wardrobe } from './Wardrobe';

const caption = 'text-[11px] uppercase tracking-[.19em] text-phosphor-dim';
const hints = {
  Lineup: 'Canine scale · 0.5 m grid',
  Profile: 'Side silhouette · selected dog',
  Portrait: 'Expression study · selected actor',
  Twins: 'Same rig · selected clip on left, locomotion on right',
  Cockpit: 'P-8 cutaway · canopy in cyan, paw pads in amber',
  Berth: 'Survey Hangar 1 · measured gear gap in amber',
};
const metres = (value: number) => `${value.toFixed(3)} m`;
type LineupPage = number | 'all';

export function CharacterLaboratory({
  onLeave,
  onStart,
}: {
  onLeave: () => void;
  onStart: (id: string, resumeVisit?: boolean) => void;
}) {
  const [confirmed, setConfirmed] = useState(readAppearance);
  const [look, setLook] = useState(confirmed ?? standard);
  const [editing, setEditing] = useState(false);
  const [hint, setHint] = useState(!confirmed);
  const [saved] = useState(readVisit);
  const reduced = useReducedMotion();
  const [course, setCourse] = useState<typeof walkingCourse>();
  const [{ family, page, crew }, setLineup] = useState<{
    family: Family;
    page: LineupPage;
    crew: typeof baseCrew;
  }>({ family: 'dogs', page: 0, crew: baseCrew });
  const { label, pages } = lineups[family];
  const reference = crew !== baseCrew;
  const [view, setView] = useState<View>('Lineup');
  const [selected, setSelected] = useState(1);
  const actor = crew[selected];
  const [clips, setClips] = useState(['Idle', 'Idle', 'Listen']);
  const timeline = useRef<HTMLInputElement>(null);
  const seek = useRef<number | null>(null);
  const [motion, setMotion] = useState<boolean>();
  const playing = motion ?? !reduced;
  const [lighting, setLighting] = useState<keyof typeof lights>('Hangar');
  const [proposal, setProposal] = useState(false);
  const [revision, setRevision] = useState(0);
  const [fit, setFit] = useState<ReturnType<typeof inspectFit>>();
  const [status, setStatus] = useState('Loading…');
  useEffect(() => {
    if (course) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (editing) {
        setLook(confirmed ?? standard);
        setEditing(false);
      } else onLeave();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [onLeave, course, editing, confirmed]);
  const showLineup = (next: Family, index: LineupPage = 0) => {
    if (family === next && index === page) return;
    const groups = lineups[next].pages;
    const lineup = index === 'all' ? groups.flat() : groups[index];
    if (!lineup?.length) return;
    setLineup({ family: next, page: index, crew: lineup });
    setSelected(lineup.length > 1 ? 1 : 0);
    setView('Lineup');
    setProposal(false);
    setFit(undefined);
    seek.current = null;
    setStatus('Decoding models…');
    setClips(lineup.map((actor) => (actor.id === 'crew-socket' ? 'Listen' : 'Idle')));
  };
  const keepReferencePose = () => {
    if (reference && timeline.current) seek.current = timeline.current.valueAsNumber / 1000;
  };
  const resetStage = () => {
    seek.current = null;
    setFit(undefined);
    setStatus('Reloading…');
    setRevision((v) => v + 1);
  };
  const returnToStage = () => {
    setStatus('Loading…');
    setFit(undefined);
    setCourse(undefined);
  };
  const chooseView = (next: View) => {
    if (view !== next) setProposal(false);
    keepReferencePose();
    setView(next);
  };
  const chooseClip = (name: string) =>
    setClips(
      reference ? groupClips(crew, name) : clips.map((clip, i) => (i === selected ? name : clip)),
    );
  const chooseScenario = (id: string) => {
    if (id === 'stage') return returnToStage();
    const deck = [walkingCourse, movingCourse, sealedChamber].find((item) => item.id === id);
    if (deck) {
      if (reference) showLineup('dogs');
      setCourse(deck);
    } else if (id === 'resume' && saved) onStart('landed-p8', true);
    else if (characterStarts.some((start) => start.id === id)) onStart(id);
  };
  const scenarios = (
    <>
      <option value="stage">Character stage</option>
      <optgroup label="Walking courses">
        <option value={walkingCourse.id}>Collision course</option>
        <option value={movingCourse.id}>Moving station</option>
        <option value={sealedChamber.id}>Sealed chamber</option>
      </optgroup>
      <optgroup label="Ship and surface starts">
        {saved && <option value="resume">Resume parked visit</option>}
        {characterStarts.map((start) => (
          <option key={start.id} value={start.id}>
            {start.name}
          </option>
        ))}
      </optgroup>
    </>
  );
  if (course)
    return (
      <WalkingLaboratory
        deck={course}
        dog={crewIds[selected] ?? crewIds[1]}
        key={course.id}
        onReturn={returnToStage}
        onScenario={chooseScenario}
        scenarios={scenarios}
      />
    );
  return (
    <main
      data-active-realm={CHARACTER_LAB_ID}
      className="grid h-svh grid-rows-[auto_minmax(0,1fr)] bg-space font-mono text-phosphor"
    >
      <TestRealmPanel
        title="Characters & Interiors"
        info="Select a pilot to review animations and fittings. Choose a course for walking drills or a parked ship for boarding tests."
        bindings={[
          ['Drag', 'Orbit the model'],
          ['Scroll', 'Adjust camera distance'],
          ['Esc', editing ? 'Cancel fitting changes' : 'Return to realm selection'],
        ]}
      >
        <fieldset className="space-y-3" disabled={editing}>
          <LabSelector value="stage" onChange={chooseScenario} onReset={resetStage}>
            {scenarios}
          </LabSelector>
          <div className="grid grid-cols-2 gap-2 text-phosphor-dim">
            <label>
              View
              <select
                className={panelInput}
                value={view}
                onChange={(event) => chooseView(event.currentTarget.value as View)}
              >
                {views
                  .filter((v) => !reference || (v !== 'Cockpit' && v !== 'Berth'))
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>
            <label>
              Actor
              <select
                className={panelInput}
                value={selected}
                onChange={(event) => {
                  keepReferencePose();
                  setSelected(Number(event.currentTarget.value));
                }}
              >
                {crew.map((member, index) => (
                  <option key={member.id} value={index}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            {view !== 'Cockpit' && (
              <>
                <label>
                  Animation
                  <select
                    className={panelInput}
                    value={clips[selected]}
                    onChange={(event) => chooseClip(event.currentTarget.value)}
                  >
                    {actor?.animations.map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <InstrumentButton className="self-end" onClick={() => setMotion(!playing)}>
                  {playing ? 'Pause animation' : 'Play animation'}
                </InstrumentButton>
              </>
            )}
          </div>
        </fieldset>
        {editing && (
          <p className="text-instrument">
            Finish or cancel fitting changes before switching scenarios.
          </p>
        )}
      </TestRealmPanel>
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 pt-5 pb-2">
        <div>
          <p className={caption}>Solara Orbital / Survey Hangar 1</p>
          <h1 className="text-xl">Character &amp; Interior Laboratory</h1>
        </div>
        <InstrumentButton onClick={onLeave}>Return to realm selection</InstrumentButton>
      </header>
      <div className="grid min-h-0 grid-rows-[minmax(0,1fr)] grid-cols-[minmax(0,1fr)_clamp(15.5rem,25vw,19rem)]">
        <section className="relative min-h-0" aria-label="Wardrobe and stage">
          <SceneErrorBoundary key={revision} onError={() => setStatus('Renderer unavailable')}>
            <SceneCanvas
              showFps
              shadows="percentage"
              label="Crew and cockpit scale review"
              cameraSettings={{ position: [0, 1, -4], fov: 39, near: 0.025, far: 65 }}
              onContextLost={() => setStatus('Renderer lost')}
            >
              <CharacterStage
                family={family}
                roster={crew}
                view={view}
                look={look}
                selected={selected}
                lighting={lighting}
                playing={playing}
                samplePhase={(phase) => {
                  // Keep the thumb in sync even after an actor or clip change.
                  const value = seek.current ?? phase;
                  seek.current = null;
                  if (timeline.current) timeline.current.value = String(Math.round(value * 1000));
                  return value;
                }}
                proposal={proposal}
                clips={clips}
                onFit={setFit}
                onStatus={setStatus}
              />
            </SceneCanvas>
          </SceneErrorBoundary>
          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap justify-between gap-2 text-xs">
            <span className="bg-space/85 px-3 py-2 uppercase tracking-wider text-instrument">
              {reference && view === 'Lineup'
                ? `${label} lineup · shared timeline · 0.5 m grid`
                : reference && view === 'Profile'
                  ? `Side silhouette · ${actor?.name}`
                  : hints[view]}
            </span>
            <span className="bg-space/85 px-3 py-2" role="status">
              {status}
            </span>
          </div>
          {view === 'Portrait' && actor && actor.id !== 'crew-pilot' && (
            <figure className="pointer-events-none absolute top-16 left-4 w-[clamp(6rem,13%,11rem)] border border-line bg-space">
              <img
                className="aspect-square w-full"
                draggable={false}
                alt={`${actor.name} reference portrait`}
                src={`${import.meta.env.BASE_URL}assets/characters/${family}/${actor.id.replace(/^crew-/, '')}/portrait.webp`}
              />
              <figcaption className="px-2 py-1 text-center text-xs text-instrument">
                {actor.name}
              </figcaption>
            </figure>
          )}
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-end gap-2 text-xs">
            <span id="scene-instructions" className="sr-only">
              Drag to orbit · Scroll to zoom
            </span>
            <InstrumentButton onClick={resetStage}>Reset stage</InstrumentButton>
          </div>
        </section>
        <aside className="space-y-4 overflow-auto border-l border-line bg-console p-4 text-sm">
          {editing ? (
            <Wardrobe
              look={look}
              change={setLook}
              preview={(seated) => setView(seated ? 'Cockpit' : 'Profile')}
              done={(save) => {
                if (save) {
                  setConfirmed(look);
                  setHint(false);
                } else setLook(confirmed ?? standard);
                setEditing(false);
              }}
            />
          ) : (
            <>
              <fieldset className="grid grid-cols-2 gap-1" aria-label="Reference animals">
                {families.map((key) => (
                  <InstrumentButton
                    key={key}
                    aria-pressed={family === key}
                    onClick={() => family !== key && showLineup(key)}
                  >
                    {lineups[key].label}s
                  </InstrumentButton>
                ))}
              </fieldset>
              <label className="block text-xs text-instrument">
                {label} lineup
                <select
                  className="mt-1 block h-9 w-full border border-line bg-space px-1 text-xs"
                  value={page}
                  onChange={({ currentTarget: { value } }) =>
                    showLineup(family, value === 'all' ? value : Number(value))
                  }
                >
                  {pages.map((lineup, index) => (
                    <option key={lineup[0]?.id} value={index}>
                      {lineup.map((member) => member.name).join(' · ')}
                    </option>
                  ))}
                  <option value="all">Whole lineup</option>
                </select>
              </label>
              {family === 'bears' ? (
                <section className="space-y-2">
                  <InstrumentButton
                    primary
                    className="w-full"
                    onClick={() => {
                      setClips(crew.map(() => 'Study'));
                      seek.current = clips[selected] === 'Study' ? 0 : null;
                      setMotion(true);
                    }}
                  >
                    Play motion study
                  </InstrumentButton>
                  <p className="text-xs text-instrument">
                    12 s · Sit, stand, walk, run on all fours and return to rest.
                  </p>
                </section>
              ) : reference ? (
                <p className="text-xs text-instrument">
                  Choose an actor to see its motions. Other animals follow along when they share the
                  clip.
                </p>
              ) : (
                <>
                  <section>
                    <InstrumentButton
                      className="w-full"
                      onClick={() => {
                        setSelected(1);
                        setView('Profile');
                        setProposal(false);
                        setClips(['Idle', 'Idle', 'Listen']);
                        setEditing(true);
                      }}
                    >
                      Customize pilot
                    </InstrumentButton>
                    {hint && (
                      <p className="mt-1 text-xs text-phosphor-dim">
                        Standard fitting ·{' '}
                        <button type="button" className="underline" onClick={() => setHint(false)}>
                          Keep for now
                        </button>
                      </p>
                    )}
                  </section>
                  <section>
                    <h2 className={caption}>Survey Hangar 1 · P-8</h2>
                    <div className="mt-2 grid gap-1">
                      {saved && (
                        <InstrumentButton primary onClick={() => onStart('landed-p8', true)}>
                          Resume parked visit
                        </InstrumentButton>
                      )}
                      <InstrumentButton onClick={() => onStart('landed-p8')}>
                        Landed P-8
                      </InstrumentButton>
                      <p className="text-xs text-phosphor-dim">
                        F to exit or board · E to interact. Meet Pip and Socket by the crate. Walk
                        with S then A to reach the directory and repair console. A Solara landing
                        replaces this tab’s saved visit.
                      </p>
                    </div>
                  </section>
                  <section className="border-t border-line pt-3">
                    <h2 className={caption}>Other solo starts</h2>
                    <p className="my-2 text-xs text-phosphor-dim">
                      Worn P-8 · paid repair. Crowded room · full crew. Compare the same approach in
                      P-8 flight only, Quiet hangar and Workshop duo.
                    </p>
                    <div className="grid gap-1">
                      {characterStarts
                        .filter((start) => start.id !== 'landed-p8')
                        .map((start) => (
                          <InstrumentButton key={start.id} onClick={() => onStart(start.id)}>
                            {start.name}
                          </InstrumentButton>
                        ))}
                    </div>
                  </section>
                  <section>
                    <h2 className={caption}>On foot · {actor?.name}</h2>
                    <div className="mt-2 grid gap-1">
                      <InstrumentButton primary onClick={() => setCourse(walkingCourse)}>
                        Collision course
                      </InstrumentButton>
                      <InstrumentButton onClick={() => setCourse(movingCourse)}>
                        Moving station
                      </InstrumentButton>
                      <InstrumentButton onClick={() => setCourse(sealedChamber)}>
                        Sealed chamber
                      </InstrumentButton>
                    </div>
                  </section>
                </>
              )}
              <section>
                <h2 className={caption}>01 / Inspection</h2>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {views
                    .filter((v) => !reference || (v !== 'Cockpit' && v !== 'Berth'))
                    .map((v) => (
                      <InstrumentButton
                        key={v}
                        aria-pressed={view === v}
                        onClick={() => chooseView(v)}
                      >
                        {v}
                      </InstrumentButton>
                    ))}
                </div>
              </section>
              <section>
                <h2 className={caption}>02 / Actor</h2>
                <div className="my-2 grid max-h-56 gap-1 overflow-y-auto p-1">
                  {crew.map((actor, i) => (
                    <InstrumentButton
                      key={actor.id}
                      className="justify-between"
                      aria-pressed={selected === i}
                      onClick={() => {
                        keepReferencePose();
                        setSelected(i);
                      }}
                    >
                      <span>{actor.name}</span>
                      <span>{metres(actor.dimensions[1])}</span>
                    </InstrumentButton>
                  ))}
                </div>
                <p className="text-xs text-instrument">{actor?.role}</p>
                {view !== 'Cockpit' && (
                  <div className="mt-3 flex items-end gap-2">
                    <label className="grow text-xs">
                      Animation
                      <select
                        className="mt-1 block h-9 w-full border border-line bg-space px-2 text-sm"
                        value={clips[selected]}
                        onChange={(event) => chooseClip(event.target.value)}
                      >
                        {actor?.animations.map(({ name }) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                    <InstrumentButton onClick={() => setMotion(!playing)}>
                      {playing ? 'Pause' : 'Play'}
                    </InstrumentButton>
                  </div>
                )}
                {view !== 'Cockpit' && (
                  <label className="mt-3 block text-xs text-instrument">
                    Inspect pose · drag to pause
                    <input
                      type="range"
                      ref={timeline}
                      aria-label="Animation position"
                      min={0}
                      max={1000}
                      defaultValue={0}
                      className="mt-1 block w-full cursor-pointer accent-phosphor focus-visible:outline-2 focus-visible:outline-amber"
                      onChange={(event) => {
                        seek.current = event.currentTarget.valueAsNumber / 1000;
                        setMotion(false);
                      }}
                    />
                  </label>
                )}
              </section>
              {fit && (
                <section className="space-y-1 border-y border-line py-3 text-xs">
                  <h2 className={caption}>P-8 / Fit review</h2>
                  {view === 'Cockpit' ? (
                    <>
                      <p>Seat Y {metres(fit.seat.y)} · Harness pose</p>
                      <p>Stock canopy peak {metres(fit.height)}</p>
                      <p>Seated crown {metres(fit.crown)}</p>
                      <p className="text-instrument">Headroom {metres(fit.clearance)}</p>
                      <p>Pad height {metres(fit.paws[0]?.y ?? 0)}</p>
                    </>
                  ) : (
                    <>
                      <p>Deck Y {metres(fit.deck)}</p>
                      <p>Ship origin {metres(fit.originHeight)} above deck</p>
                      <p>Gear Y {fit.feet.map((y) => y.toFixed(3)).join(' / ')} m</p>
                      <p className="text-instrument">Gear gap {metres(fit.gap)}</p>
                      <p>Bench 0.38 m · Switch 0.33 m · Rail 1.04 m</p>
                    </>
                  )}
                  <InstrumentButton aria-pressed={proposal} onClick={() => setProposal((v) => !v)}>
                    {view === 'Cockpit' ? 'Paw controls' : 'Service platform'} · mockup
                  </InstrumentButton>
                </section>
              )}
              <section>
                <h2 className={caption}>03 / Lighting</h2>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(Object.keys(lights) as (keyof typeof lights)[]).map((l) => (
                    <InstrumentButton
                      className="grow px-2"
                      key={l}
                      aria-pressed={lighting === l}
                      onClick={() => setLighting(l)}
                    >
                      {l}
                    </InstrumentButton>
                  ))}
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
