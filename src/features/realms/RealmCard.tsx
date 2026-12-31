import type { KeyboardEvent } from 'react';
import type { RealmMetadata } from '@/engine/realms/realmDirectory';

export const performanceCard = {
  id: 'performance',
  name: 'Performance Test Realm',
  category: 'TEST',
  purpose: 'View benchmark history, frame timing, screenshots and bottlenecks.',
  type: 'Read-only reports',
  multiplayer: false,
} as const;

export type LauncherCard = RealmMetadata | typeof performanceCard;

export const cardCopy: Record<LauncherCard['id'], { title: string; description: string }> = {
  performance: {
    title: 'Performance',
    description: 'Compare saved benchmarks and locate slow frames across Test Realms.',
  },
  'event-horizon': {
    title: 'Main Universe',
    description: 'Explore ten star systems. Fly solo or join other pilots online.',
  },
  'flight-range': {
    title: 'Flight & Ship',
    description: 'Try the single throttle, compare the original course or inspect the Kestrel.',
  },
  'structure-lab': {
    title: 'Assets',
    description:
      'Inspect structures, characters, interiors and production models. Compare usage and reuse.',
  },
  'character-lab': {
    title: 'Characters',
    description: 'Customize a dog pilot, meet the hangar crew and walk on Pelagos.',
  },
  'story-lab': {
    title: 'Story & Missions',
    description: 'Start a chapter or fly to Port Helios to meet contacts and take a job.',
  },
  'fleet-lab': {
    title: 'Shipyard & Fleet',
    description: 'Test shipyards, trade and squadron orders with other pilots.',
  },
  'planetary-lab': {
    title: 'Planetary',
    description: 'Start above Pelagos or compare terrain on other worlds.',
  },
  'capital-lab': {
    title: 'Capital & Weather',
    description: 'Fly over the capital in changing light and weather.',
  },
  'docking-lab': {
    title: 'Pad landings',
    description: 'Practice approaches to hangars, berths and surface pads.',
  },
  'combat-arena': {
    title: 'Combat & Debris',
    description: 'Fight in open space or dodge a field of asteroids.',
  },
  'transition-range': {
    title: 'Hyperspace',
    description: 'Jump between Solara, Vesper and Aether with other pilots.',
  },
  sandbox: {
    title: 'Sandbox',
    description: 'Set up experiments near Pelagos and Solara Orbital.',
  },
};

export function RealmArrow({ back = false }: { back?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="18"
      viewBox="0 0 22 18"
      stroke="currentColor"
      strokeWidth="1.7"
      fill="none"
      className={
        back
          ? 'rotate-180'
          : 'motion-safe:transition-transform motion-safe:group-hover:translate-x-1'
      }
    >
      <path d="M2 9H19 M12 2L19 9L12 16" />
    </svg>
  );
}

function navigate(event: KeyboardEvent<HTMLButtonElement>, columns: number) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const card = event.currentTarget;
  const grid = card.parentElement;
  if (!grid) return;
  const cards = Array.from(grid.children);
  const index = cards.indexOf(card);
  let next: Element | undefined;
  switch (event.key) {
    case 'ArrowLeft':
      if (index % columns !== 0) next = cards[index - 1];
      break;
    case 'ArrowRight':
      if ((index + 1) % columns !== 0) next = cards[index + 1];
      break;
    case 'ArrowUp':
      next = cards[index - columns];
      break;
    case 'ArrowDown':
      next = cards[index + columns];
      break;
    case 'Home':
      grid.scrollLeft = 0;
      next = cards[0];
      break;
    case 'End':
      // The last card can be one column short of the end of the first row.
      grid.scrollLeft = grid.scrollWidth;
      next = cards.at(-1);
      break;
    default:
      return;
  }
  event.preventDefault();
  if (next instanceof HTMLButtonElement) next.focus({ preventScroll: true });
}

