import { useState } from 'react';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import { board } from '@/engine/fleet/career';
import { channels, ranks, type SocialOperation, socialOperation } from '@/engine/network/social';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useRadio } from '@/stores/radioStore';
import { Portrait } from './Portrait';

const field = 'bg-space border border-line p-2 text-phosphor min-w-0 focus-visible:outline-focus';
const row = 'flex flex-wrap gap-2 items-center';
export function RadioPanel({ session }: { session: FlightSession }) {
  const { directory: d, messages, error } = useRadio();
  const [name, setName] = useState(''),
    [tag, setTag] = useState(''),
    [text, setText] = useState(''),
    [notice, setNotice] = useState('');
  const [target, pick] = useState(''),
    [channel, tune] = useState<(typeof channels)[number]>('system');
  const systems = session.exploration.systems;
  const [system, setSystem] = useState(session.fleetContext.systemId ?? systems[0]?.id ?? 'solara'),
    [station, setStation] = useState('');
  if (!d)
    return (
      <p>
        Connect through Multiplayer to use squadron channels and the pilot directory. Solo pilots
        can recruit a partner under Task force.
      </p>
    );
  const { squad } = d;
  const self = d.pilots.find((p) => p.id === d.me);
  const officer = self?.role === 'commander' || self?.role === 'officer';
  const pilots = d.pilots.filter((p) => p.id !== d.me),
    person = pilots.find((p) => p.id === target);
  const send = (op: SocialOperation) => {
    const parsed = socialOperation.safeParse(op);
    if (!parsed.success) {
      setNotice(
        'Check your entry. Use a 2–5 character tag and a name up to 24 letters or numbers.',
      );
      return false;
    }
    setNotice('');
    useRadio.setState({ error: undefined });
    return session.multiplayer.network.action({
      kind: 'social',
      revision: d.revision,
      request: parsed.data,
    });
  };
  return (
    <div className="space-y-3">
      {squad ? (
        <div className={row}>
          <strong className="text-instrument text-sm">
            [{squad.tag}] {squad.name} · {self?.role}
          </strong>
          <span>
            Rally / {squad.system ?? 'Unset'} {squad.station}{' '}
            {squad.mission && board[squad.mission].title}
          </span>
          <Button className="ml-auto" onClick={() => send({ op: 'leave' })}>
            Leave
          </Button>
        </div>
      ) : (
        <div className={row}>
          <input
            className={field}
            aria-label="Squadron name"
            placeholder="Squadron name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
          />
          <input
            className={`${field} w-20`}
            aria-label="Tag"
            placeholder="TAG"
            value={tag}
            onChange={(e) => setTag(e.target.value.toUpperCase())}
            maxLength={5}
          />
          <Button onClick={() => send({ op: 'create', name, tag })}>Create squadron</Button>
        </div>
      )}
      {d.invites.map((invite) => (
        <div key={invite.id} className={row}>
          Join [{invite.tag}] {invite.name}?
          {[true, false].map((accept) => (
            <Button
              key={String(accept)}
              onClick={() => send({ op: 'respond', target: invite.id, accept })}
            >
              {accept ? 'Accept' : 'Decline'}
            </Button>
          ))}
        </div>
      ))}
      {officer && (
        <div className={row}>
          <select
            aria-label="System"
            className={field}
            value={system}
            onChange={(e) => {
              setSystem(e.target.value);
              setStation('');
            }}
          >
            {systems.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Port"
            className={field}
            value={station}
            onChange={(e) => setStation(e.target.value)}
          >
            <option value="">Arrival point</option>
            {systems
              .find((s) => s.id === system)
              ?.stations?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
          <Button onClick={() => send({ op: 'rally', system, ...(station ? { station } : {}) })}>
            Share rally & contract
          </Button>
        </div>
      )}
      {(notice || error) && <p role="alert">{notice || error}</p>}
      <div className="grid gap-4 grid-cols-[2fr_3fr]">
        <div className="space-y-2">
          <p className="uppercase text-instrument">Pilots / {pilots.length}</p>
          <div className="max-h-44 overflow-y-auto">
            {pilots.map((p) => (
              <button
                type="button"
                className="flex items-center text-left gap-2 p-1 w-full cursor-pointer aria-pressed:bg-phosphor/15 hover:bg-phosphor/10 focus-visible:outline-focus"
                aria-pressed={p.id === target}
                key={p.id}
                onClick={() => pick(p.id)}
              >
                <Portrait face={p.face} size={38} />
                <span>
                  {d.contacts.includes(p.id) ? '★ ' : ''}
                  {p.name} · {p.role ?? 'guest'}
                  <br />
                  <span className="text-phosphor-dim">
                    {p.system ?? 'Offline'} / {p.id.slice(0, 5)}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {person && (
            <div className={row}>
              <Button
                onClick={() => send({ op: 'contact', target, add: !d.contacts.includes(target) })}
              >
                {d.contacts.includes(target) ? 'Remove contact' : 'Add contact'}
              </Button>
              {officer && !person.role && (
                <Button onClick={() => send({ op: 'invite', target })}>Invite</Button>
              )}
              {officer &&
                person.role &&
                ranks
                  .filter((_, i) => self?.role === 'commander' || i < 2)
                  .map((role) => (
                    <Button
                      key={role}
                      aria-pressed={person.role === role}
                      onClick={() => send({ op: 'rank', role, target })}
                    >
                      {role}
                    </Button>
                  ))}
            </div>
          )}
        </div>
        <div className="space-y-2">
          <div className={row}>
            Receive{' '}
            {(['open', 'contacts', 'quiet'] as const).map((policy) => (
              <Button
                variant="hud"
                key={policy}
                aria-pressed={policy === d.policy}
                onClick={() => send({ op: 'policy', policy })}
              >
                {policy}
              </Button>
            ))}
          </div>
          <div
            role="log"
            className="flex flex-col-reverse h-40 overflow-auto border-y border-line py-2 gap-2"
          >
            {messages.length === 0
              ? 'Radio ready. Select a pilot for direct messages.'
              : [...messages].reverse().map((m) => (
                  <div className="flex items-start gap-2" key={m.id}>
                    <Portrait face={m.face} size={32} />
                    <span className="break-all">
                      <b className="text-instrument">
                        {m.name} / {m.channel}
                      </b>{' '}
                      {m.text}
                    </span>
                  </div>
                ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (send({ op: 'send', channel, text, ...(channel === 'direct' ? { target } : {}) }))
                setText('');
            }}
          >
            <select
              aria-label="Channel"
              className={field}
              value={channel}
              onChange={(e) => tune(e.target.value as typeof channel)}
            >
              {channels.map((ch) => (
                <option
                  key={ch}
                  disabled={(ch === 'squad' && !squad) || (ch === 'direct' && !person)}
                  value={ch}
                >
                  {ch}
                </option>
              ))}
            </select>
            <input
              aria-label="Message"
              value={text}
              placeholder={channel === 'direct' ? person?.name : 'Transmit…'}
              className={`${field} flex-1`}
              maxLength={180}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" disabled={!text.trim() || d.policy === 'quiet'}>
              Send
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
