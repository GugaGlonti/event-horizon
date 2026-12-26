import { type Faction, factions } from '@/engine/fleet/career';

const insignia = {
  accord: 'M2 9h8l6 6 6-6h8l-3 4h-4l-7 7-7-7H5z M8 17l8 7 8-7v4l-8 7-8-7z M13 8l3-4 3 4-3 3z',
  foundry: 'M16 2l12 7v14l-12 7-12-7V9zm0 4L8 11v9l6 4v-7l-4-3v-3h12v3l-4 3v7l6-4v-9z',
  survey: 'M16 1l3 11 10 4-10 3-3 12-3-12-10-3 10-4z M4 8l4-4 2 2-4 4z M22 26l4-4 2 2-4 4z',
} as const;

/** A separate uniform badge preserves the same portrait across allegiances and expressions. */
export function Insignia({ faction }: { faction: Faction }) {
  return (
    <svg viewBox="0 0 32 32" width={28} height={28} aria-hidden="true" className="shrink-0">
      <path fill={factions[faction].color} fillRule="evenodd" d={insignia[faction]} />
    </svg>
  );
}
