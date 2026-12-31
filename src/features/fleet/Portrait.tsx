import { type ComponentProps, createElement, type Ref, useState } from 'react';
import { type Face, roster } from '@/engine/fleet/career';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export const moods = ['neutral', 'serious', 'happy', 'angry', 'stressed'] as const;
export type Mood = (typeof moods)[number];
export function Portrait({
  face,
  image,
  size = 56,
  mode = 'still',
  mood = 'neutral',
}: {
  image?: Ref<HTMLImageElement> | undefined;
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
      ref={image}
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

// The adjacent label already names the character, including inside buttons and options.
export function PortraitName({
  face,
  children = roster[face].name,
  size = 20,
}: {
  face: Face;
  children?: string;
  size?: number;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle whitespace-nowrap">
      <span
        aria-hidden="true"
        className="shrink-0 overflow-hidden rounded-full border border-current bg-console"
      >
        <Portrait face={face} size={size} />
      </span>
      {children}
    </span>
  );
}

export function PortraitSelect({
  className = '',
  children,
  ...props
}: Pick<
  ComponentProps<'select'>,
  'id' | 'aria-label' | 'className' | 'value' | 'onChange' | 'children'
>) {
  return (
    <select
      {...props}
      className={`portrait-picker ${className}`}
      onKeyDown={(event) => {
        // Dismiss the picker before Escape can pause the game or leave the lab.
        if (event.key === 'Escape' && event.currentTarget.matches(':is(:open)'))
          event.stopPropagation();
      }}
    >
      {'HTMLSelectedContentElement' in window && (
        <button type="button">{createElement('selectedcontent')}</button>
      )}
      {children}
    </select>
  );
}
