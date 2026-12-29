import { nearbyActivity } from '@/engine/fleet/story/activities';
import { dialogue, personalize } from '@/engine/fleet/story/dialogue';
import type { Mission } from '@/engine/fleet/story/schedule';
import { flightSubsteps } from '@/engine/simulation/config';
import type { FlightSession } from '@/features/flight/FlightSession';

type Signal = { mission: Mission; open: boolean };
const samplesPerSecond = 10;
const sampleTicks = flightSubsteps(samplesPerSecond);
const dwell = 5 * samplesPerSecond;
const timeout = 15 * samplesPerSecond;
const quietPeriod = 60 * samplesPerSecond;

// The unsolicited call times out. A discovered signal stays available silently
// on return, including after a reload or an abandoned attempt.
export class ActivitySignals {
  private view: Signal | null = null;
  private candidate: Mission | null = null;
  private ticks = 0;
  private samples = 0;
  private cooldown = 0;
  private readonly listeners = new Set<() => void>();
  private readonly session: FlightSession;
  constructor(session: FlightSession) {
    this.session = session;
  }

  snapshot = () => this.view;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => this.listeners.delete(notify);
  };

  private publish(next: Signal | null) {
    if (this.view === next) return;
    if (this.view?.open) this.session.missionRadio.stop(true);
    this.view = next;
    for (const notify of this.listeners) notify();
  }
  clear() {
    this.candidate = null;
    this.samples = 0;
    this.publish(null);
  }
  private distance = (station: string) => {
    const center = this.session.exploration.world.positions.get(station);
    return center ? this.session.combat.simulation.player.position.distanceTo(center) : Infinity;
  };
  private nearby() {
    const s = this.session;
    const { profile, pending } = s.fleet.getSnapshot();
    const story = s.fleet.story;
    const mode = s.combat.encounter.mode;
    if (
      !profile ||
      !story ||
      pending ||
      !s.canUseRadio ||
      !s.transmitterReady ||
      s.radioView ||
      s.storyPin ||
      s.direction?.owns ||
      mode === 'practice' ||
      mode === 'patrol' ||
      s.combat.audio.activity > 0 ||
      s.comms.chime ||
      s.comms.danger ||
      s.comms.notice()?.kind === 'warning' ||
      (s.speech.current && !s.missionRadio.active)
    )
      return null;
    return nearbyActivity(
      s.storyMissions,
      profile,
      story,
      s.exploration.world.definition.id,
      this.distance,
    );
  }

  // Recheck at the input boundary as well as on the fixed clock.
  distanceFor(beat: string) {
    const view = this.view;
    if (!view?.open || view.mission.beat !== beat || this.nearby() !== view.mission) return;
    return this.distance(view.mission.site.station);
  }
  setOpen(mission: Mission, open: boolean) {
    if (this.view?.mission !== mission || this.nearby() !== mission) return;
    this.samples = 0;
    this.publish({ mission, open });
  }
  step() {
    if (++this.ticks < sampleTicks) return;
    this.ticks = 0;
    if (this.cooldown) this.cooldown--;
    const m = this.nearby();
    if (m !== this.candidate) {
      this.clear();
      this.candidate = m;
    }
    if (m?.entry?.kind !== 'activity') return;
    if (this.view) {
      if (this.view.open && ++this.samples >= timeout) this.publish({ mission: m, open: false });
      return;
    }
    const { fleet, missionRadio } = this.session;
    if (fleet.story?.met?.includes(m.beat)) {
      this.publish({ mission: m, open: false });
      return;
    }
    if (this.cooldown || ++this.samples < dwell) return;
    const profile = fleet.getSnapshot().profile;
    if (!profile) return;
    this.samples = 0;
    this.cooldown = quietPeriod;
    fleet.rememberSignal(m.beat);
    this.publish({ mission: m, open: true });
    missionRadio.enqueue(0, personalize(dialogue.radio(m.entry.hail), profile.career.name));
  }
}
