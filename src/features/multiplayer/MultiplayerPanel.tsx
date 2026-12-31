import { useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { FLEET_LAB_ID, INSTANCE_PATTERN } from '@/engine/realms/realmDirectory';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

export function MultiplayerPanel({ session }: { session: FlightSession }) {
  const status = useMultiplayerStore((s) => s.status);
  const error = useMultiplayerStore((s) => s.error);
  const debug = useMultiplayerStore((s) => s.debug);
  const [pool, setPool] = useState('public');
  const fleetLab = session.realm.metadata.id === FLEET_LAB_ID;
  const [persistent, setPersistent] = useState(!session.developerTools || fleetLab);
  const [name, setName] = useState(useMultiplayerStore.getState().name);
  return (
    <section aria-label="Multiplayer connection" className="max-w-3xl space-y-4 text-sm">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-phosphor-dim">
          Guest callsign
          <input
            aria-label="Guest callsign"
            maxLength={24}
            value={name}
            disabled={session.multiplayer.enabled}
            onChange={(event) => setName(event.target.value)}
            className="mt-2 block w-full border border-line bg-console px-3 py-2 text-copy outline-focus"
          />
        </label>
        {session.developerTools && (
          <label className="text-phosphor-dim">
            Instance name
            <input
              maxLength={24}
              value={pool}
              disabled={session.multiplayer.network.connected || status === 'connecting'}
              onChange={(event) => setPool(event.target.value)}
              className="mt-2 block border border-line bg-console px-3 py-2 text-copy outline-focus"
            />
          </label>
        )}
        <InstrumentButton
          primary={!session.multiplayer.enabled}
          disabled={status === 'connecting' || !name.trim() || !INSTANCE_PATTERN.test(pool)}
          onClick={() =>
            session.multiplayer.enabled && status !== 'error'
              ? session.disconnectMultiplayer()
              : session.connectMultiplayer(name.trim(), pool, persistent)
          }
        >
          {status === 'error'
            ? 'Reconnect'
            : session.multiplayer.enabled
              ? 'Disconnect'
              : 'Connect multiplayer'}
        </InstrumentButton>
      </div>
      {(!session.developerTools || fleetLab) && (
        <label className="mt-3 flex items-center gap-2 normal-case text-phosphor-dim">
          <input
            type="checkbox"
            className="size-4 accent-phosphor"
            checked={persistent}
            disabled={session.multiplayer.enabled && status !== 'error'}
            onChange={(event) => setPersistent(event.target.checked)}
          />
          {fleetLab ? 'Use disposable laboratory fleet' : 'Use persistent multiplayer fleet'}
        </label>
      )}
      <p role="status" className="border-t border-line pt-4 font-mono text-phosphor">
        Network: {status}
      </p>
      <p className="mt-1 normal-case text-phosphor-dim">
        Shared systems · PvP enabled · Menus release controls; the server keeps flying.
      </p>
      {error && (
        <p role="alert" className="mt-2 normal-case text-instrument">
          {error}
        </p>
      )}
      {session.developerTools && (
        <>
          <InstrumentButton
            variant="hud"
            aria-pressed={debug}
            onClick={() => useMultiplayerStore.setState({ debug: !debug })}
          >
            Network diagnostics
          </InstrumentButton>
          {debug && session.multiplayer.network.connected && (
            <InstrumentButton
              variant="hud"
              onClick={() => session.multiplayer.network.room?.connection.close()}
            >
              Simulate connection drop
            </InstrumentButton>
          )}
          {debug && (
            <div className="mt-2 flex flex-wrap gap-3">
              {(['latency', 'jitter', 'loss'] as const).map((field) => (
                <label key={field}>
                  {field} {field === 'loss' ? '%' : 'ms'}
                  <input
                    aria-label={`Simulated ${field}`}
                    type="number"
                    min={0}
                    max={field === 'loss' ? 50 : 1000}
                    defaultValue={0}
                    onChange={(event) =>
                      useMultiplayerStore.setState({
                        [field]: Math.max(
                          0,
                          Math.min(field === 'loss' ? 50 : 1000, Number(event.target.value) || 0),
                        ),
                      })
                    }
                    className="ml-1 w-16 border border-line bg-space p-1 text-phosphor"
                  />
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function MultiplayerHud({ session }: { session: FlightSession }) {
  const cinematic = useFlightStore((s) => s.cameraMode === 'cinematic');
  const phase = useFlightStore((s) => s.phase);
  const dead = useCombatStore((s) => s.readout.dead);
  const jump = useExplorationStore((s) => s.jump.phase);
  const status = useMultiplayerStore((s) => s.status),
    players = useMultiplayerStore((s) => s.players);
  const kills = useMultiplayerStore((s) => s.kills),
    deaths = useMultiplayerStore((s) => s.deaths);
  const error = useMultiplayerStore((s) => s.error),
    name = useMultiplayerStore((s) => s.name);
  const markers = useMultiplayerStore((s) => s.markers);
  if (
    status === 'offline' ||
    (cinematic && !dead && !error) ||
    (phase !== 'flying' && !dead && (jump === 'IDLE' || jump === 'COOLDOWN'))
  )
    return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 font-mono text-[10px] uppercase text-phosphor">
      <div
        className={
          session.visit?.access.away
            ? 'absolute bottom-16 left-4 bg-space/85 px-2'
            : 'absolute top-0 right-4 max-w-[calc(50%_-_7rem)] bg-space/85 px-2'
        }
      >
        <div
          className={
            session.visit?.access.away ? 'flex flex-col items-start' : 'flex items-center gap-3'
          }
        >
          <p role="status" className="min-w-0 flex-1 truncate">
            {name} / {status} / {players} pilots{' '}
            {!session.visit?.access.away && (
              <>
                / K {kills} D {deaths}
              </>
            )}
          </p>
          <InstrumentButton
            variant="hud"
            className="pointer-events-auto min-h-5! shrink-0 px-2! py-0! text-[11px]!"
            onClick={session.disconnectMultiplayer}
            aria-label="Disconnect multiplayer"
          >
            Disconnect
          </InstrumentButton>
        </div>
        {error && (
          <p
            role="alert"
            className="fixed inset-x-4 bottom-12 max-w-sm bg-space/90 px-3 py-2 text-instrument normal-case"
          >
            {error}
          </p>
        )}
      </div>
      {markers.map((marker) => (
        <figure
          key={marker.id}
          aria-label={marker.walking ? `Walking pilot ${marker.name}` : undefined}
          className="absolute max-w-36 -translate-x-1/2 -translate-y-1/2 text-center text-instrument"
          style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
        >
          {marker.walking && <span className="bg-space/80 text-phosphor">On foot · </span>}
          <span aria-hidden="true">{marker.edge ? '◇' : '⌖'}</span> {marker.name}
          <br />
          <span className="text-phosphor-dim">{Math.round(marker.distance)} m</span>
        </figure>
      ))}
    </div>
  );
}
