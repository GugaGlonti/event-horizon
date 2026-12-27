import type { KeyboardEvent } from 'react';
import type { RealmId, RealmMetadata } from '@/engine/realms/realmDirectory';

export const cardCopy: Record<RealmId, { title: string; description: string }> = {
  'event-horizon': {
    title: 'Main Universe',
    description: 'Explore ten star systems. Fly solo or join other pilots online.',
  },
  'flight-range': {
    title: 'Flight & Ship',
    description: 'Fly a measured course or inspect the Kestrel up close.',
  },
  'asset-lab': {
    title: 'Production Assets',
    description: 'Inspect models, materials and moving parts at different distances.',
  },
  'structure-lab': {
    title: 'Structure Laboratory',
    description:
      'Explore a modular passenger corridor, from individual parts to a walkable gallery.',
  },
  'character-lab': {
    title: 'Characters & Interiors',
    description: 'Customize a dog pilot, meet the hangar crew and walk on Pelagos.',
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

function navigate(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const card = event.currentTarget;
  let next: Element | null | undefined;
  switch (event.key) {
    case 'ArrowLeft':
      next = card.previousElementSibling;
      break;
    case 'ArrowRight':
      next = card.nextElementSibling;
      break;
    case 'Home':
      next = card.parentElement?.firstElementChild;
      break;
    case 'End':
      next = card.parentElement?.lastElementChild;
      break;
    default:
      return;
  }
  event.preventDefault();
  if (next instanceof HTMLButtonElement) next.focus({ preventScroll: true });
}

export function RealmCard({
  realm,
  number,
  resume,
  recent,
  onEnter,
}: {
  realm: RealmMetadata;
  number: string;
  resume: boolean;
  recent: boolean;
  onEnter: () => void;
}) {
  const main = realm.category === 'MAIN';
  const { title, description } = cardCopy[realm.id];
  const action = resume ? 'Resume' : 'Enter';
  return (
    <button
      type="button"
      data-realm-id={realm.id}
      aria-label={`${action} ${main ? title : realm.name}`}
      aria-describedby={`details-${realm.id}`}
      onClick={onEnter}
      onKeyDown={navigate}
      onFocus={(event) =>
        event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      className={`group relative flex min-h-[clamp(24.25rem,54svh,30rem)] flex-none
        basis-[min(100%,max(16rem,30%))] cursor-pointer flex-col overflow-hidden border text-left
        transition-colors hover:border-phosphor hover:bg-[#0f241a] motion-reduce:transition-none
        focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-px
        focus-visible:after:border-2 focus-visible:after:border-focus
        ${main ? 'border-phosphor/80 bg-[#091712]' : 'border-line bg-[#08110f]'}`}
    >
      <span className="relative block w-full mask-b-from-50% bg-[#0e201c]" aria-hidden="true">
        <img
          src={`/assets/realms/${realm.id}.webp`}
          width="880"
          height="520"
          alt=""
          draggable={false}
          className="h-[clamp(11rem,25svh,14rem)] w-full object-cover"
        />
        <span className="absolute inset-0 bg-[repeating-linear-gradient(transparent_0_2px,#0002_2px_3px)]" />
        <span
          className={`absolute inset-x-0 top-0 flex h-[55%] items-baseline gap-2
            bg-linear-to-b from-console/75 via-console/60 via-[1.75rem] to-transparent px-4.5 pt-3.5
            text-[13px]/4 font-bold uppercase tracking-[0.12em] text-shadow-[0_1px_3px_black]
            ${main ? 'text-phosphor' : 'text-instrument'}`}
        >
          <span
            className={`size-2 border ${main ? 'bg-current shadow-[0_0_8px_#6fff9a88]' : ''}`}
          />
          {number} · {main ? 'Main realm' : 'Test realm'}
          <span className="ml-auto text-base text-phosphor-dim">+</span>
        </span>
      </span>
      <span
        className={`mx-4.5 mt-2 text-[clamp(1.3125rem,2.4vw,1.625rem)] font-bold leading-tight tracking-tight ${main ? 'text-phosphor' : 'text-[#d6ffe0]'}`}
      >
        {title}
      </span>
      <span
        id={`details-${realm.id}`}
        className="mx-4.5 mt-2 flex grow flex-col gap-4 pb-3 text-sm text-[#a1c9af]"
      >
        <span className="max-w-[38ch] text-pretty">{description}</span>
        <span className="mt-auto text-[11px] uppercase tracking-wider text-phosphor-dim">
          {realm.multiplayer ? 'Offline / Multiplayer' : 'Offline'} ·{' '}
          {main ? (resume ? 'Saved' : 'Saves system') : 'Disposable'}
          {!main && recent && ' · Recently visited'}
        </span>
      </span>
      <span
        className={`flex min-h-12 w-full items-center justify-between border-t px-4.5 text-[13px]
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
