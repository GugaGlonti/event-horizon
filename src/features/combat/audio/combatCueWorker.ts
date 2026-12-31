import { renderDestructionCue } from './destructionCue';
import { renderWeaponTimbre } from './weaponTimbres';

// Procedural fallbacks and the destruction reveal. Recordings use the shared decode path.
function synthesize(rate: number) {
  return {
    explosion: renderWeaponTimbre('explosion', rate),
    reveal: renderDestructionCue(rate),
    detonation: renderWeaponTimbre('detonation', rate),
    shield: renderWeaponTimbre('shield', rate),
    collapse: renderWeaponTimbre('collapse', rate),
    impact: renderWeaponTimbre('impact', rate),
  };
}
export type ImpactCues = ReturnType<typeof synthesize>;

self.onmessage = ({ data: rate }: MessageEvent<number>) => {
  const cues = synthesize(rate);
  self.postMessage(cues, { transfer: Object.values(cues).map((samples) => samples.buffer) });
};
