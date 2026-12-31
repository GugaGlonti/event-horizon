import { lazy, useState, useSyncExternalStore } from 'react';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import { carrier } from '@/engine/combat/capital';
import {
  affiliations,
  board,
  type Career,
  faces,
  factions,
  goods,
  jobs,
  orders,
  partners,
  rank,
  roster,
} from '@/engine/fleet/career';
import { commodities, deliveryRequirement, destination, quote } from '@/engine/fleet/commerce';
import type { FleetProfile } from '@/engine/fleet/fleetTypes';
import { activeShip, fitFor, fitStats } from '@/engine/fleet/shipFit';
import type { FlightSession } from '@/features/flight/FlightSession';
import { StoryJournal } from '@/features/story/StoryJournal';
import { useRadio } from '@/stores/radioStore';
import { Insignia } from './Insignia';
import { type Mood, moods, Portrait, PortraitName } from './Portrait';
import { RadioPanel } from './RadioPanel';
import { ServiceDesk } from './ServiceDesk';

const OfflineFitting = lazy(async () => ({
  default: (await import('@/features/characters/OfflineFitting')).OfflineFitting,
}));
const panes = ['Pilot', 'Contracts', 'Story', 'Exchange', 'Task force', 'Squadron'] as const;
const field =
  'bg-space border border-line p-2 text-sm text-phosphor w-full focus-visible:outline-focus';
const row = 'flex flex-wrap gap-2 items-center';
const heading = 'font-mono text-phosphor uppercase text-xs tracking-[0.16em]';
const grid = 'grid gap-5 min-[930px]:grid-cols-[minmax(16rem,2fr)_minmax(22rem,3fr)]';
type Props = { session: FlightSession; profile: FleetProfile };

