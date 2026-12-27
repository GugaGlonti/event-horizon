// Follow the recording's audible intervals. Brief consonant gaps should not switch
// the portrait back to idle, but the actor's longer pauses should hold the print.
const windowSeconds = 0.025;

export function speechTiming(samples: Float32Array, rate: number) {
  const width = Math.max(1, Math.round(rate * windowSeconds));
  const frames = Math.ceil(samples.length / width);
  const talking = new Uint8Array(frames);
  const progress = new Float32Array(frames);
  let voiced = 0;
  for (let i = 0; i < frames; i++) {
    const end = Math.min(samples.length, (i + 1) * width);
    let peak = 0;
    for (let n = i * width; n < end; n++) peak = Math.max(peak, Math.abs(samples[n] ?? 0));
    if (peak > 0.018) {
      talking.fill(1, Math.max(0, i - 2), i + 7);
      voiced++;
    }
    progress[i] = voiced;
  }
  if (!voiced) throw new Error('Empty speech');
  for (let i = 0; i < frames; i++) progress[i] = (progress[i] ?? 0) / voiced;
  return { talking, progress, seconds: width / rate };
}

// A low-cost punctuation-aware clock is also used for unvoiced lines.
export function captionTiming(text: string) {
  let duration = 0;
  const ends = Array.from(text, (char) => {
    duration += /[.!?]/.test(char) ? 0.16 : /[,;:]/.test(char) ? 0.085 : 0.031;
    return duration;
  });
  return {
    duration,
    lengthAt(fraction: number) {
      const elapsed = fraction * duration;
      const index = ends.findIndex((t) => t > elapsed);
      return index === -1 ? ends.length : index + 1;
    },
  };
}

// Word boundaries come from the approved reading. Interpolate only through audible
// frames so gaps between words hold the last printed character.
export function wordFrames(
  text: string,
  ends: readonly number[],
  timing: ReturnType<typeof speechTiming>,
) {
  const { progress, seconds } = timing;
  const counts = new Uint16Array(progress.length);
  let frame = 0;
  let previous = 0;
  for (const [i, match] of Array.from(text.matchAll(/\s*\S+/gu)).entries()) {
    const end = Math.min(progress.length, Math.ceil((ends[i] ?? 0) / seconds));
    const from = progress[frame - 1] ?? 0;
    const span = (progress[end - 1] ?? 0) - from;
    const size = Array.from(match[0]).length;
    for (; frame < end; frame++) {
      const t = span > 0 ? ((progress[frame] ?? from) - from) / span : 1;
      counts[frame] = previous + Math.ceil(t * size);
    }
    previous += size;
  }
  counts.fill(Array.from(text).length, frame);
  return counts;
}
