import type { Concourse } from '@/engine/characters/concourse';
import type { StationTarget } from '@/engine/characters/walkingTargets';
import { Vector3, type VectorLike } from '@/engine/math/linear';

type Speaker = Extract<StationTarget, { verb: 'talk' }>;
const rooms = {
  // First wall return, time to decay by 60 dB, wet level and high frequency damping.
  pa: { delay: 0.058, decay: 1.65, level: 0.55, cutoff: 3100 },
  hangar: { delay: 0.037, decay: 1.15, level: 0.24, cutoff: 3800 },
  lounge: { delay: 0.014, decay: 0.37, level: 0.12, cutoff: 2600 },
  workshop: { delay: 0.019, decay: 0.57, level: 0.17, cutoff: 4900 },
};
export type VoiceRoom = keyof typeof rooms;
export type VoiceSpace = VoiceRoom | 'outside' | 'radio' | 'suit';

export function voiceRoom(station: Concourse | null | undefined, speaker: Speaker): VoiceSpace {
  if (!station) return 'outside';
  if (station.mantaLifts) return 'lounge';
  if (!station.surface) return 'hangar';
  if (!station.sheltered(speaker.body.center)) return 'outside';
  return 'lounge';
}

// The pilot hears from ear height. Use the conversation camera's horizontal
// axes so a speaker on screen right also sounds right. All points are deck-local.
export function projectVoice(
  out: Vector3,
  speaker: Speaker,
  pilot: VectorLike,
  eye: VectorLike,
  target: VectorLike,
  scale = 1,
) {
  const { center, half } = speaker.body;
  const dx = center.x - pilot.x;
  const dz = center.z - pilot.z;
  const dy = center.y - half.y + speaker.height - (pilot.y + 0.61 * scale);
  const x = eye.x - target.x;
  const z = eye.z - target.z;
  const length = Math.hypot(x, z);
  if (length < 0.0001) return out.set(0, dy, -Math.hypot(dx, dz));
  return out.set((dx * z - dz * x) / length, dy, (dx * x + dz * z) / length);
}

// A few strong early returns followed by a diffuse stereo tail. Different
// reflection times at each ear give the room width without doubling the actor.
function roomImpulse(context: AudioContext, room: VoiceRoom) {
  const { delay, decay, level } = rooms[room];
  const rate = context.sampleRate;
  const length = Math.ceil(rate * (delay + decay));
  const buffer = context.createBuffer(2, length, rate);
  let seed = 193;
  for (let ear = 0; ear < 2; ear++) {
    const samples = buffer.getChannelData(ear);
    const start = Math.round(rate * delay);
    const falloff = Math.exp(-6.91 / (rate * decay));
    let amplitude = level * Math.sqrt(30 / (rate * decay));
    for (let i = start; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = amplitude * (seed / 2147483648 - 1);
      amplitude *= falloff;
    }
    samples[start + Math.round(ear * rate * 0.003)] = level * 0.42;
    samples[Math.round(start * (ear ? 1.53 : 1.82))] = -level * 0.31;
    samples[Math.round(start * (ear ? 2.45 : 2.18))] = level * 0.21;
  }
  return buffer;
}

const saturation = Float32Array.from(
  { length: 2049 },
  (_, i) => 0.225 * Math.tanh(9 * (i / 1024 - 1)),
);

/** One route per cue. The session owns at most one impulse per enclosed space. */
export class VoicePath {
  readonly space: VoiceSpace;
  private readonly position = new Vector3(0, 0, -1);
  private readonly nodes: AudioNode[] = [];
  private panner: PannerNode | null = null;
  private tail: ReturnType<typeof setTimeout> | undefined;
  constructor(space: VoiceSpace) {
    this.space = space;
  }

  place(speaker: Speaker, pilot: VectorLike, eye: VectorLike, target: VectorLike, scale = 1) {
    if (this.space === 'radio') return;
    const { x, y, z } = this.position;
    const p = projectVoice(this.position, speaker, pilot, eye, target, scale);
    if (!this.panner || (x === p.x && y === p.y && z === p.z)) return;
    const now = this.panner.context.currentTime;
    this.panner.positionX.setTargetAtTime(p.x, now, 0.018);
    this.panner.positionY.setTargetAtTime(p.y, now, 0.018);
    this.panner.positionZ.setTargetAtTime(p.z, now, 0.018);
  }

  connect(
    context: AudioContext,
    output: AudioNode,
    impulses: Map<VoiceRoom, AudioBuffer>,
    helmet = false,
  ): AudioNode {
    const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
      const node = context.createBiquadFilter();
      this.nodes.push(node);
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      return node;
    };
    try {
      let destination = output;
      if (helmet || this.space === 'suit') {
        // A close helmet transducer with a low-mid cavity resonance.
        const seal = filter('peaking', 580, 1.35);
        seal.gain.value = 5;
        seal.connect(filter('lowpass', 3850)).connect(output);
        destination = seal;
        if (this.space === 'suit') return seal;
      }
      if (this.space === 'radio') {
        // Limit the transmitter's passband and softly overload its strongest
        // syllables. Roll off the resulting harmonics at the receiver.
        const high = filter('highpass', 420);
        const presence = filter('peaking', 1850, 1.1);
        presence.gain.value = 5;
        const drive = context.createWaveShaper();
        this.nodes.push(drive);
        drive.curve = saturation;
        drive.oversample = '2x';
        high.connect(presence).connect(drive).connect(filter('lowpass', 3000)).connect(destination);
        return high;
      }
      const reflections = (room: VoiceRoom, input: AudioNode) => {
        let impulse = impulses.get(room);
        if (!impulse) {
          impulse = roomImpulse(context, room);
          impulses.set(room, impulse);
        }
        const reverb = context.createConvolver();
        this.nodes.push(reverb);
        reverb.normalize = false;
        reverb.buffer = impulse;
        input.connect(filter('lowpass', rooms[room].cutoff)).connect(reverb).connect(destination);
      };
      if (this.space === 'pa') {
        const horn = filter('highpass', 340);
        const mid = filter('peaking', 1450, 0.9);
        mid.gain.value = 4;
        const speaker = horn.connect(mid).connect(filter('lowpass', 4200));
        speaker.connect(destination);
        reflections('pa', speaker);
        return horn;
      }
      const pan = context.createPanner();
      this.nodes.push(pan);
      this.panner = pan;
      pan.panningModel = 'HRTF';
      pan.distanceModel = 'inverse';
      pan.refDistance = 1;
      pan.rolloffFactor = 0.6;
      pan.positionX.value = this.position.x;
      pan.positionY.value = this.position.y;
      pan.positionZ.value = this.position.z;
      pan.connect(destination);
      if (this.space !== 'outside') reflections(this.space, pan);
      return pan;
    } catch {
      // Preserve the dry reading on browsers without the optional processors.
      this.disconnect();
      return output;
    }
  }

  ended() {
    if (this.space === 'radio' || this.space === 'outside' || this.space === 'suit')
      this.disconnect();
    else {
      const { delay, decay } = rooms[this.space];
      this.tail = setTimeout(() => this.disconnect(), 1000 * (delay + decay));
    }
  }
  disconnect() {
    clearTimeout(this.tail);
    for (const node of this.nodes) node.disconnect();
    this.nodes.length = 0;
    this.panner = null;
  }
}
