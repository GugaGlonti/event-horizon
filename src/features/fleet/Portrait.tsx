import { useState } from 'react';
import { type Face, roster } from '@/engine/fleet/career';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export const moods = ['neutral', 'serious', 'happy', 'angry', 'stressed'] as const;
export type Mood = (typeof moods)[number];
export function Portrait({
  face,
  size = 56,
  mode = 'still',
  mood = 'neutral',
}: {
  face: Face;
  size?: number;
  mode?: 'still' | 'talk' | 'idle' | 'laugh';
  mood?: Mood;
}) {
  const reduced = useReducedMotion();
  const [unavailable, setUnavailable] = useState('');
  const base = `${import.meta.env.BASE_URL}assets/characters/${roster[face].folder}/`;
  const still = `expressions/${mood}`;
  const path =
    unavailable === base || reduced || mode === 'still'
      ? still
      : mode === 'idle' || mode === 'laugh'
        ? `animations/${mode}`
        : `animations/talk-${mood}`;
  if (unavailable === base + still)
    return (
      <span
        role="img"
        aria-label={roster[face].name}
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center bg-console text-instrument"
      >
        {roster[face].name.slice(0, 2).toUpperCase()}
      </span>
    );
  return (
    <img
      alt={roster[face].name}
      draggable={false}
      width={size}
      height={size}
      className="shrink-0 aspect-square object-contain bg-[#11262b]"
      onError={() => setUnavailable(path === still ? base + still : base)}
      src={`${base}${path}.webp`}
    />
  );
}
