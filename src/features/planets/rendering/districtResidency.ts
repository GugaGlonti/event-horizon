import { advanceBlend } from '@/engine/rendering/renderLod';

export class DistrictResidency {
  readonly weights = new Map<string, number>();

  update(wanted: readonly string[], delta: number) {
    const target = new Set(wanted);
    for (const [id, weight] of this.weights) {
      const next = advanceBlend(weight, target.has(id) ? 1 : 0, delta, 0.48);
      if (next === 0 && !target.has(id)) this.weights.delete(id);
      else this.weights.set(id, next);
    }
    let admitted = 0;
    for (const id of wanted) {
      if (this.weights.size === 16 || admitted === 3) break;
      if (this.weights.has(id)) continue;
      this.weights.set(id, 0);
      admitted++;
    }
    return [...this.weights.keys()];
  }
}
