import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { type SuitId, suitIds, suits } from '@/engine/characters/surfacePilot';
import { characterStarts } from '@/engine/realms/characterLab';
import type { CourseId } from '@/engine/realms/courseIds';
import { CHARACTER_LAB_ID, CHARACTER_LAB_NAME } from '@/engine/realms/realmDirectory';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import {
  option,
  useAssetLink,
  useAssetParams,
  useLibraryEscape,
} from '@/features/assets/assetLinks';
import { categoryButton } from '@/features/assets/assetStyles';
import { InspectionKey, resetCamera } from '@/features/assets/inspectionCamera';
import { TestInGame, UsageButton, useUsage } from '@/features/assets/UsagePanel';
import {
  actorKey,
  clipKey,
  familyId,
  fittingKey,
  rigKey,
  type StageTarget,
  suitKey,
} from '@/features/assets/usage';
import { PortraitSelect } from '@/features/fleet/Portrait';
import { rememberRealm } from '@/features/realms/realmStorage';
import { LabSelector, panelInput, TestRealmPanel } from '@/features/realms/TestRealmPanel';
import { CatalogueToggle } from '@/features/structures/LabCatalogue';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { ActorName } from './ActorName';
import { CharacterStage, lights, type View, views } from './CharacterStage';
import { CrewCatalogue, type CrewTab, crewTabs } from './CrewCatalogue';
import {
  crew as baseCrew,
  crewIds,
  type Family,
  families,
  groupClips,
  lineups,
} from './characterLineups';
import { combatAction, stageOptions } from './combatPlayback';
import type { inspectFit } from './fitReview';
import { readVisit } from './hangarVisit';
import { MotionReview, reviewSelection } from './MotionReview';
import { originalMotion } from './motionStudy';
import { type Appearance, readAppearance, standard } from './pilotAppearance';
import { WalkingLaboratory } from './WalkingLaboratory';
import { Wardrobe } from './Wardrobe';

const caption = 'text-[11px] uppercase tracking-[.19em] text-phosphor-dim';
const hints = {
  Lineup: 'Canine scale · 0.5 m grid',
  Profile: 'Side silhouette · selected dog',
  Portrait: 'Expression study · selected actor',
  Twins: 'Same rig · selected clip on left, locomotion on right',
  Cockpit: 'P-8 cutaway · canopy in cyan, paw pads in amber',
  Berth: 'Manta Pad 01 · measured gear gap in amber',
};
const metres = (value: number) => `${value.toFixed(3)} m`;
type LineupPage = number | 'all';

const courses = [walkingCourse, movingCourse, sealedChamber];

function linkedStage(params: URLSearchParams, courseId: CourseId | undefined) {
  const id = params.get('actor');
  const family =
    families.find((f) =>
      lineups[f].pages.some((group) => group.some((member) => member.id === id)),
    ) ?? 'dogs';
  const pages = lineups[family].pages;
  const page =
    params.get('lineup') === 'all'
      ? 'all'
      : Math.max(
          0,
          pages.findIndex((group) => group.some((member) => member.id === id)),
        );
  const crew = page === 'all' ? pages.flat() : (pages[page] ?? baseCrew);
  const i = crew.findIndex((member) => member.id === id);
  const selected = i < 0 ? Math.min(1, crew.length - 1) : i;
  const actor = crew[selected];
  const view = option(views, params.get('mode'));
  const clip = actor ? stageOptions(actor).find((name) => name === params.get('clip')) : undefined;
  const combat = actor && combatAction(actor.id, clip);
  return {
    lineup: { family, page, crew },
    selected,
    view:
      combat && (!view || view === 'Cockpit' || view === 'Berth')
        ? 'Profile'
        : crew !== baseCrew && (view === 'Berth' || view === 'Cockpit')
          ? 'Lineup'
          : view,
    clips:
      clip && crew !== baseCrew && !combat
        ? groupClips(crew, clip)
        : crew.map((member, index) =>
            index === selected && clip ? clip : member.id === 'crew-socket' ? 'Listen' : 'Idle',
          ),
    course: baseCrew.some((member) => member.id === actor?.id)
      ? courses.find((d) => d.id === courseId)
      : undefined,
  } as const;
}

