import {
  Fragment,
  type KeyboardEvent,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { DeckBrand } from '@/components/ui/DeckBrand';
import { FullscreenButton } from '@/components/ui/Fullscreen';
import { Icon } from '@/components/ui/Icon';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { activeShip } from '@/engine/fleet/shipFit';
import { CONTINUOUS_DRIVE } from '@/engine/simulation/config';
import { computerVoices } from '@/features/characters/computerVoice';
import { MapCharts } from '@/features/exploration/components/ExplorationOverlay';
import type { FlightSession } from '@/features/flight/FlightSession';
import { MultiplayerPanel } from '@/features/multiplayer/MultiplayerPanel';
import { rememberComputerVoice, rememberPauseWhenUnfocused } from '@/features/realms/realmStorage';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { FlightOverview } from './FlightOverview';
import { GroundSettings, MouseSettings } from './MouseSettings';
import { PlanetaryGraphicsSettings } from './PlanetaryGraphicsSettings';

const OperationsPanel = lazy(async () => ({
  default: (await import('@/features/fleet/OperationsPanel')).OperationsPanel,
}));
const ShipyardPanel = lazy(async () => ({
  default: (await import('@/features/fleet/ShipyardPanel')).ShipyardPanel,
}));

const controls = {
  Propulsion: [
    ['W / S', 'Accelerate / brake. Release to hold speed. Hold S from rest to reverse.'],
    [
      'Shift + W/S',
      `${CONTINUOUS_DRIVE.shiftMultiplier}× acceleration or braking. Top speed stays the same.`,
    ],
    ['WW', 'Accelerate to top speed hands-free. Press S to cancel.'],
    ['SS', 'Brake to a stop. On autopilot, hold position until Tab or W.'],
    [
      'Shift',
      `During auto acceleration or braking, tap to switch between 1× and ${CONTINUOUS_DRIVE.shiftMultiplier}×.`,
    ],
  ],
  Steering: [
    ['↑ / ↓', 'Nose down / up'],
    ['← / →', 'Roll left / right'],
    ['Q / E', 'Yaw left / right'],
    ['A / D', 'Strafe left / right'],
    ['R / V', 'Raise / lower the ship'],
  ],
  Navigation: [
    ['TAB', 'Confirm the HUD action, including autopilot or takeoff.'],
    ['Shift + Tab', 'Request manual clearance or switch approach control'],
    ['M', 'Open or close the navigation map'],
    ['L', 'During a jump, cycle compact, cinematic and expanded lane displays'],
    ['X', 'Clear navigation and combat targets'],
  ],
  Combat: [
    ['SPACE', 'Fire the selected weapon. Hold to charge the railgun.'],
    ['1 / 2 / 3 / 4', 'Gun / missiles / railgun / flak'],
    ['N', 'Cycle hostile targets'],
  ],
  'Camera & display': [
    ['C', 'Cycle Chase, Cockpit, Rear and Cinematic. Press C again to exit Cinematic.'],
    ['5 / 6 / 7 / 8 / 9', 'Drive / Route / Weapons / Ops / Planet. Close crew radio first.'],
    ['PgUp / PgDn', 'Cycle readings on the fitted cockpit screen.'],
    ['0', 'Return to flight or press the selected page key again.'],
    ['T', 'Cycle synthetic vision modes'],
    ['Z', 'Pin instrument flight near a planet or moon. Press again for automatic selection.'],
    ['Click', 'Capture mouse look in Chase or on foot. Alt releases the cursor.'],
    ['ALT+ENTER', 'Enter or exit fullscreen'],
    ['ESC', 'Open / close flight menu'],
  ],
  'Pilot & crew': [
    ['F', 'Exit a parked ship or board from nearby'],
    ['E', 'On foot, talk, inspect or operate a door or terminal'],
    [
      'Y',
      'Crew radio in flight or on foot. Use 5–8 to call, reply, replay or end. Press 0 to show the full line.',
    ],
    ['WASD', 'Walk. Hold Shift to run.'],
    ['Space', 'Jump'],
    ['Arrows', 'Look around'],
    ['H', 'Cycle suits'],
  ],
} as const;

const menuTabs = [
  ['flight', 'Flight'],
  ['operations', 'Operations'],
  ['shipyard', 'Shipyard'],
  ['controls', 'Controls'],
  ['audio', 'Audio'],
  ['graphics', 'Graphics'],
  ['multiplayer', 'Multiplayer'],
  ['lab', 'Laboratory'],
] as const;

interface FlightMenuProps {
  session: FlightSession;
  onLeave: () => void;
  laboratory?: ReactNode;
}

type MenuTab = (typeof menuTabs)[number][0];

export function FlightMenu(props: FlightMenuProps) {
  // Retain the selected tab across pauses, but keep the closed menu out of
  // fleet checkpoint, audio settings and journey updates.
  const [chosenTab, setActiveTab] = useState<MenuTab>('flight');
  const dead = useCombatStore((state) => state.readout.dead);
  const pauseMenuOpen = useFlightStore((state) => state.pauseMenuOpen);
  if (!pauseMenuOpen || dead) return null;
  return <OpenFlightMenu {...props} chosenTab={chosenTab} setActiveTab={setActiveTab} />;
}

function OpenFlightMenu({
  session,
  onLeave,
  laboratory,
  chosenTab,
  setActiveTab,
}: FlightMenuProps & { chosenTab: MenuTab; setActiveTab: (tab: MenuTab) => void }) {
  const fleet = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
    session.fleet.getSnapshot,
  );
  const playerName = fleet.profile
    ? activeShip(fleet.profile).name
    : (session.currentModel?.name ?? 'Kestrel');
  const tabs = menuTabs.filter(([id]) =>
    id === 'multiplayer'
      ? session.realm.metadata.multiplayer &&
        (!session.visit?.access.away || !!session.visit?.shared)
      : id === 'shipyard' || id === 'operations'
        ? Boolean(fleet.profile) &&
          (!session.visit?.access.away || (id === 'operations' && !fleet.online))
        : id !== 'lab' || !!laboratory,
  );
  const overlay = useExplorationStore((state) => state.overlay);
  const activeTab = tabs.some(([id]) => id === chosenTab) ? chosenTab : 'flight';
  const tabList = useRef<HTMLDivElement>(null);
  const sound = useCombatStore((state) => state.sound);
  const pauseWhenUnfocused = useFlightStore((state) => state.pauseWhenUnfocused);
  const ready = useFlightStore((state) => state.rendererReady);
  const notice = useFlightStore((state) => state.notice);
  const speechEnabled = useFlightStore((state) => state.speechEnabled);
  const speechVolume = useFlightStore((state) => state.speechVolume);
  const computerVoice = useFlightStore((state) => state.computerVoice);
  const engineSound = useFlightStore((state) => state.engineSound);
  const collisionSound = useFlightStore((state) => state.collisionSound);
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const systemId = useExplorationStore((state) => state.systemId);
  const multiplayer = useMultiplayerStore((state) => state.status !== 'offline');
  const system = session.exploration.systems.find((candidate) => candidate.id === systemId);
  const jumping = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  useEffect(() => {
    if (!speechEnabled || !speechVolume) session.comms.stopPreview();
    if (activeTab === 'audio' && !overlay) return session.comms.stopPreview;
  }, [activeTab, overlay, session, speechEnabled, speechVolume]);
  useEffect(() => {
    if (!overlay)
      tabList.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, [overlay]);

  const soloOnFoot = session.visit?.access.away && !session.visit.shared && !multiplayer;

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowLeft':
        nextIndex = (index + tabs.length - 1) % tabs.length;
        break;
      case 'ArrowDown':
      case 'ArrowRight':
        nextIndex = (index + 1) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    event.preventDefault();
    if (overlay) session.exploration.closeMap();
    setActiveTab(nextTab[0]);
    if (!overlay)
      tabList.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  const panels = {
    flight: activeTab === 'flight' && (
      <FlightOverview
        session={session}
        playerName={playerName}
        systemName={system?.name ?? systemId}
      />
    ),
    controls: (
      <>
        <MouseSettings />
        <GroundSettings />
        <div className="grid max-w-6xl gap-7 xl:grid-cols-2">
          {Object.entries(controls).map(([group, bindings]) => (
            <section key={group}>
              <h4 className="font-mono text-xs uppercase tracking-[.16em] text-phosphor">
                {group}
              </h4>
              <dl>
                {bindings.map(([key, action]) => (
                  <div
                    key={key}
                    className="flex items-start gap-3 border-b border-line/55 py-3 text-sm"
                  >
                    <dt className="w-26 shrink-0 whitespace-nowrap font-mono text-phosphor">
                      <kbd className="rounded-sm border border-line bg-console px-1.5 py-0.5 text-[13px]">
                        {key}
                      </kbd>
                    </dt>
                    <dd className="normal-case text-phosphor-dim">{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="mt-4 max-w-6xl border-l-2 border-instrument/70 pl-3 text-sm leading-5 normal-case text-phosphor-dim">
          Tab engages autopilot on a locked destination. W and S adjust its cruise limit. Steer or
          press Tab to take over. Stop estimates assume straight flight in vacuum. Refuel at a port.
          In solo Main, F exits a landed ship on safe ground or at a supported berth.
        </p>
      </>
    ),
    audio: (
      <div className="max-w-3xl">
        <InstrumentButton
          variant="toggle"
          aria-pressed={sound}
          onClick={() => {
            useCombatStore.setState({ sound: !sound });
            if (sound) session.combat.audio.stop();
            else session.combat.audio.unlock();
          }}
        >
          Combat audio {sound ? 'on' : 'off'}
        </InstrumentButton>
        <InstrumentButton
          variant="toggle"
          aria-pressed={engineSound}
          onClick={session.toggleEngineSound}
        >
          Engine audio {engineSound ? 'on' : 'off'}
        </InstrumentButton>
        <InstrumentButton
          variant="toggle"
          aria-pressed={collisionSound}
          onClick={session.toggleCollisionSound}
        >
          Collision &amp; fuel audio {collisionSound ? 'on' : 'off'}
        </InstrumentButton>
        <div className="mb-4 grid w-full gap-5">
          <InstrumentButton
            variant="toggle"
            aria-pressed={speechEnabled}
            onClick={() => useFlightStore.setState({ speechEnabled: !speechEnabled })}
          >
            NPC voices {speechEnabled ? 'on' : 'off'}
          </InstrumentButton>
          <fieldset>
            <legend className="mb-2 text-sm text-copy">Flight computer voice</legend>
            <div className="grid grid-cols-2 gap-2">
              {computerVoices.map((voice) => (
                <InstrumentButton
                  key={voice}
                  aria-pressed={voice === computerVoice}
                  onClick={() => {
                    useFlightStore.setState({ computerVoice: voice });
                    rememberComputerVoice(session.realm.metadata.id, voice);
                    void session.comms.preview(
                      voice,
                      useFlightStore.getState().cameraMode === 'cockpit',
                      speechEnabled ? speechVolume : 0,
                    );
                  }}
                >
                  {voice}
                </InstrumentButton>
              ))}
            </div>
            <p className="mt-2 text-sm text-phosphor-dim">
              {speechEnabled && speechVolume
                ? 'Select a voice to hear it in the current camera view.'
                : 'Voices are muted. Your selection is saved.'}
            </p>
          </fieldset>
          <label className="flex flex-1 items-center gap-3 text-sm text-copy">
            Voice volume
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              disabled={!speechEnabled}
              className="min-w-24 flex-1 accent-phosphor focus-visible:outline-2 focus-visible:outline-focus"
              value={Math.round(100 * speechVolume)}
              onChange={(event) =>
                useFlightStore.setState({ speechVolume: event.currentTarget.valueAsNumber / 100 })
              }
            />
            <span className="w-10 text-right text-instrument">
              {Math.round(100 * speechVolume)}%
            </span>
          </label>
        </div>
        <p className="text-sm text-phosphor-dim">
          Voice settings include the flight computer, suit and station PA. Subtitles stay on when
          voices are muted.
        </p>
      </div>
    ),
    graphics: <PlanetaryGraphicsSettings />,
    multiplayer: <MultiplayerPanel session={session} />,
    operations:
      activeTab === 'operations' ? (
        <Suspense fallback="Opening operations…">
          <OperationsPanel session={session} />
        </Suspense>
      ) : null,
    shipyard:
      activeTab === 'shipyard' ? (
        <Suspense
          fallback={
            <p role="status" className="text-sm normal-case">
              Opening shipyard…
            </p>
          }
        >
          <ShipyardPanel session={session} />
        </Suspense>
      ) : null,
    lab: laboratory,
  };

  const cameraMode = useFlightStore((state) => state.cameraMode);
  const overview = !overlay && activeTab === 'flight';
  const settings = (id: MenuTab) => id !== 'flight' && id !== 'operations' && id !== 'shipyard';
  return (
    <section
      data-overview={overview && !session.visit?.access.away && !jumping ? cameraMode : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby={overlay ? 'map-title' : 'flight-menu-title'}
      className={`pointer-events-auto fixed inset-0 z-35 grid grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden font-sans normal-case text-copy [--gutter:clamp(18px,3vw,64px)] [text-shadow:none] ${overview ? 'flight-menu-scene' : overlay ? 'bg-space' : 'bg-space/96'}`}
    >
      <header className="mx-[var(--gutter)] flex min-h-[clamp(3.5rem,9vh,5rem)] items-center gap-6 border-b border-phosphor-dim/25 font-mono uppercase">
        <DeckBrand />
        <p className="ml-auto min-w-0 truncate text-xs tracking-[.14em] text-phosphor-dim">
          {session.realm.metadata.name} &nbsp; / &nbsp; {system?.name}
        </p>
        <h2
          id="flight-menu-title"
          className="flex shrink-0 items-center gap-2 text-sm tracking-widest text-instrument"
        >
          <span
            aria-hidden="true"
            className={multiplayer ? 'size-2 rounded-full bg-instrument' : 'h-3 w-2 border-x-[3px]'}
          />
          {multiplayer ? 'Flight menu' : 'Flight paused'}
        </h2>
      </header>
      <div className="grid min-h-0 grid-cols-[clamp(12rem,23vw,21rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-1 overflow-y-auto overscroll-contain border-r border-phosphor-dim/20 bg-space/55 py-[clamp(1rem,3vh,3rem)] pr-[1.7vw] pl-[var(--gutter)]">
          <InstrumentButton
            primary
            aria-label="Resume"
            aria-keyshortcuts={overlay ? undefined : 'Escape'}
            onClick={() => {
              if (overlay) session.exploration.closeMap();
              session.resumeFromMenu();
            }}
            className="min-h-11! justify-start! gap-3! font-sans! text-sm! normal-case! tracking-normal! focus-visible:-outline-offset-4! focus-visible:outline-console! [clip-path:polygon(0_0,100%_0,100%_calc(100%-9px),calc(100%-9px)_100%,0_100%)]"
          >
            <Icon name="play" />
            Resume{' '}
            {!overlay && (
              <kbd className="ml-auto rounded-sm border border-current/40 px-1 font-mono text-xs uppercase">
                Esc
              </kbd>
            )}
          </InstrumentButton>
          <p className="mt-4 mb-1 px-3 font-mono text-[11px] uppercase tracking-[.18em] text-phosphor-dim">
            Flight deck
          </p>
          <InstrumentButton
            variant="rail"
            aria-label="Map"
            aria-pressed={!!overlay}
            className="aria-pressed:bg-linear-to-r aria-pressed:from-phosphor/15 aria-pressed:to-transparent aria-pressed:text-phosphor aria-pressed:shadow-[inset_2px_0_currentColor]"
            aria-keyshortcuts="M"
            disabled={!ready || jumping || !session.exploration.canOpenMap()}
            onClick={() =>
              overlay ? session.exploration.closeMap() : session.exploration.openMap()
            }
          >
            <Icon name="orbit" />
            Map{' '}
            <kbd className="ml-auto rounded-sm border border-phosphor-dim/40 px-1 font-mono text-xs">
              M
            </kbd>
          </InstrumentButton>
          <div
            ref={tabList}
            role="tablist"
            aria-label="Flight menu tabs"
            aria-orientation="vertical"
            className="flex flex-col gap-1"
          >
            {tabs.map(([id, label], index) => (
              <Fragment key={id}>
                {id === 'controls' && (
                  <span
                    aria-hidden="true"
                    className="mt-4 mb-1 px-3 font-mono text-[11px] uppercase tracking-[.18em] text-phosphor-dim"
                  >
                    Settings
                  </span>
                )}
                <InstrumentButton
                  id={`flight-menu-tab-${id}`}
                  role="tab"
                  aria-label={label}
                  variant="rail"
                  aria-selected={!overlay && activeTab === id}
                  aria-controls={overlay ? undefined : `flight-menu-panel-${id}`}
                  tabIndex={activeTab === id ? 0 : -1}
                  onClick={() => {
                    if (overlay) session.exploration.closeMap();
                    setActiveTab(id);
                  }}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  <Icon name={id} />
                  {label}
                </InstrumentButton>
              </Fragment>
            ))}
          </div>
          {multiplayer && (
            <p className="mt-auto px-3 pt-3 font-mono text-xs text-instrument">
              Online · Flight continues
            </p>
          )}
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          {overlay ? (
            <MapCharts session={session} view={overlay} embedded />
          ) : (
            <>
              {notice && activeTab !== 'operations' && (
                <p
                  role="status"
                  className="mx-[var(--gutter)] mt-3 border-l-2 border-instrument bg-space/90 px-3 py-2 text-sm text-instrument"
                >
                  {notice}
                </p>
              )}
              {tabs.map(([id, label]) => (
                <div
                  key={id}
                  id={`flight-menu-panel-${id}`}
                  role="tabpanel"
                  aria-labelledby={`flight-menu-tab-${id}`}
                  hidden={activeTab !== id}
                  tabIndex={id === 'controls' ? 0 : undefined}
                  className="min-h-0 flex-1 overflow-auto overscroll-contain px-[var(--gutter)] py-[clamp(1rem,4vh,3rem)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                >
                  {id !== 'flight' && (
                    <header className="mb-5">
                      <p className="font-mono text-xs uppercase tracking-[.16em] text-phosphor">
                        {settings(id) ? 'Settings' : 'Flight deck'}
                      </p>
                      <h3 className="mt-1 text-3xl font-semibold tracking-tight">{label}</h3>
                    </header>
                  )}
                  {panels[id]}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <footer className="mx-[var(--gutter)] flex min-h-[clamp(3.5rem,8vh,5rem)] flex-wrap items-center gap-x-[1.6vw] border-t border-phosphor-dim/25 py-1 text-[13px] text-phosphor-dim">
        <label
          className="flex cursor-pointer items-center gap-2"
          title={
            multiplayer
              ? 'Applies to solo flight. Multiplayer keeps running.'
              : pauseWhenUnfocused
                ? 'Switching tabs or windows pauses solo flight until you return.'
                : 'Flight, autopilot and combat continue while you’re away.'
          }
        >
          <input
            type="checkbox"
            checked={pauseWhenUnfocused}
            onChange={(event) => {
              const enabled = event.currentTarget.checked;
              useFlightStore.setState({ pauseWhenUnfocused: enabled });
              rememberPauseWhenUnfocused(session.realm.metadata.id, enabled);
            }}
            className="h-4 w-8 shrink-0 cursor-pointer appearance-none rounded-full bg-line bg-[radial-gradient(circle_at_8px_50%,var(--color-copy)_4px,transparent_5px)] checked:bg-phosphor/25 checked:bg-[radial-gradient(circle_at_24px_50%,var(--color-phosphor)_4px,transparent_5px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          Pause when unfocused
        </label>
        <FullscreenButton compact />
        <div className="ml-auto flex items-center gap-[1.6vw]">
          {jumping && (
            <InstrumentButton
              variant="quiet"
              className="text-instrument!"
              onClick={() => session.exploration.cancelJump()}
            >
              Abort jump
            </InstrumentButton>
          )}
          {soloOnFoot ? (
            <div>
              <InstrumentButton
                variant="quiet"
                disabled={!ready || !!session.boardingBlocker}
                onClick={() => {
                  if (overlay) session.exploration.closeMap();
                  session.returnToSpace();
                }}
                aria-describedby="return-to-space-description"
              >
                Return to space
              </InstrumentButton>
              <p id="return-to-space-description" className="max-w-56 pb-1 text-xs">
                Fly {playerName} from the system’s arrival point.
              </p>
            </div>
          ) : (
            <InstrumentButton
              variant="quiet"
              disabled={!ready || session.visit?.access.away}
              onClick={session.reset}
              className="hover:text-instrument!"
            >
              <Icon name="reset" />
              Reset flight
            </InstrumentButton>
          )}
          <InstrumentButton
            variant="quiet"
            aria-label="Return to realm selection"
            onClick={onLeave}
            className="hover:text-instrument!"
          >
            <Icon name="leave" />
            Realm selection
          </InstrumentButton>
        </div>
      </footer>
    </section>
  );
}
