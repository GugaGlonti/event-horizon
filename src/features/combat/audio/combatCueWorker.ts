import { renderDestructionCue } from './destructionCue';
import { renderWeaponTimbre } from './weaponTimbres';

// Only the procedural hits and destruction cues. Recorded fire stays on the
// shared decode path and the audio context never leaves the main thread.
function synthesize(rate: number) {
  return {
    explosion: renderWeaponTimbre('explosion', rate),
    reveal: renderDestructionCue(rate),
    detonation: renderWeaponTimbre('detonation', rate),
    shield: renderWeaponTimbre('shield', rate),
    impact: renderWeaponTimbre('impact', rate),
  };
}
export type ImpactCues = ReturnType<typeof synthesize>;

self.onmessage = ({ data: rate }: MessageEvent<number>) => {
  const cues = synthesize(rate);
  self.postMessage(cues, { transfer: Object.values(cues).map((samples) => samples.buffer) });
};