function Pilot({ session, profile }: Props) {
  const c = profile.career;
  const [name, setName] = useState(c.name),
    [face, setFace] = useState(c.face),
    [affiliation, setFaction] = useState(c.affiliation);
  const person = roster[face];
  const [pose, setPose] = useState<'idle' | 'talk' | 'still' | 'laugh'>('idle');
  const [mood, setMood] = useState<Mood>('neutral');
  const preview = session.developerTools;
  const [editing, edit] = useState(false);
  const look = session.fleet.offlineLook;
  if (editing && look)
    return (
      <OfflineFitting
        initial={look}
        save={(value) => session.fleet.fitPilot(value)}
        close={() => edit(false)}
      />
    );

  return (
    <div className={grid}>
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <div
            className="relative shrink-0 border bg-space p-0.5"
            style={{ borderColor: factions[affiliation].color }}
          >
            <Portrait face={face} size={preview ? 144 : 104} mode={pose} mood={mood} />
            <span className="absolute bottom-0 right-0 bg-space/90 p-0.5">
              <Insignia faction={affiliation} />
            </span>
          </div>
          <div className="space-y-2">
            <p className={heading}>
              {rank(c)} · {person.species}
            </p>
            <input
              aria-label="Callsign"
              className={field}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <select
              aria-label="Affiliation"
              className={field}
              value={affiliation}
              onChange={(e) => setFaction(e.target.value as Career['affiliation'])}
            >
              {affiliations.map((key) => (
                <option key={key} value={key}>
                  {factions[key].name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Button
          primary
          disabled={!name.trim()}
          onClick={() => session.fleetCommand({ kind: 'identity', name, face, affiliation })}
        >
          Save pilot
        </Button>
        {look && (
          <div className="space-y-2 border-t border-line pt-3">
            <Button onClick={() => edit(true)}>Customize pilot</Button>
            <p className="text-xs normal-case text-phosphor-dim">
              {look.coat} · {look.markings} · {look.harness} harness.{' '}
              {session.fleet.storageAvailable
                ? 'Walk from any ship on safe terrain or at a supported solo berth.'
                : 'Storage unavailable. Changes last for this session.'}
            </p>
          </div>
        )}
        {preview && (
          <div className={row}>
            <select
              className={field}
              aria-label="Portrait animation"
              value={pose}
              onChange={(e) => setPose(e.target.value as typeof pose)}
            >
              {['still', 'talk', 'idle', 'laugh'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            {(pose === 'still' || pose === 'talk') && (
              <select
                className={field}
                aria-label="Expression"
                value={mood}
                onChange={(e) => setMood(e.target.value as Mood)}
              >
                {moods.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </div>
        )}
        <p className={heading}>Service record</p>
        <p>
          {c.kills} kills · {c.losses} losses · {c.victories} victories
          <br />
          {c.jumps} jumps · {c.discoveries.length} systems · {profile.ships.length} hulls
        </p>
        {affiliations.map((key) => (
          <div key={key} className="flex justify-between border-t border-line pt-1">
            <span style={{ color: factions[key].color }}>{factions[key].name}</span>+
            {c.reputation[key]} REP
          </div>
        ))}
      </div>
      <div>
        <h3 className={heading}>Portrait library / {faces.length} pilots</h3>
        <div className="my-3 grid grid-cols-8 gap-1 lg:grid-cols-16">
          {faces.map((id) => (
            <button
              type="button"
              className="border border-transparent cursor-pointer hover:border-instrument aria-pressed:border-phosphor focus-visible:outline-focus"
              key={id}
              title={roster[id].species}
              aria-label={`Select ${roster[id].name}`}
              aria-pressed={id === face}
              onClick={() => setFace(id)}
            >
              <Portrait face={id} size={64} />
            </button>
          ))}
        </div>
        <p className={heading}>
          Crew file / <PortraitName face={face} /> · {person.role}
        </p>
        <p className="mt-1 text-phosphor-dim">{person.bio}</p>
      </div>
    </div>
  );
}

function Contracts({ session, profile }: Props) {
  const c = profile.career,
    active = c.contract;
  const [selected, select] = useState(active?.job ?? 'defense');
  const job = board[selected],
    npc = roster[job.provider];
  const system = session.fleetContext.systemId ?? 'solara';
  const travel = selected === 'survey' || selected === 'courier' || selected === 'rescue';
  const goal =
    active?.job === selected
      ? active.destination
      : travel && selected !== 'rescue'
        ? destination(system)
        : system;
  const dock = session.fleetContext.dock;
  const berth = dock?.site.stationId;
  const delivery =
    active && active.progress >= board[active.job].goal
      ? deliveryRequirement(profile, dock)
      : undefined;
  const unavailable = travel && !session.exploration.systems.some((s) => s.id === goal);
  const requiresPickup = selected === 'rescue' && (berth !== carrier || c.evacuation !== system);
  const requiresPort = selected === 'courier' && (!berth || berth === carrier);
  const storyJob = session.fleet.story?.active;
  const locked =
    !!storyJob || requiresPickup || requiresPort || (selected === 'assault' && !c.victories);
  return (
    <div className={grid}>
      <div>
        {jobs.map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === selected}
            onClick={() => select(id)}
            className="group flex w-full items-center gap-3 p-2 border-b border-line cursor-pointer hover:bg-phosphor/5 aria-pressed:bg-phosphor/15 focus-visible:outline-focus"
          >
            <Portrait face={board[id].provider} size={36} />
            <span className="text-left">
              {board[id].title}
              <br />
              <span className="text-phosphor-dim uppercase text-[10px]">
                {active?.job === id ? 'Active / ' : ''}
                {id}
              </span>
            </span>
            <span className="ml-auto text-instrument">{board[id].reward} CR</span>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        <div className="flex gap-4 items-center">
          <Portrait face={job.provider} mode="talk" mood="serious" size={94} />
          <div>
            <p className={heading}>
              <span className={row}>
                <Insignia faction={job.faction} />
                {npc.name} / {factions[job.faction].name}
              </span>
            </p>
            <h3 className="text-2xl">{job.title}</h3>
            <p className="text-phosphor-dim">
              {travel ? `Destination · ${goal}` : 'Open assignment · any system'} / +1 REP
            </p>
          </div>
        </div>
        <p className="text-sm">{job.brief}</p>
        {selected === 'rescue' && !active && (
          <p>
            {c.evacuation === system
              ? 'Assignment available aboard Daybreak.'
              : 'First earn a fleet victory here.'}
          </p>
        )}
        {selected === 'defense' || selected === 'assault' ? (
          <p>
            Open Task force in clear space. Hit a raider and stay within 3 km of Daybreak.{' '}
            {selected === 'assault' && 'Requires one fleet victory.'}
          </p>
        ) : null}
        {active ? (
          <div className={row}>
            <span>
              {board[active.job].title} · {active.progress}/{board[active.job].goal}
            </span>
            <Button
              primary
              disabled={active.progress < board[active.job].goal || Boolean(delivery)}
              onClick={() => session.fleetCommand({ kind: 'settle' })}
            >
              Claim reward
            </Button>
            <Button onClick={() => session.fleetCommand({ kind: 'abandon' })}>Abandon</Button>
            {delivery && <p className="text-instrument">{delivery}</p>}
          </div>
        ) : unavailable ? (
          <p>Interstellar contracts require Main.</p>
        ) : (
          <>
            {storyJob && (
              <p className="text-instrument">Finish or abandon the active job in Story first.</p>
            )}
            {requiresPort && <p>Land at a permanent port to collect vaccines.</p>}
            <Button
              primary
              disabled={locked}
              onClick={() => session.fleetCommand({ kind: 'contract', job: selected })}
            >
              Accept contract
            </Button>
          </>
        )}
        <p className={heading}>Logbook / {c.completed} paid</p>
        {c.history.map((item) => (
          <p key={item.sequence}>
            {board[item.job].title} · {item.system} / {item.result}
          </p>
        ))}
      </div>
    </div>
  );
}

function Exchange({ session, profile }: Props) {
  const c = profile.career,
    ship = activeShip(profile),
    fit = fitFor(profile, ship),
    dock = session.fleetContext.dock;
  const [units, setUnits] = useState(1);
  if (dock?.site.stationId === carrier) {
    const medic = c.evacuation === dock.site.systemId;
    const pending = session.fleet.getSnapshot().pending;
    return (
      <div className={grid}>
        <div className="space-y-4">
          <h3 className={heading}>CV 01 · Daybreak / Flight deck</h3>
          <div className={row}>
            <Portrait face="socket" mode="idle" size={88} />
            <div>
              <p className={heading}>Socket / Engineering</p>
              <p>
                {ship.name} · {Math.round(ship.hull * 100)}% hull
              </p>
              <p>
                {Math.round(ship.fuel * 100)}% fuel · {ship.missiles} missiles
              </p>
            </div>
          </div>
          <ServiceDesk session={session} profile={profile} disabled={pending} />
          <p>Trade and ship storage resume at permanent ports.</p>
        </div>
        <div className="space-y-4">
          <h3 className={heading}>Medical bay / {medic ? 'Evacuation priority' : 'Standby'}</h3>
          <div className="flex gap-4 items-center">
            <Portrait face="patch" mode="talk" mood={medic ? 'stressed' : 'neutral'} size={112} />
            <div>
              <p className={heading}>Patch / Flight medic</p>
              <p className="mt-2 text-sm">
                {medic
                  ? 'I have a pilot in stasis. Can you spare a tonne of hold space and get them to a permanent port in this system?'
                  : c.contract?.job === 'rescue'
                    ? 'Pod secure. Bring them home.'
                    : 'No evacuation assigned to this flight.'}
              </p>
            </div>
          </div>
          {medic &&
            (c.contract ? (
              <p>Close your current assignment in Contracts first.</p>
            ) : (
              <Button
                primary
                disabled={pending}
                onClick={() => session.fleetCommand({ kind: 'contract', job: 'rescue' })}
              >
                Take medical pod · {board.rescue.reward} CR
              </Button>
            ))}
        </div>
      </div>
    );
  }
  const trade = dock?.trade ?? 'orbital';
  const market = quote(trade, 'ore', c).market;
  const faction = factions[market.faction];
  return (
    <div className={grid}>
      <div className="space-y-3">
        <div className={row}>
          <Portrait face={dock ? faction.agent : 'socket'} size={84} mode="talk" mood="happy" />
          <div>
            <p className={heading}>{dock ? `${trade} exchange` : 'Cargo manifest'}</p>
            <p className={row}>
              {dock && <Insignia faction={market.faction} />}
              {dock ? faction.name : 'Land at a port to buy or sell'}
            </p>
            <p>
              {fit.cargo ?? 0} / {fitStats(fit).cargo} t{' '}
              {ship.parcel
                ? c.contract?.job === 'rescue'
                  ? '· medical pod'
                  : '· sealed freight'
                : ''}
            </p>
          </div>
        </div>
        {dock && (
          <p>
            Exports {commodities[market.exports].name} · Needs {commodities[market.needs].name}.
            Reputation discount {Math.min(9, c.reputation[market.faction])}%.
          </p>
        )}
        <p className={heading}>Credit ledger</p>
        {c.ledger.map((entry) => (
          <div className="flex justify-between gap-3 border-t border-line" key={entry.sequence}>
            <span>{entry.label}</span>
            <span className="text-instrument">
              {entry.delta > 0 ? '+' : ''}
              {entry.delta}
            </span>
          </div>
        ))}
      </div>
      <div>
        <div className={row}>
          <h3 className={heading}>{dock ? 'Lot size / tonnes' : 'Hold'}</h3>
          {dock &&
            [1, 2, 5, 10].map((n) => (
              <Button aria-pressed={n === units} key={n} onClick={() => setUnits(n)}>
                {n}
              </Button>
            ))}
        </div>
        {goods.map((good) => {
          const prices = quote(trade, good, c);
          return (
            <div key={good} className="flex items-center gap-2 py-4 border-b border-line">
              <div className="mr-auto">
                {commodities[good].name}
                <p className="text-phosphor-dim">{ship.goods?.[good] ?? 0} t aboard</p>
              </div>
              {dock &&
                (['buy', 'sell'] as const).map((side) => (
                  <Button
                    key={side}
                    aria-label={`${side} ${good}`}
                    onClick={() => session.fleetCommand({ kind: 'trade', side, good, units })}
                  >
                    {side} {prices[side] * units}
                  </Button>
                ))}
            </div>
          );
        })}
        <p className="mt-4 text-phosphor-dim">
          Freight adds mass. Unload before changing ships. Cargo and active contracts are lost with
          the hull.
        </p>
      </div>
    </div>
  );
}

function TaskForce({ session, profile }: Props) {
  const c = profile.career;
  const [count, setCount] = useState(4),
    [message, notify] = useState('');
  return (
    <div className={grid}>
      <div className="space-y-3">
        <div className={row}>
          <Portrait face="voss" mode="talk" mood="serious" size={72} />
          <div>
            <p className={heading}>Meridian / CV 01</p>
            <h3 className="text-xl">Daybreak</h3>Carrier · 184 crew
          </div>
        </div>
        <p>
          Protect the carrier. Halberd’s dorsal battery controls its guns. Hit the underside to
          silence its generator or strike the stern to stop the engines.
        </p>
        <p>
          Launch beyond station and atmosphere limits with no hostiles nearby. Aim at Halberd, press
          N to lock and hold Space to fire. After victory, Tab requests landing clearance. Depart
          800 m before calling another force.
        </p>
        <label className="block">
          Enemy screen · {count} fighters
          <input
            className="w-full accent-phosphor"
            type="range"
            min={2}
            max={7}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <Button
          primary
          onClick={() =>
            notify(
              session.launchFleet(count)
                ? 'Call sent. Resume flight.'
                : 'Clear the sector and wait for fleet readiness.',
            )
          }
        >
          Answer fleet call
        </Button>
        <p role="status">{message}</p>
      </div>
      <div className="space-y-2">
        <h3 className={heading}>
          Flight partner / {c.wing ? <PortraitName face={c.wing} /> : 'Vacant'}
        </h3>
        <p>
          Recruit at a port. Your partner launches in clear space and rejoins after a jump.
          Intercept follows your combat target.
        </p>
        {partners.map((id) => (
          <div key={id} className="flex items-center gap-3 border-b border-line pb-2">
            <Portrait face={id} mode={id === c.wing ? 'idle' : 'still'} />
            <div className="mr-auto">
              {roster[id].name}
              <p className="text-phosphor-dim">{roster[id].sampleLine}</p>
            </div>
            <Button
              onClick={() =>
                session.fleetCommand({ kind: 'wing', pilot: id === c.wing ? null : id })
              }
            >
              {id === c.wing ? 'Release' : 'Hire 650'}
            </Button>
          </div>
        ))}
        {c.wing && (
          <div className={row}>
            {orders.map((order) => (
              <Button
                key={order}
                aria-pressed={c.order === order}
                onClick={() => session.fleetCommand({ kind: 'order', order })}
              >
                {order}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OperationsPanel({ session }: { session: FlightSession }) {
  const { profile, online, message, pending } = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
  );
  const directory = useRadio((s) => s.directory);
  const [pane, choose] = useState<(typeof panes)[number]>(
    session.visit?.access.away ? 'Story' : 'Pilot',
  );
  if (!profile) return null;
  const props = { session, profile };
  return (
    <div className="space-y-4 text-[13px] leading-5 normal-case">
      <div className={row}>
        {panes
          .filter((key) =>
            session.visit?.access.away ? key === 'Story' : !online || key !== 'Story',
          )
          .map((key) => (
            <Button
              variant="section"
              aria-pressed={key === pane}
              key={key}
              onClick={() => choose(key)}
            >
              {key}
            </Button>
          ))}
        <span className="ml-auto font-mono text-sm text-copy uppercase">
          {online ? 'Live' : 'Solo'} / {profile.credits.toLocaleString('en-US')} CR
        </span>
      </div>
      <div className="flex justify-between border-y border-line py-2 font-mono text-phosphor-dim">
        <span>
          {directory?.squad && `[${directory.squad.tag}] `}
          {profile.career.name} · {activeShip(profile).name}
        </span>
        <span role="status" aria-label="Operations result">
          {pending ? 'Transmitting…' : message}
        </span>
      </div>
      {pane === 'Story' ? (
        <StoryJournal session={session} />
      ) : pane === 'Pilot' ? (
        <Pilot {...props} />
      ) : pane === 'Contracts' ? (
        <Contracts {...props} />
      ) : pane === 'Exchange' ? (
        <Exchange {...props} />
      ) : pane === 'Task force' ? (
        <TaskForce {...props} />
      ) : (
        <RadioPanel session={session} />
      )}
    </div>
  );
}