export function RealmCard({
  realm,
  columns,
  number,
  resume,
  recent,
  onEnter,
}: {
  realm: LauncherCard;
  columns: number;
  number: string;
  resume: boolean;
  recent: boolean;
  onEnter: () => void;
}) {
  const main = realm.category === 'MAIN';
  const archive = realm.id === 'performance';
  const artwork = archive ? 'asset-lab' : realm.id === 'story-lab' ? 'character-lab' : realm.id;
  const { title, description } = cardCopy[realm.id];
  const action = resume ? 'Resume' : 'Enter';
  return (
    <button
      type="button"
      data-realm-id={realm.id}
      aria-label={`${action} ${main ? title : realm.name}`}
      aria-describedby={`details-${realm.id}`}
      onClick={onEnter}
      onKeyDown={(event) => navigate(event, columns)}
      onFocus={(event) =>
        event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      className={`group @container relative flex min-w-0 cursor-pointer flex-col overflow-hidden border text-left
        transition-colors hover:border-phosphor motion-reduce:transition-none
        focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-px
        focus-visible:after:border-2 focus-visible:after:border-focus
        ${
          main
            ? 'border-phosphor/80 bg-[#18150c] hover:bg-[#272010] [--color-phosphor:#ffda70] [--color-phosphor-dim:#d6bb7c] [--color-focus:#fff0af]'
            : 'border-line bg-[#08110f] hover:bg-[#0f241a]'
        }`}
    >
      <span className="relative block w-full mask-b-from-50% bg-[#0e201c]" aria-hidden="true">
        <img
          src={`/assets/realms/${artwork}.webp`}
          width="880"
          height="520"
          alt=""
          draggable={false}
          className={`h-[clamp(4rem,27svh-6.75rem,10rem)] w-full object-cover @xs:h-[clamp(11rem,25svh,14rem)]
            ${main ? '[filter:sepia(1)_saturate(2)]' : ''}`}
        />
        <span className="absolute inset-0 bg-[repeating-linear-gradient(transparent_0_2px,#0002_2px_3px)]" />
        <span
          className={`absolute inset-x-0 top-0 flex h-[55%] items-baseline gap-2
            bg-linear-to-b from-console/75 via-console/60 via-[1.75rem] to-transparent px-3 pt-2.5 @xs:px-4.5 @xs:pt-3.5
            text-xs/4 font-bold uppercase tracking-widest @xs:text-[13px] text-shadow-[0_1px_3px_black]
            ${main ? 'text-phosphor' : 'text-instrument'}`}
        >
          <span
            className={`size-2 border ${main ? 'bg-current shadow-[0_0_8px_currentColor]' : ''}`}
          />
          {number} · {main ? 'Main realm' : 'Test realm'}
          <span className="ml-auto text-base text-phosphor-dim">+</span>
        </span>
      </span>
      <span
        className={`mx-2.5 mt-1 text-[clamp(1rem,8cqw,1.375rem)] font-bold leading-tight tracking-tight
          @xs:mx-4.5 @xs:mt-2 @xs:text-[1.625rem] ${main ? 'text-phosphor' : 'text-[#d6ffe0]'}`}
      >
        {title}
      </span>
      <span
        id={`details-${realm.id}`}
        className={`mx-2.5 mt-1.5 flex grow flex-col gap-2 pb-2.5 text-[13px]/4
          @xs:mx-4.5 @xs:gap-4 @xs:pb-3 @xs:text-sm ${main ? 'text-[#e7daba]' : 'text-[#a1c9af]'}`}
      >
        <span className="max-w-[38ch] text-pretty">{description}</span>
        <span className="mt-auto text-[11px]/3.5 uppercase tracking-wide text-phosphor-dim">
          {realm.multiplayer ? 'Offline / Multiplayer' : 'Offline'} ·{' '}
          {main ? (resume ? 'Saved' : 'Saves system') : archive ? 'Read only' : 'Disposable'}
          {!main && recent && ' · Recently visited'}
        </span>
      </span>
      <span
        className={`flex min-h-9 w-full items-center justify-between border-t px-3 text-[13px] @xs:min-h-12 @xs:px-4.5
          font-bold uppercase tracking-widest group-hover:border-phosphor group-hover:bg-phosphor
          group-hover:text-console group-focus-visible:bg-phosphor group-focus-visible:text-console
          ${main ? 'border-phosphor bg-phosphor text-console group-hover:bg-focus' : 'border-line text-phosphor'}`}
      >
        {main ? action : 'Enter realm'}
        <RealmArrow />
      </span>
    </button>
  );
}
