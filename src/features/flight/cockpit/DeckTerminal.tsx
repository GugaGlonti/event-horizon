import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { radioContacts } from '@/engine/characters/crewDialogue';
import { exposureRate, recommendedSuit, suitIds, suits } from '@/engine/characters/surfacePilot';
import { roster } from '@/engine/fleet/career';
import { offersService } from '@/engine/fleet/fleetOperations';
import type { StationReadout } from '@/engine/stations/telemetry';
import { type CaptionOutput, SpokenCaption } from '@/features/characters/SpokenCaption';
import { Portrait } from '@/features/fleet/Portrait';
import { useRepairOrder } from '@/features/fleet/RepairShip';
import { useFlightStore } from '@/stores/flightStore';
import type { FlightSession } from '../FlightSession';
import type { TerminalKey, TerminalPage } from './terminal';

// Both the accessible controls and the 3D face consume the same committed set of commands.
function Terminal({
  session,
  page,
  children,
}: {
  session: FlightSession;
  page: TerminalPage;
  children?: ReactNode;
}) {
  const focus = useRef('');
  useLayoutEffect(() => {
    page.focus = focus.current;
    session.deckTerminal = page;
    return () => {
      session.deckTerminal = null;
    };
  }, [session, page]);
  return (
    <section
      className="sr-only pointer-events-none [&_*]:pointer-events-none!"
      data-deck-terminal={page.id}
      aria-label={page.title}
    >
      <p>{page.status}</p>
      <div role="status">
        {page.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {children}
      {page.keys.map((key) => (
        <button
          type="button"
          key={key.label}
          disabled={key.disabled}
          aria-keyshortcuts={key.shortcut}
          aria-pressed={key.selected}
          onFocus={() => {
            page.focus = focus.current = key.label;
          }}
          onBlur={() => {
            page.focus = focus.current = '';
          }}
          onClick={key.run}
        >
          {key.shortcut && `${key.shortcut} · `}
          {key.label} {key.detail}
        </button>
      ))}
    </section>
  );
}

export function DeckRadio({ session }: { session: FlightSession }) {
  const view = session.radioView;
  const call = view?.call;
  const hail = session.missionRadio.snapshot();
  const output = useRef<CaptionOutput>({ portrait: null, text: '' });
  const keys: TerminalKey[] = [];
  const page: TerminalPage = { id: 'radio', title: 'Crew radio', status: '', lines: [], keys };
  if (view)
    keys.push({ label: 'Close', shortcut: 'Y', box: [266, 6, 85, 25], run: session.toggleRadio });
  if (view && !call) {
    page.status = session.renderWorld.definition.name;
    const portraits = radioContacts.map(({ speaker }, index) => {
      const person = roster[speaker];
      const key: TerminalKey = {
        box: [9 + 173 * (index % 2), 40 + 80 * Math.floor(index / 2), 168, 75],
        label: person.name,
        detail: person.role,
        shortcut: String(5 + index),
        portrait: null,
        run: () => session.radioOption(view, index),
      };
      keys.push(key);
      return (
        <Portrait
          key={speaker}
          face={speaker}
          image={(image) => {
            key.portrait = image;
          }}
        />
      );
    });
    return (
      <Terminal session={session} page={page}>
        {portraits}
      </Terminal>
    );
  }
  const face = call?.contact.speaker ?? hail?.line.speaker;
  const line = call?.line ?? hail?.line;
  if (!face || !line) return null;
  const cue = call ? session.speech.current : (hail?.cue ?? null);
  page.id = `call-${line.id}-${cue?.serial ?? call?.playback}`;
  page.title = roster[face].name;
  page.status = roster[face].role;
  page.caption = output.current;
  if (view && call) {
    for (const [i, reply] of call.contact.replies.entries()) {
      keys.push({
        label: reply.question,
        shortcut: String(5 + i),
        box: [9, 118 + 27 * i, 342, 24],
        run: () => session.radioOption(view, i),
      });
    }
    keys.push(
      {
        label: 'Replay',
        shortcut: '7',
        box: [9, 172, 111, 25],
        run: () => session.radioOption(view, 2),
      },
      {
        label: 'Reveal',
        shortcut: '0',
        box: [124, 172, 111, 25],
        run: () => session.revealRadio(view),
      },
      {
        label: 'End',
        shortcut: '8',
        box: [239, 172, 112, 25],
        run: () => session.radioOption(view, 3),
      },
    );
  }
  return (
    <Terminal session={session} page={page}>
      <SpokenCaption
        key={page.id}
        face={face}
        line={line}
        cue={cue}
        radio
        passive
        revealed={!!call?.revealed}
        onReveal={() => {}}
        output={output}
      />
    </Terminal>
  );
}

export function DeckBerth({
  session,
  station,
  body,
  zone,
}: {
  session: FlightSession;
  station: StationReadout | null;
  body: string;
  zone: string | null;
}) {
  const order = useRepairOrder(session);
  const [suitPage, showSuitPage] = useState(false);
  const visit = session.visit;
  const outside = visit?.outdoors;
  const local = outside?.conditions;
  const notice = useFlightStore((state) => state.notice);
  const action = useFlightStore((state) => state.contextAction);
  const keys: TerminalKey[] = [];
  const page: TerminalPage = {
    id: station ? 'berth' : 'surface',
    title: station?.stationName || body,
    status: station?.portName || 'Landed',
    keys,
    lines: [],
  };
  const blocker = visit && session.boardingBlocker;
  const info =
    notice ||
    blocker ||
    visit?.access.blocked ||
    (visit && !visit.saving ? 'Storage unavailable · session only' : visit?.message);
  const { offer, price, affordable } = order;
  if (offer) {
    page.id = 'repair';
    page.title = 'Ship repairs';
    page.status = `${offer.credits} CR`;
    page.lines = ['Hull and fittings', price ? `Repair cost   ${price} CR` : 'Fully repaired'];
    if (price && !affordable) page.lines.push('Insufficient credits');
    if (affordable)
      keys.push({
        label: `Confirm repair · ${price} CR`,
        box: [9, 113, 342, 38],
        disabled: order.pending,
        run: order.confirm,
      });
    keys.push({
      label: affordable ? 'Cancel' : 'Close',
      box: [9, 157, 342, 38],
      run: order.cancel,
    });
    return <Terminal session={session} page={page} />;
  }
  if (station && !(local && suitPage)) {
    if (local && outside) {
      const suit = outside.pilot.suit;
      const exposure = exposureRate(local, suit);
      keys.push({
        label: exposure ? `Suit −${exposure} HP/s` : `Suit / ${suit}`,
        box: [183, 109, 168, 36],
        run: () => showSuitPage(true),
      });
    }
    const paid = session.fleet.getSnapshot().profile;
    page.lines = [info || (paid ? 'Berth secured / service fees apply' : 'Berth secured')];
    if (offersService(session.fleetContext.dock, 'repair'))
      keys.push({
        label: 'Repair ship',
        box: [9, 67, 168, 36],
        disabled: order.pending,
        run: order.request,
      });
    for (const service of station.services) {
      if (service === 'repair') continue;
      keys.push({
        label: service === 'shields' ? 'Recharge shields' : 'Refuel',
        box: service === 'shields' ? [9, 109, local ? 168 : 342, 36] : [183, 67, 168, 36],
        disabled: order.pending,
        run: () => session.shipAction({ kind: 'service', service }),
      });
    }
  } else if (local && outside) {
    const { suit, health } = outside.pilot;
    const rate = exposureRate(local, suit);
    const gear = suits[suit];
    const seal = gear.sealed ? 'Sealed' : 'Open air';
    const climate = gear.insulated ? 'Climate control' : 'No insulation';
    if (station) {
      page.id = 'suit';
      page.title = 'Surface gear';
      keys.push({ label: 'Services', box: [218, 6, 133, 25], run: () => showSuitPage(false) });
    }
    page.status = zone || station ? '' : `HP ${Math.ceil(health)}`;
    const hp = zone || station ? ` / HP ${Math.ceil(health)}` : '';
    page.lines = [
      `${(local.gravity / 9.81).toFixed(2)} g / ${Math.round(local.celsius)} °C / ${local.air}${hp}`,
      rate
        ? `−${rate} HP/s · Use ${suits[recommendedSuit(local)].name}`
        : 'Safe for current conditions',
      info || `${seal} / ${climate} / Run ${Math.round(gear.runFactor * 100)}%`,
    ];
    for (const [i, id] of suitIds.entries()) {
      keys.push({
        label: suits[id].name.split(' ')[0] ?? id,
        box: [9 + i * 87, 113, 82, 32],
        selected: suit === id,
        disabled: !!blocker,
        run: () => session.equipSuit(id),
      });
    }
  } else {
    if (zone) page.status = '';
    page.lines = [info || 'Landed'];
  }
  if (zone && !station)
    keys.push({
      label: session.planetaryReadout?.zoneName || 'Landing zone',
      box: [218, 6, 133, 25],
      run: () => session.exploration.selectTarget(zone),
    });
  if (visit && !blocker)
    keys.push({
      label:
        visit.rig === 'ready'
          ? 'Exit ship'
          : visit.rig === 'failed'
            ? 'Retry model load'
            : 'Preparing pilot',
      disabled: visit.rig === 'loading',
      shortcut: 'F',
      box: [9, 154, 168, 41],
      run: () => session.visit === visit && !visit.access.away && session.requestAccess(),
    });
  if (action?.kind === 'ship' && action.action.kind === 'takeoff')
    keys.push({
      label: action.label,
      shortcut: 'Tab',
      box: [183, 154, 168, 41],
      run: session.contextAction,
    });
  return <Terminal session={session} page={page} />;
}
