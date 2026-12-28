import { useEffect, useState } from 'react';
import { carrier, destroyer } from '@/engine/combat/capital';
import { board, type Career, roster } from '@/engine/fleet/career';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useRadio } from '@/stores/radioStore';
import { useStationStore } from '@/stores/stationStore';
import { Portrait, PortraitName } from './Portrait';

export function OperationsHud({ session, career }: { session: FlightSession; career: Career }) {
  const directory = useRadio((s) => s.directory),
    last = useRadio((s) => s.messages.at(-1));
  const [heard, listen] = useState('');
  useEffect(() => {
    if (!last) return;
    const duration = last.receivedAt + 6500 - performance.now();
    if (duration <= 0) return;
    listen(last.id);
    const timer = setTimeout(() => listen(''), duration);
    return () => clearTimeout(timer);
  }, [last]);
  const sim = session.combat.simulation;
  const docking = useStationStore((s) => s.readout?.phase);
  const enemy = sim.ships.get(destroyer),
    ally = sim.ships.get(carrier);
  const signal = useCombatStore((s) => s.readout);
  const { contract, wing } = career;
  const active = contract && board[contract.job];
  const talking = last && last.id === heard;
  const [incident, setIncident] = useState(0);
  const loss = career.history[0]?.result === 'lost' ? career.history[0].sequence : 0;
  useEffect(() => {
    if (!loss) return;
    setIncident(loss);
    const timer = setTimeout(() => setIncident(0), 7000);
    return () => clearTimeout(timer);
  }, [loss]);
  const failed = incident && incident === loss && !contract ? career.history[0] : undefined;
  const invite = directory?.invites[0];
  const rally = directory?.squad?.system;
  if (docking && docking !== 'none') return null;
  if (!ally && !enemy && !contract && !talking && !invite && !wing && !rally && !failed)
    return null;
  const face = talking
    ? last.face
    : enemy
      ? enemy.health.hull < 600
        ? 'silt'
        : 'voss'
      : ally?.stationary
        ? 'socket'
        : (active?.provider ?? (failed ? board[failed.job].provider : wing) ?? 'fetch');
  return (
    <aside
      aria-label="Mission radio"
      className="pointer-events-none mb-2 flex items-center gap-2 bg-space/80 border-l-2 border-instrument p-1 text-[10px] leading-4 w-full tracking-normal"
    >
      <Portrait
        face={face}
        size={40}
        mode={talking || enemy ? 'talk' : 'still'}
        mood={enemy ? 'serious' : 'neutral'}
      />
      <div className="min-w-0">
        {talking ? (
          <>
            <span className="text-instrument">
              {last.name} / {last.channel}
            </span>
            <p className="normal-case break-words line-clamp-3">{last.text}</p>
          </>
        ) : (
          <>
            {failed && <p className="text-[#ff9879]">{board[failed.job].title} / Contract lost</p>}
            {invite && <p>Invite [{invite.tag}] · Esc / Operations</p>}
            {active && contract && (
              <p className="text-instrument">
                {active.title} · {contract.progress}/{active.goal}{' '}
                {contract.progress >= active.goal &&
                contract.job !== 'courier' &&
                contract.job !== 'salvage'
                  ? ' / claim'
                  : contract.job === 'survey' ||
                      contract.job === 'courier' ||
                      contract.job === 'rescue'
                    ? contract.destination
                    : ''}
              </p>
            )}
            {enemy && ally ? (
              <div data-engagement="daybreak">
                <p>
                  {!signal.weaponsEnabled ? 'G / engage combat' : roster[face].name} · CV{' '}
                  {Math.round((100 * ally.health.hull) / ally.config.defense.hull)}%
                </p>
                <p className="text-[#ff9879]">
                  Halberd · {Math.ceil(enemy.health.shields)} SH / {Math.ceil(enemy.health.hull)} HP
                </p>
                {enemy.sections && (
                  <p>
                    GUN {Math.ceil(enemy.sections.battery)} · ENG {Math.ceil(enemy.sections.drive)}{' '}
                    · GEN {Math.ceil(enemy.sections.generator)}
                  </p>
                )}
              </div>
            ) : ally?.stationary ? (
              <p>Daybreak · recovery decks open / Tab</p>
            ) : (
              rally && <p>Rally / {directory?.squad?.station ?? rally}</p>
            )}
            {wing && (
              <p>
                {face === wing ? roster[wing].name : <PortraitName face={wing} size={16} />} /{' '}
                {career.order}
              </p>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
