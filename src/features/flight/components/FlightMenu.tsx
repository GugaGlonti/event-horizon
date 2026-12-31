import {
  type KeyboardEvent,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { FullscreenButton } from '@/components/ui/Fullscreen';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { activeShip } from '@/engine/fleet/shipFit';
import { ShipSchematic } from '@/features/flight/components/ShipSchematic';
import type { FlightSession } from '@/features/flight/FlightSession';
import { MultiplayerPanel } from '@/features/multiplayer/MultiplayerPanel';
import { rememberPauseWhenUnfocused } from '@/features/realms/realmStorage';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

import { PlanetaryGraphicsSettings } from './PlanetaryGraphicsSettings';

const OperationsPanel = lazy(async () => ({
  default: (await import('@/features/fleet/OperationsPanel')).OperationsPanel,
}));
const ShipyardPanel = lazy(async () => ({
  default: (await import('@/features/fleet/ShipyardPanel')).ShipyardPanel,
}));

const controls = [
  ['W / S', 'Sublight throttle up/down • Combat thrust / brake and reverse'],
  ['WW', 'Full normal throttle in Sublight'],
  ['SS', 'Zero throttle in Sublight. Hold autopilot position until Tab or W.'],
  ['↑ / ↓', 'Nose down / up'],
  ['← / →', 'Roll left / right'],
  ['Q / E', 'Yaw left / right'],
  ['SHIFT', 'Raise the Sublight boost setting or boost with W in Combat'],
  ['SPACE', 'Fire selected weapon in Combat'],
  ['1 / 2 / 3 / 4', 'Gun / missiles / railgun / flak'],
  ['A / D', 'Strafe left / right'],
  ['N', 'Cycle hostile targets'],
  ['R / V', 'Raise / lower the ship'],
  ['TAB', 'Confirm the HUD action, including autopilot or takeoff.'],
  ['C', 'Cycle Chase, Cockpit, Rear and Cinematic. Press C again to exit Cinematic.'],
  ['Left drag', 'Orbit the ship in Chase. Release to return after 2 seconds.'],
  ['G', 'Request Sublight or Combat'],
  ['F', 'Exit a parked ship or board from nearby'],
  ['E', 'On foot, talk, inspect or operate a door or terminal'],
  [
    'Y',
    'Crew radio in Sublight or on foot. Use 5–8 to call, reply, replay or end. Press 0 to show the full line.',
  ],
  ['M', 'Open or close the navigation map'],
  ['L', 'During a jump, cycle compact, cinematic and expanded lane displays'],
  ['X', 'Clear navigation and combat targets'],
  ['ALT+ENTER', 'Enter or exit fullscreen'],
  ['ESC', 'Open / close flight menu'],
] as const;

const trialControls = [
  ['W / S', 'Accelerate / brake. Release to hold speed. Hold S from rest to reverse.'],
  ['SS', 'Brake to a stop. On autopilot, hold position until Tab or W.'],
  ['SPACE', 'Fire the selected weapon'],
  ['B', 'Start a patrol in clear space'],
  ...controls.filter(
    ([key]) => !['W / S', 'WW', 'SS', 'SHIFT', 'SPACE', 'G', 'F', 'E', 'Y', 'L'].includes(key),
  ),
] as const;

const menuTabs = [
  ['flight', 'Flight'],
  ['controls', 'Controls'],
  ['audio', 'Audio'],
  ['graphics', 'Graphics'],
  ['multiplayer', 'Multiplayer'],
  ['operations', 'Operations'],
  ['shipyard', 'Shipyard'],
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
  const overlay = useExplorationStore((state) => state.overlay);
  if (!pauseMenuOpen || dead || overlay) return null;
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
  const playerName = fleet.profile ? activeShip(fleet.profile).name : 'Kestrel';
  const tabs = menuTabs.filter(([id]) =>
    id === 'multiplayer'
      ? session.realm.metadata.multiplayer &&
        (!session.visit?.access.away || !!session.visit?.shared)
      : id === 'shipyard' || id === 'operations'
        ? Boolean(fleet.profile) &&
          (!session.visit?.access.away || (id === 'operations' && !fleet.online))
        : id !== 'lab' || !!laboratory,
  );
  const activeTab = tabs.some(([id]) => id === chosenTab) ? chosenTab : 'flight';
  const tabList = useRef<HTMLDivElement>(null);
  const sound = useCombatStore((state) => state.sound);
  const pauseWhenUnfocused = useFlightStore((state) => state.pauseWhenUnfocused);
  const ready = useFlightStore((state) => state.rendererReady);
  const notice = useFlightStore((state) => state.notice);
  const flightMode = useFlightStore((state) => state.flightMode);
  const speechEnabled = useFlightStore((state) => state.speechEnabled);
  const speechVolume = useFlightStore((state) => state.speechVolume);
  const engineSound = useFlightStore((state) => state.engineSound);
  const collisionSound = useFlightStore((state) => state.collisionSound);
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const systemId = useExplorationStore((state) => state.systemId);
  const multiplayer = useMultiplayerStore((state) => state.status !== 'offline');
  const system = session.exploration.systems.find((candidate) => candidate.id === systemId);
  const jumping = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  useEffect(() => {
    tabList.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, []);

  const soloOnFoot = session.visit?.access.away && !session.visit.shared && !multiplayer;

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = (index + tabs.length - 1) % tabs.length;
        break;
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
    setActiveTab(nextTab[0]);
    tabList.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  const panels = {
    flight: (
      <div className="grid gap-4 min-[520px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-6">
        <aside className="crt-grid border border-line p-4" aria-label="Ship configuration">
          <p className="text-[10px] tracking-[0.18em] text-phosphor-dim">
            {session.currentModel?.class ?? 'Single-seat starfighter'}
          </p>
          <p className="mt-2 text-3xl font-bold tracking-[0.12em]">{playerName}</p>
          <p className="mt-1 text-[11px] tracking-[0.12em] text-instrument">
            {session.currentModel?.name ?? 'KST — 01'} / FLIGHT SYSTEM
          </p>
          <ShipSchematic className="mx-auto my-4 h-auto w-full max-w-36 text-phosphor" />
          <dl className="space-y-2 border-t border-line pt-3 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-phosphor-dim">LOCAL SPACE</dt>
              <dd>{system?.name}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-phosphor-dim">FLIGHT MODE</dt>
              <dd>{flightMode === 'travel' ? 'SUBLIGHT' : 'COMBAT'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-phosphor-dim">HYPERDRIVE</dt>
              <dd>{jumping ? 'ACTIVE' : jumpPhase === 'COOLDOWN' ? 'COOLING' : 'STANDBY'}</dd>
            </div>
          </dl>
        </aside>
        <div className="flex flex-col items-start gap-4">
          <div className="flex w-full flex-wrap gap-2">
            <InstrumentButton
              disabled={!ready || jumping || !session.exploration.canOpenMap()}
              aria-keyshortcuts="M"
              onClick={() => session.exploration.openMap()}
              className="flex-1"
            >
              <kbd className="text-instrument">M</kbd> Map
            </InstrumentButton>
            <FullscreenButton />
          </div>
          {soloOnFoot ? (
            <div className="w-full border-t border-line pt-4">
              <InstrumentButton
                disabled={!ready || !!session.boardingBlocker}
                onClick={session.returnToSpace}
                aria-describedby="return-to-space-description"
                className="w-full"
              >
                Return to space
              </InstrumentButton>
              <p
                id="return-to-space-description"
                className="mt-1 text-[11px] normal-case text-phosphor-dim"
              >
                Leave this location and fly {playerName} from the system’s arrival point.
              </p>
            </div>
          ) : null}
          <div className="w-full border-t border-line pt-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pauseWhenUnfocused}
                onChange={(event) => {
                  const enabled = event.currentTarget.checked;
                  useFlightStore.setState({ pauseWhenUnfocused: enabled });
                  rememberPauseWhenUnfocused(session.realm.metadata.id, enabled);
                }}
                className="size-4 accent-phosphor focus-visible:outline-2 focus-visible:outline-focus"
              />
              Pause when unfocused
            </label>
            <p className="mt-1 text-[11px] normal-case text-phosphor-dim">
              {multiplayer
                ? 'Applies to solo flight. Multiplayer keeps running.'
                : pauseWhenUnfocused
                  ? 'Switching tabs or windows pauses solo flight until you return.'
                  : 'Flight, autopilot and combat continue while you’re away.'}
            </p>
          </div>
          {!soloOnFoot && (
            <InstrumentButton
              disabled={!ready || session.visit?.access.away}
              onClick={session.reset}
              className="text-phosphor-dim"
            >
              Reset flight
            </InstrumentButton>
          )}
        </div>
      </div>
    ),
    controls: (
      <>
        <dl className="grid gap-x-5 sm:grid-cols-2">
          {(session.controller.continuousThrottle ? trialControls : controls).map(
            ([key, action]) => (
              <div
                key={key}
                className="flex items-start gap-3 border-b border-line/55 py-2 text-[11px]"
              >
                <dt className="w-19 shrink-0 font-bold text-instrument">
                  <kbd>{key}</kbd>
                </dt>
                <dd className="normal-case text-phosphor-dim">{action}</dd>
              </div>
            ),
          )}
        </dl>
        <p className="mt-4 border-l-2 border-instrument/70 pl-3 text-[11px] leading-5 normal-case text-phosphor-dim">
          {session.controller.continuousThrottle ? (
            <>
              Hold W through the full range up to 100,000 m/s. Air resistance increases with density
              and airspeed. Stop estimates assume straight flight in vacuum. Choose the original
              course in Laboratory to compare controls.
            </>
          ) : (
            <>
              In solo Main, F exits any landed ship on safe ground or at a supported berth. H cycles
              suits. Use WASD to walk, hold Shift to run and press Space to jump. Arrows look
              around. F boards your ship and E interacts. Autopilot starts cruising from rest. In
              Sublight, release W and S to hold the selected throttle. In Combat, hold W to
              accelerate and S to brake, then reverse. Release both to slow to a stop. Thrust burns
              fuel, and boost burns it faster. Refuel at a port.
            </>
          )}
        </p>
      </>
    ),
    audio: (
      <div className="flex flex-wrap gap-2">
        <InstrumentButton
          aria-pressed={sound}
          onClick={() => {
            useCombatStore.setState({ sound: !sound });
            if (sound) session.combat.audio.stop();
            else session.combat.audio.unlock();
          }}
        >
          Combat audio {sound ? 'on' : 'off'}
        </InstrumentButton>
        <InstrumentButton aria-pressed={engineSound} onClick={session.toggleEngineSound}>
          Engine audio {engineSound ? 'on' : 'off'}
        </InstrumentButton>
        <InstrumentButton aria-pressed={collisionSound} onClick={session.toggleCollisionSound}>
          Collision &amp; fuel audio {collisionSound ? 'on' : 'off'}
        </InstrumentButton>
        <div className="mt-2 flex w-full flex-wrap items-center gap-4 border-t border-line pt-4">
          <InstrumentButton
            aria-pressed={speechEnabled}
            onClick={() => useFlightStore.setState({ speechEnabled: !speechEnabled })}
          >
            NPC voices {speechEnabled ? 'on' : 'off'}
          </InstrumentButton>
          <label className="flex flex-1 items-center gap-3 text-sm text-copy">
            Voice volume
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              disabled={!speechEnabled}
              className="min-w-24 flex-1 accent-instrument focus-visible:outline-2 focus-visible:outline-focus"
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

  return (
    <div className="pointer-events-auto fixed inset-0 z-35 grid place-items-center bg-[#020603a6] p-4 sm:p-8">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="flight-menu-title"
        style={
          activeTab === 'operations'
            ? { maxWidth: '65rem', height: 'min(44rem, calc(100svh - 3rem))' }
            : undefined
        }
        className="flex h-[min(32rem,calc(100svh-2rem))] w-full max-w-3xl flex-col overflow-hidden border border-phosphor/65 bg-console shadow-[0_0_40px_#0009] sm:h-[min(32rem,calc(100svh-4rem))]"
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-phosphor/5 px-4 py-4 sm:px-6">
          <div>
            <h2 id="flight-menu-title" className="text-3xl font-bold tracking-[0.06em]">
              {multiplayer ? 'Flight menu' : 'Flight paused'}
            </h2>
            <p className="mt-2 text-xs normal-case text-phosphor-dim">
              Press <kbd className="text-instrument">Esc</kbd> to{' '}
              {multiplayer ? 'close the menu' : 'resume'}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <InstrumentButton onClick={onLeave}>Return to realm selection</InstrumentButton>
            {jumping && (
              <InstrumentButton onClick={() => session.exploration.cancelJump()}>
                Abort jump
              </InstrumentButton>
            )}
          </div>
        </header>
        <div
          ref={tabList}
          role="tablist"
          aria-label="Flight menu tabs"
          className="flex shrink-0 flex-wrap gap-x-1 border-b border-line px-4 sm:px-6"
        >
          {tabs.map(([id, label], index) => (
            <InstrumentButton
              key={id}
              id={`flight-menu-tab-${id}`}
              role="tab"
              variant="hud"
              aria-selected={activeTab === id}
              aria-controls={`flight-menu-panel-${id}`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActiveTab(id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className="aria-selected:border-phosphor aria-selected:bg-phosphor/10 aria-selected:text-instrument"
            >
              {label}
            </InstrumentButton>
          ))}
        </div>
        {notice && activeTab !== 'operations' && (
          <p
            role="status"
            className="mx-4 mt-4 shrink-0 border border-instrument/50 bg-instrument/5 p-3 text-xs leading-5 normal-case text-instrument sm:mx-6"
          >
            {notice}
          </p>
        )}
        {tabs.map(([id]) => (
          <div
            key={id}
            id={`flight-menu-panel-${id}`}
            role="tabpanel"
            aria-labelledby={`flight-menu-tab-${id}`}
            hidden={activeTab !== id}
            tabIndex={id === 'controls' ? 0 : undefined}
            className="min-h-0 overflow-y-auto overscroll-contain p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus sm:p-6"
          >
            {panels[id]}
          </div>
        ))}
      </section>
    </div>
  );
}
