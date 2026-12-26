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
  const path =
    reduced || mode === 'still'
      ? `expressions/${mood}`
      : mode === 'idle' || mode === 'laugh'
        ? `animations/${mode}`
        : `animations/talk-${mood}`;
  return (
    <img
      alt={roster[face].name}
      width={size}
      height={size}
      className="shrink-0 aspect-square object-contain bg-[#11262b]"
      src={`${import.meta.env.BASE_URL}assets/characters/${roster[face].folder}/${path}.webp`}
    />
  );
}
