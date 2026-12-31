import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import { personalize } from '@/engine/fleet/story/dialogue';
import { currentNode, type DialogueAction, responses } from '@/engine/fleet/story/progress';
import type { Mission } from '@/engine/fleet/story/schedule';
import type { SpeechCue } from '@/features/characters/DialogueAudio';
import type { InteractionFocus } from '@/features/characters/hangarVisit';
import { SpokenCaption } from '@/features/characters/SpokenCaption';
import type { FlightSession } from '@/features/flight/FlightSession';

type Props = { session: FlightSession; mission: Mission; focus?: InteractionFocus | undefined };

export function ConversationButton({ session, mission, focus }: Props) {
  const [open, setOpen] = useState(false);

  const opener = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (!open && opener.current) {
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [open]);
  const close = () => setOpen(false);
  const available = !!focus || session.transmitterReady;
  useEffect(() => {
    if (focus || open || !available) return;
    const enter = (e: KeyboardEvent) => {
      if (
        e.code !== 'Enter' ||
        e.defaultPrevented ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target !== document.body &&
          !(e.target instanceof HTMLElement && e.target.matches('main[data-active-realm]'))) ||
        !session.transmitterReady
      )
        return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', enter);
    return () => window.removeEventListener('keydown', enter);
  }, [focus, open, available, session]);
  return (
    <>
      <Button
        primary
        disabled={!available}
        className={focus ? 'shrink-0' : 'mt-2 w-full'}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setOpen(true);
        }}
      >
        {focus ? 'Mission briefing' : 'Open transmitter'}
      </Button>
      {!focus && (
        <p className="text-phosphor-dim">
          {available ? 'Enter · Open when ready' : 'Return to manual flight to transmit.'}
        </p>
      )}
      {open && <Conversation session={session} mission={mission} focus={focus} close={close} />}
    </>
  );
}

function Conversation({ session, mission, focus, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { profile, message } = useSyncExternalStore(
    session.fleet.subscribe,
    session.fleet.getSnapshot,
  );
  const story = session.fleet.story;
  const node = story && currentNode(mission, story);
  const pilot = profile?.career.name;
  const line = useMemo(() => (node ? personalize(node, pilot ?? 'Pilot') : null), [node, pilot]);
  const [cue, setCue] = useState<SpeechCue | null>(null);
  const [selected, select] = useState('');
  const [paused, setPaused] = useState(false);
  const [revealed, reveal] = useState(false);
  const replies = story ? responses(mission, story) : [];
  const choice = replies.find((r) => r.id === selected);
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || !session.beginConversation(mission, focus)) {
      dismiss.current();
      return;
    }
    el.showModal();
    return () => {
      el.close();
      session.endConversation();
    };
  }, [session, mission, focus]);
  useLayoutEffect(() => {
    if (!line) return;
    setCue(session.playConversation(line));
    reveal(false);
  }, [session, line]);
  const pane = paused ? 'pause' : choice ? 'review' : line?.id;
  useLayoutEffect(() => {
    if (pane && dialog.current?.open)
      dialog.current.querySelector<HTMLButtonElement>('[data-first]')?.focus();
  }, [pane]);
  if (!profile || !story || !line) return null;
  function pause(value: boolean) {
    session.pauseConversation(value);
    setPaused(value);
  }
  function send(command: DialogueAction['command']) {
    if (!profile || !story || !line || paused) return;
    const accepted = session.storyAction(
      {
        beat: mission.beat,
        revision: profile.revision,
        attempt: story.attempts,
        step: story.active?.step ?? null,
        action: { kind: 'dialogue', node: line.id, command },
      },
      focus,
    );
    if (!accepted) return;
    select('');
    if (!session.fleet.story?.pending) close();
  }
  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-label={focus ? 'Local briefing' : 'Ship transmitter'}
      className={`pointer-events-auto visible fixed inset-x-0 mx-auto max-h-[92svh] w-[min(45rem,90vw)] overflow-auto border border-line border-t-2 border-t-phosphor bg-console px-6 py-4 font-sans text-copy shadow-xl ${focus ? 'bottom-5 top-auto backdrop:bg-space/10 [&_img]:size-26 [&_[data-speech-caption]]:min-h-16 [&_[data-speech-caption]]:text-lg' : 'inset-y-0 my-auto backdrop:bg-black/50'}`}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pause(true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Tab') return;
        e.stopPropagation();
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          pause(true);
          return;
        }
        if (paused || e.metaKey || e.altKey || e.ctrlKey) return;
        if (e.key === '0') reveal(true);
        if (e.key === '7') {
          setCue(session.playConversation(line));
          reveal(false);
        }
        const reply = replies[Number(e.key) - 1];
        if (reply && !choice) select(reply.id);
      }}
    >
      <header className="mb-3 flex justify-between border-b border-line pb-2 font-mono text-sm uppercase tracking-widest text-phosphor">
        <span>{mission.card.title}</span>
        <span className="text-instrument">
          {paused ? 'Paused' : focus ? 'In person' : 'Transmitter'}
        </span>
      </header>
      <SpokenCaption
        key={cue?.serial}
        line={line}
        face={line.speaker}
        cue={cue}
        radio
        revealed={revealed}
        onReveal={() => reveal(true)}
      />
      <div className="mt-3 grid gap-2 border-t border-line pt-3">
        {paused ? (
          <Button data-first primary onClick={() => pause(false)}>
            Resume
          </Button>
        ) : choice ? (
          <>
            <p className="text-copy">{choice.label}</p>
            <Button data-first onClick={() => select('')}>
              Change reply
            </Button>
            <Button primary onClick={() => send({ confirm: choice.id })}>
              Confirm reply
            </Button>
          </>
        ) : line.next ? (
          <>
            <Button data-first primary onClick={() => send('advance')}>
              Advance
            </Button>
            <Button onClick={() => send('skip')}>Skip to choice</Button>
          </>
        ) : (
          replies.map((r, i) => (
            <Button key={r.id} data-first={!i || undefined} onClick={() => select(r.id)}>
              <span aria-hidden="true" className="text-instrument">
                {i + 1}
              </span>
              {r.label}
            </Button>
          ))
        )}
      </div>
      <footer className="mt-4 flex gap-2">
        {!paused && (
          <>
            <Button
              variant="hud"
              onClick={() => {
                setCue(session.playConversation(line));
                reveal(false);
              }}
            >
              7 · Replay line
            </Button>
            <Button variant="hud" onClick={() => pause(true)}>
              Esc · Pause
            </Button>
          </>
        )}
        <Button className="ml-auto" onClick={close}>
          Leave
        </Button>
      </footer>
      {message && message !== 'Conversation saved.' && (
        <p role="status" className="text-xs text-instrument">
          {message}
        </p>
      )}
    </dialog>
  );
}