export function CharacterLaboratory({
  initialCourse,
  onLeave,
  onStart,
  returnTo,
  target,
  draft,
  setDraft,
}: {
  initialCourse: CourseId | undefined;
  draft: Appearance | undefined;
  setDraft: (value: Appearance | undefined) => void;
  target: StageTarget | undefined;
  onLeave: () => void;
  returnTo: 'stage' | 'library' | undefined;
  onStart: (id: string, resumeVisit?: boolean) => void;
}) {
  const params = useAssetParams('characters');
  const {
    catalogue: { records },
  } = useUsage();
  const [initial] = useState(() => linkedStage(params, initialCourse));
  const [review, setReview] = useState(() =>
    params.get('mode') === 'compare'
      ? reviewSelection(params.get('actor'), params.get('clip'))
      : undefined,
  );
  const [confirmed, setConfirmed] = useState(readAppearance);
  const [tab, setTab] = useState<CrewTab>(
    () => option(crewTabs, params.get('category')) ?? 'Characters',
  );
  // A parked draft belongs to the pilot. Back can restore another actor or a comparison.
  const editing = !!draft && (tab === 'Wardrobe' || tab === 'Equipment');
  const look = (editing ? draft : undefined) ?? confirmed ?? standard;
  // Open a fitting draft only for the flight pilot. The Save pilot action owns persistence.
  const openWardrobe = useRef(!draft && !target);
  useLayoutEffect(() => {
    if (
      openWardrobe.current &&
      params.get('category') === 'Wardrobe' &&
      params.get('actor') === 'crew-pilot'
    )
      setDraft(readAppearance() ?? standard);
    openWardrobe.current = false;
  }, [params, setDraft]);
  const [catalogue, toggle] = useState(true);
  const [suit, setSuit] = useState<SuitId>(() => option(suitIds, params.get('suit')) ?? 'flight');
  const [hint, setHint] = useState(!confirmed);
  const [saved] = useState(readVisit);
  const reduced = useReducedMotion();
  const [course, setCourse] = useState<typeof walkingCourse | undefined>(initial.course);
  useEffect(() => {
    if (course) rememberRealm(CHARACTER_LAB_ID);
  }, [course]);
  const [{ family, page, crew }, setLineup] = useState<{
    family: Family;
    page: LineupPage;
    crew: typeof baseCrew;
  }>(initial.lineup);
  const { label, pages } = lineups[family];
  const reference = crew !== baseCrew;
  const [view, setView] = useState<View>(
    initial.view ?? (editing || review ? 'Profile' : 'Lineup'),
  );
  const [selected, setSelected] = useState(initial.selected);
  const actor = crew[selected];
  const dog = crewIds.find((id) => id === actor?.id);
  const [clips, setClips] = useState(initial.clips);
  const combat = actor && combatAction(actor.id, clips[selected]);
  const timeline = useRef<HTMLInputElement>(null);
  const seek = useRef<number | null>(null);
  const [motion, setMotion] = useState<boolean>();
  const playing = motion ?? !reduced;
  const [lighting, setLighting] = useState<keyof typeof lights>(
    () => option(Object.keys(lights) as (keyof typeof lights)[], params.get('light')) ?? 'Hangar',
  );
  const [proposal, setProposal] = useState(false);
  const [revision, setRevision] = useState(0);
  const [fit, setFit] = useState<ReturnType<typeof inspectFit>>();
  const [status, setStatus] = useState('Loading…');
  const endFitting = () => {
    setDraft(undefined);
    setTab('Characters');
  };
  useLibraryEscape(
    course
      ? null
      : () => {
          if (review) closeReview();
          else if (editing) endFitting();
          else onLeave();
        },
  );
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
    if (reference && !playing && timeline.current)
      seek.current = timeline.current.valueAsNumber / 1000;
  };
  const framing = view === 'Lineup' ? page : view === 'Profile' && combat ? 'combat' : '';
  const cameraKey = `actor/${actor?.id}/${view}/${framing}`;
  useAssetLink(
    'characters',
    review
      ? { actor: review.actor, mode: 'compare', clip: review.motion }
      : {
          actor: actor?.id,
          mode: view,
          clip: clips[selected],
          course: course?.id,
          category: tab === 'Characters' ? undefined : tab,
          lineup: page === 'all' ? 'all' : undefined,
          suit: suit === 'flight' ? undefined : suit,
          light: lighting === 'Hangar' ? undefined : lighting,
        },
  );
  const resetStage = () => {
    resetCamera(cameraKey);
    seek.current = null;
    setFit(undefined);
    setStatus('Reloading…');
    setRevision((v) => v + 1);
  };
  const returnToStage = () => {
    if (returnTo === 'stage') return onLeave();
    setStatus('Loading…');
    setFit(undefined);
    setCourse(undefined);
  };
  const chooseView = (next: View) => {
    if (view !== next) setProposal(false);
    keepReferencePose();
    setView(next);
  };
  const chooseClip = (name: string) => {
    const action = actor && combatAction(actor.id, name);
    if (action) {
      if (view === 'Lineup' || view === 'Berth' || view === 'Cockpit') setView('Profile');
      seek.current = null;
    }
    setClips(
      reference && !action
        ? groupClips(crew, name)
        : clips.map((clip, i) => (i === selected ? name : clip)),
    );
  };
  const chooseScenario = (id: string) => {
    if (id === 'stage') return returnToStage();
    const deck = courses.find((item) => item.id === id);
    if (deck) {
      if (!dog) return;
      if (course) setCourse(deck);
      else onStart(id);
    } else if (id === 'resume' && saved) onStart('landed-p8', true);
    else if (characterStarts.some((start) => start.id === id)) onStart(id);
  };
  const inspect = (next: StageTarget) => {
    setReview(next.course === 'motion-review' ? reviewSelection(next.actor, next.clip) : undefined);
    const groups = lineups[next.family].pages;
    const i = groups.findIndex((group) => group.some((m) => m.id === next.actor));
    const roster = groups[i];
    if (!roster) return;
    showLineup(next.family, i);
    if (next.course) setCourse(courses.find((d) => d.id === next.course));
    setSelected(roster.findIndex((m) => m.id === next.actor));
    setView(next.view ?? 'Profile');
    setProposal(false);
    if (next.suit && editing) {
      setSuit(next.suit);
      return;
    }
    setSuit(next.suit ?? (next.fitting ? suit : 'flight'));

    const fitting = next.fitting;

    if (fitting) setDraft({ ...(draft ?? look), [fitting.field]: fitting.value });
    if (fitting) setTab('Wardrobe');
    else if (next.suit) setTab('Equipment');
    else if (next.rig) setTab('Rigs');
    else setTab(next.clip ? 'Animations' : 'Characters');
    setClips(roster.map((m) => (m.id === next.actor && next.clip ? next.clip : 'Idle')));
    seek.current = 0;
  };
  function closeReview() {
    if (!review) return;
    if (actor?.id !== review.actor) {
      const stage = records.get(actorKey(review.actor))?.stage;
      if (stage) inspect({ ...stage, clip: review.motion });
    } else {
      // Opening the fallback study for a combat preview must not replace the preview.
      if (review.motion !== reviewSelection(actor.id, clips[selected]).motion)
        chooseClip(review.motion);
      setReview(undefined);
    }
  }
  const follow = useEffectEvent(inspect);
  useLayoutEffect(() => {
    if (target) follow(target);
  }, [target]);
  const scenarios = (
    <>
      <option value="stage">Character stage</option>
      <optgroup disabled={!dog} label="Walking courses">
        <option value={walkingCourse.id}>Collision course</option>
        <option value={movingCourse.id}>Moving station</option>
        <option value={sealedChamber.id}>Sealed chamber</option>
      </optgroup>
      <optgroup label="Ship and surface starts · Flight pilot · fixed P-8">
        {saved && <option value="resume">Resume parked visit</option>}
        {characterStarts.map((start) => (
          <option key={start.id} value={start.id}>
            {start.name}
          </option>
        ))}
      </optgroup>
    </>
  );
  if (review) return <MotionReview selection={review} select={setReview} close={closeReview} />;
  if (course && dog)
    return (
      <WalkingLaboratory
        deck={course}
        dog={dog}
        key={course.id}
        onReturn={returnToStage}
        onLibrary={returnTo === 'library' ? onLeave : undefined}
        onScenario={chooseScenario}
        scenarios={scenarios}
      />
    );
  return (
    <main
      data-active-realm={CHARACTER_LAB_ID}
      className="grid h-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)] bg-space px-[1.65vw] font-mono text-phosphor"
    >
      <nav
        aria-label="Character categories"
        className="flex justify-center gap-[.6vw] border-b border-[#598880] py-1"
      >
        {crewTabs.map((name) => (
          <button
            type="button"
            key={name}
            disabled={editing && name !== 'Wardrobe' && name !== 'Equipment'}
            aria-pressed={tab === name}
            className={categoryButton}
            onClick={() => {
              toggle(true);
              if (name === 'Wardrobe' || name === 'Equipment') {
                if (!editing)
                  inspect({
                    type: 'stage',
                    family: 'dogs',
                    actor: 'crew-pilot',
                    suit: name === 'Wardrobe' ? 'flight' : suit,
                  });
              }
              setTab(name);
              if (name === 'Animations' && view === 'Cockpit') setView('Profile');
            }}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className={categoryButton}
          disabled={editing}
          onClick={() => setReview(reviewSelection(actor?.id, clips[selected]))}
        >
          Compare motion
        </button>
      </nav>
      <div className="relative flex min-h-0 gap-2">
        <TestRealmPanel
          title={CHARACTER_LAB_NAME}
          info="Select a pilot to review animations and fittings. Choose a course for walking drills or a parked ship for boarding tests."
          bindings={[
            ['Drag', 'Orbit the model'],
            ['Scroll', 'Adjust camera distance'],
            ['Esc', editing ? 'Cancel fitting changes' : 'Return to catalogue'],
          ]}
        >
          <fieldset className="space-y-3" disabled={editing}>
            <p className="text-xs text-instrument">
              Solo · Disposable ·{' '}
              {dog ? `Courses use ${actor?.name}` : 'Choose Pip, the pilot or Socket for courses'}.
              Ship starts use the flight pilot and fixed P-8 Peregrine.
            </p>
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
              <label htmlFor="lab-actor">
                Actor
                <PortraitSelect
                  id="lab-actor"
                  className={panelInput}
                  value={selected}
                  onChange={(event) => {
                    keepReferencePose();
                    setSelected(Number(event.currentTarget.value));
                  }}
                >
                  {crew.map((member, index) => (
                    <option key={member.id} value={index}>
                      <ActorName actor={member} />
                    </option>
                  ))}
                </PortraitSelect>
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
                      {actor &&
                        stageOptions(actor).map((name) => <option key={name}>{name}</option>)}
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
        {catalogue && actor && (
          <aside
            aria-label="Character catalogue"
            className="flex min-h-0 w-[clamp(210px,21vw,340px)] shrink-0 flex-col border-r border-line pr-2.5"
          >
            {tab === 'Walking Scenarios' && (
              <p className="my-2 text-xs text-instrument">
                Solo · Disposable
                <br />
                {dog ? `On foot · ${actor.name}` : 'Select Pip, Socket or the pilot for courses.'}
                <br />
                Ship starts · Flight pilot · fixed P-8
              </p>
            )}
            <CrewCatalogue
              key={tab}
              tab={tab}
              actor={actor}
              clip={clips[selected] ?? 'Idle'}
              selectClip={chooseClip}
              start={chooseScenario}
              inspect={inspect}
              look={look}
              suit={suit}
            />
          </aside>
        )}
        <section className="relative min-w-0 flex-1" aria-label="Wardrobe and stage">
          <SceneErrorBoundary key={revision} onError={() => setStatus('Renderer unavailable')}>
            <SceneCanvas
              showFps
              shadows="percentage"
              label="Crew and cockpit scale review"
              cameraSettings={{ position: [0, 1, -4], fov: 39, near: 0.025, far: 65 }}
              onContextLost={() => setStatus('Renderer lost')}
            >
              <InspectionKey.Provider value={cameraKey}>
                <CharacterStage
                  family={family}
                  suit={suit}
                  roster={crew}
                  view={view}
                  look={look}
                  selected={selected}
                  lighting={lighting}
                  playing={playing}
                  seek={seek}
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
              </InspectionKey.Provider>
            </SceneCanvas>
          </SceneErrorBoundary>
          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap justify-between gap-2 text-xs">
            <span className="bg-space/85 px-3 py-2 uppercase tracking-wider text-instrument">
              {combat && view !== 'Cockpit'
                ? `Combat · ${combat}`
                : reference && view === 'Lineup'
                  ? `${label} lineup · individual pace · 0.5 m grid`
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
            <div className="mr-auto flex items-center gap-2 bg-space/85 p-1">
              <CatalogueToggle open={catalogue} toggle={() => toggle(!catalogue)}>
                {actor?.name ?? 'Actor'}
              </CatalogueToggle>
              {actor && <UsageButton item={actorKey(actor.id)} compact />}
            </div>
            <InstrumentButton onClick={resetStage}>Reset stage</InstrumentButton>
          </div>
        </section>
        <aside className="w-[clamp(16rem,24vw,21rem)] shrink-0 space-y-4 overflow-auto border-l border-line bg-console p-3 text-sm [scrollbar-width:thin]">
          {!editing && actor && <TestInGame item={records.get(actorKey(actor.id))} />}
          {tab === 'Equipment' && (
            <div className="flex items-center justify-between gap-2 text-xs text-instrument">
              {suits[suit].name} · preview <UsageButton item={suitKey(suit)} compact />
            </div>
          )}
          {editing ? (
            <Wardrobe
              counter={(field, value) => <UsageButton item={fittingKey(field, value)} compact />}
              look={look}
              change={setDraft}
              preview={(seated) => setView(seated ? 'Cockpit' : 'Profile')}
              done={(save) => {
                if (save) {
                  setConfirmed(look);
                  setHint(false);
                }
                endFitting();
              }}
            />
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs">
                {label}s <UsageButton item={familyId(family)} compact />{' '}
                {actor && (
                  <>
                    Rig <UsageButton item={rigKey(actor.id)} compact />
                  </>
                )}
              </div>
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
                        setSuit('flight');
                        setTab('Wardrobe');
                        setDraft(draft ?? look);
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
                    <h2 className={caption}>Manta Pad 01 · Fixed P-8 · Disposable</h2>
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
                        F to exit or board · E to interact. Follow the minimap to meet Pip and
                        Socket in the Gate 01 lounge. A Solara landing replaces this tab’s saved
                        visit.
                      </p>
                    </div>
                  </section>
                  <section className="border-t border-line pt-3">
                    <h2 className={caption}>Other solo starts</h2>
                    <p className="my-2 text-xs text-phosphor-dim">
                      Worn P-8 · paid repair. Lounge visit · Pip and Socket. Compare the same
                      approach in P-8 flight only, Quiet hangar and Lounge duo.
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
                    <h2 className={caption}>On foot · {actor && <ActorName actor={actor} />}</h2>
                    <div className="mt-2 grid gap-1">
                      <InstrumentButton primary onClick={() => chooseScenario(walkingCourse.id)}>
                        Collision course
                      </InstrumentButton>
                      <InstrumentButton onClick={() => chooseScenario(movingCourse.id)}>
                        Moving station
                      </InstrumentButton>
                      <InstrumentButton onClick={() => chooseScenario(sealedChamber.id)}>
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
                    <div key={actor.id} className="flex items-center gap-1">
                      <InstrumentButton
                        className="min-w-0 flex-1 justify-between"
                        aria-pressed={selected === i}
                        onClick={() => {
                          keepReferencePose();
                          setSelected(i);
                        }}
                      >
                        <ActorName actor={actor} />
                        <span>{metres(actor.dimensions[1])}</span>
                      </InstrumentButton>
                      <UsageButton item={actorKey(actor.id)} compact />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-instrument">{actor?.role}</p>
                {view !== 'Cockpit' && (
                  <div className="mt-3 flex items-end gap-2">
                    <label className="min-w-0 grow text-xs">
                      Animation
                      <select
                        className="mt-1 block h-9 w-full border border-line bg-space px-2 text-sm"
                        value={clips[selected]}
                        onChange={(event) => chooseClip(event.target.value)}
                      >
                        {actor &&
                          stageOptions(actor).map((name) => <option key={name}>{name}</option>)}
                      </select>
                    </label>
                    {actor && !combat && (
                      <UsageButton
                        item={clipKey(actor.id, originalMotion(clips[selected] ?? 'Idle'))}
                        compact
                      />
                    )}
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
