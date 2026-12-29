import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import type { Lead } from '@/engine/fleet/story/discovery';
import type { InteractionFocus } from '@/features/characters/hangarVisit';
import { Portrait } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useStationStore } from '@/stores/stationStore';
import { ConversationButton } from './MissionConversation';

export const MapLeads = createContext<readonly Lead[]>([]);
const types = {
  story: ['◆', 'Story', 'text-instrument'],
  favor: ['●', 'Favor', 'text-phosphor'],
  activity: ['▲', 'Activity', 'text-sky-300'],
  unknown: ['?', 'Signal', 'text-white'],
} as const;

export function LeadCount({ system, place }: { system: string; place?: string }) {
  const entries = useContext(MapLeads).filter(
    (c) => c.site.system === system && (!place || place === c.body || place === c.site.station),
  );
  if (!entries.length) return null;
  return (
    <span className="ml-1 text-instrument">
      {' '}
      / {entries.length} leads{entries[0]?.active ? ' · active' : ''}
    </span>
  );
}

export function ContactDetails({ lead, portrait = true }: { lead: Lead; portrait?: boolean }) {
  return (
    <div className="flex items-center gap-3 text-xs leading-5 normal-case">
      {portrait && lead.face && <Portrait face={lead.face} mode="still" size={62} />}
      <div>
        <p className="text-instrument">
          {lead.name} · {lead.location}
        </p>
        <p className="text-copy">{lead.objective ?? lead.pitch}</p>
        <p>
          {lead.pay === null ? 'Pay and load unknown' : `${lead.pay} CR · ${lead.load} t`}
          {lead.blocker && <span className="text-instrument"> · {lead.blocker}</span>}
        </p>
      </div>
    </div>
  );
}

export function ContactStrip({ session }: { session: FlightSession }) {
  const entries = useContext(MapLeads);
  const [selected, select] = useState<string | null>(null);
  const lead = entries.find((c) => c.beat === selected);
  const landed = useStationStore((s) => s.readout?.phase === 'landed');
  if (!entries.length) return null;
  const local = lead && landed && session.atStorySite(lead.site);
  return (
    <section
      aria-label="Mission contacts"
      className="relative z-20 shrink-0 border-b border-line px-4 text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-3">
        <h3 className="text-phosphor-dim tracking-widest">Contacts / {entries.length}</h3>
        {entries.map((c) => {
          const [icon, label, color] = types[c.category];
          return (
            <Button
              key={c.beat}
              variant="hud"
              aria-pressed={selected === c.beat}
              onClick={() => select(selected === c.beat ? null : c.beat)}
            >
              <span className={color}>
                {c.active ? 'Active · ' : ''}
                {c.blocker ? '◇' : icon} {label}
              </span>
              {c.face && (
                <span>
                  {c.emblem} / {c.name}
                </span>
              )}
            </Button>
          );
        })}
        <span className="ml-auto text-phosphor-dim">
          <span className="text-instrument">◆ Story</span> · ◇ Unavailable
        </span>
      </div>
      {lead && (
        <div className="absolute inset-x-0 top-full flex items-center justify-between gap-5 border-y border-line bg-console px-5 py-3 shadow-xl">
          <ContactDetails lead={lead} />
          <div className="flex shrink-0 items-center gap-2">
            <Button
              primary
              disabled={!!(session.visit?.access.away && !local) || lead.full}
              onClick={() => session.plotLead(lead.beat)}
            >
              {local ? 'Guide on foot' : 'Set course'}
            </Button>
            <Button onClick={() => select(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function ContactOffer({
  session,
  focus,
}: {
  session: FlightSession;
  focus: InteractionFocus;
}) {
  const { profile } = useSyncExternalStore(session.fleet.subscribe, session.fleet.getSnapshot);
  const story = session.fleet.story;
  if (focus.target.verb !== 'talk' || !profile || !story) return null;
  const actor = focus.target.id;
  const lead = session
    .storyContacts(actor)
    .find((c) => c.face === actor && session.atStorySite(c.site));
  const mission = session.storyMissions.find((m) => m.beat === lead?.beat);
  if (!lead || !mission) return null;
  return (
    <section
      aria-label="Mission briefing"
      className="mt-4 flex items-center gap-4 border-y border-line py-3"
    >
      <ContactDetails lead={lead} portrait={false} />
      {!lead.active && !lead.blocker && (
        <ConversationButton session={session} mission={mission} focus={focus} />
      )}
    </section>
  );
}
