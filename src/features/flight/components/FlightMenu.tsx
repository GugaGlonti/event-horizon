import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { SYSTEMS } from '@/features/exploration/data/systems';
import { ShipSchematic } from '@/features/flight/components/ShipSchematic';
import type { FlightSession } from '@/features/flight/FlightSession';
import { MultiplayerPanel } from '@/features/multiplayer/MultiplayerPanel';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

const controls = [
  ['W / S', 'Sublight throttle up/down • Combat thrust / brake and reverse'],
  ['↑ / ↓', 'Nose down / up'],
  ['← / →', 'Roll left / right'],
  ['Q / E', 'Yaw left / right'],
  ['SHIFT', 'Raise the Sublight boost setting or boost with W in Combat'],
  ['SPACE', 'Fire selected weapon in Combat'],
  ['1 / 2 / 3 / 4', 'Gun / missiles / railgun / flak'],
  ['A / D', 'Strafe left / right'],
  ['B / N', 'Start patrol / cycle hostile'],
  ['R / V', 'Raise / lower the ship'],
  ['G', 'Dock / take off / undock or cancel docking'],
  ['TAB', 'Confirm the action at the top center of the HUD'],
  ['C', 'Cycle chase, cockpit and rear view'],
  ['F', 'Request Sublight or Combat'],
  ['M / L / Y', 'Galaxy / local / planetary chart'],
  ['T / X', 'Cycle navigation / clear navigation and combat target'],
  ['ESC', 'Open / close flight menu'],
] as const;

export function FlightMenu({ session }: { session: FlightSession }) {
  const hostiles = useCombatStore((state) => state.readout.hostiles);
  const dead = useCombatStore((state) => state.readout.dead);
  const sound = useCombatStore((state) => state.sound);
  const pauseMenuOpen = useFlightStore((state) => state.pauseMenuOpen);
  const ready = useFlightStore((state) => state.rendererReady);
  const notice = useFlightStore((state) => state.notice);
  const flightMode = useFlightStore((state) => state.flightMode);
  const engineSound = useFlightStore((state) => state.engineSound);
  const collisionSound = useFlightStore((state) => state.collisionSound);
  const overlay = useExplorationStore((state) => state.overlay);
  const jumpPhase = useExplorationStore((state) => state.jump.phase);
  const systemId = useExplorationStore((state) => state.systemId);
  const multiplayer = useMultiplayerStore((state) => state.status !== 'offline');
  const system = SYSTEMS.find((candidate) => candidate.id === systemId);
  const jumping = jumpPhase !== 'IDLE' && jumpPhase !== 'COOLDOWN';
  if (dead || !pauseMenuOpen || overlay) return null;
  const canStartEncounter = ready && !jumping && (multiplayer || hostiles === 0);

  return (
    <div className="pointer-events-auto absolute inset-0 z-35 grid place-items-center bg-[#020603a6] p-8">
      <section
        aria-labelledby="flight-menu-title"
        className="max-h-[calc(100svh-64px)] w-full max-w-4xl overflow-y-auto border border-phosphor/65 bg-console shadow-[0_0_40px_#0009]"
      >
        <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]">
          <aside
            className="crt-grid flex min-w-0 flex-col border-r border-line p-6"
            aria-label="Ship configuration"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[10px] tracking-[0.18em] text-phosphor-dim">
                Single-seat starfighter
              </p>
              <p className="mt-3 text-4xl font-bold tracking-[0.12em]">Kestrel</p>
              <p className="mt-2 text-[11px] tracking-[0.12em] text-instrument">
                KST — 01 / FLIGHT SYSTEM
              </p>
            </div>
            <ShipSchematic className="my-7 h-auto w-full shrink-0 text-phosphor" />
            <dl className="space-y-4 border-t border-line pt-5 text-[11px]">
              <div className="flex justify-between">
                <dt className="text-phosphor-dim">LOCAL SPACE</dt>
                <dd>{system?.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-phosphor-dim">FLIGHT MODE</dt>
                <dd>{flightMode === 'travel' ? 'SUBLIGHT' : 'COMBAT'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-phosphor-dim">HYPERDRIVE</dt>
                <dd>{jumping ? 'ACTIVE' : jumpPhase === 'COOLDOWN' ? 'COOLING' : 'STANDBY'}</dd>
              </div>
            </dl>
          </aside>
          <div className="flex min-w-0 flex-col p-6">
            <h2 id="flight-menu-title" className="text-3xl font-bold tracking-[0.06em]">
              {multiplayer ? 'Flight menu' : 'Flight paused'}
            </h2>
            <p className="mt-2 text-xs normal-case text-phosphor-dim">
              Press <kbd className="text-instrument">Esc</kbd> to{' '}
              {multiplayer ? 'close the menu' : 'resume'}.
            </p>
            {jumping && (
              <InstrumentButton
                onClick={() => session.exploration.cancelJump()}
                className="mt-3 self-start"
              >
                Abort jump
              </InstrumentButton>
            )}
            <MultiplayerPanel session={session} />
            <h3 className="mt-5 border-b border-line pb-2 text-[10px] tracking-widest">
              Flight controls
            </h3>
            <dl id="flight-controls" className="mt-1 grid grid-cols-2 gap-x-5">
              {controls.map(([key, action]) => (
                <div
                  key={key}
                  className="flex items-start gap-3 border-b border-line/55 py-2.5 text-[11px]"
                >
                  <dt className="w-19 shrink-0 font-bold text-instrument">
                    <kbd>{key}</kbd>
                  </dt>
                  <dd className="normal-case text-phosphor-dim">{action}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-l-2 border-instrument/70 pl-3 text-[11px] leading-5 normal-case text-phosphor-dim">
              In Sublight, release W and S to hold the selected throttle. In Combat, hold W to
              accelerate and S to brake, then reverse. Release both to slow to a stop. Thrust burns
              fuel, and boost burns it faster. Refuel while docked.
            </p>
            {notice && (
              <p
                role="status"
                className="mt-4 border border-instrument/50 bg-instrument/5 p-3 text-[12px] leading-5 normal-case text-instrument"
              >
                {notice}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <InstrumentButton
                disabled={!canStartEncounter}
                className="flex-1"
                onClick={() => session.startEncounter(true)}
              >
                Practice target
              </InstrumentButton>
              <InstrumentButton
                disabled={!canStartEncounter}
                className="flex-1"
                onClick={() => session.startEncounter()}
              >
                Engage patrol / B
              </InstrumentButton>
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
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <InstrumentButton aria-pressed={engineSound} onClick={session.toggleEngineSound}>
                Engine audio {engineSound ? 'on' : 'off'}
              </InstrumentButton>
              <InstrumentButton
                aria-pressed={collisionSound}
                onClick={session.toggleCollisionSound}
              >
                Collision audio {collisionSound ? 'on' : 'off'}
              </InstrumentButton>
              <InstrumentButton
                disabled={!ready || jumping}
                onClick={() => session.exploration.openMap('local')}
                className="flex-1"
              >
                <kbd className="text-instrument">L</kbd> Local system
              </InstrumentButton>
              <InstrumentButton
                disabled={!ready || jumping}
                onClick={() => session.exploration.openMap('galaxy')}
                className="flex-1"
              >
                <kbd className="text-instrument">M</kbd> Galaxy map
              </InstrumentButton>
              <InstrumentButton
                disabled={!ready}
                onClick={session.reset}
                className="text-phosphor-dim"
              >
                Reset flight
              </InstrumentButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
