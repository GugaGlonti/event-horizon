import { realmMetadata } from '@/engine/realms/realmDirectory';
import { walkingChooser } from './launchDestinations';
import type { LauncherEntry } from './launcherCards';
import { navigateCards } from './useRealmScroll';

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

export function RealmCard({
  entry,
  recent,
  compact,
  onEnter,
}: {
  entry: LauncherEntry;
  recent: boolean;
  compact: boolean;
  onEnter: () => void;
}) {
  const { id, realmId, name, artwork, action, description, destination } = entry;
  const main = destination.kind === 'main';
  const multiplayer = realmId && realmMetadata(realmId)?.multiplayer;
  const label =
    destination.kind === 'chapter'
      ? name
      : id !== realmId
        ? `${action} · ${name}`
        : `${main ? action : 'Enter'} ${name}`;
  return (
    <button
      type="button"
      data-launch-id={id}
      data-realm-id={realmId}
      aria-label={label}
      aria-describedby={`details-${id}`}
      onClick={onEnter}
      onKeyDown={navigateCards}
      onFocus={(event) =>
        event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      className={`group @container relative flex min-h-0 min-w-0 cursor-pointer flex-col overflow-hidden border bg-console text-left
        transition-colors hover:border-phosphor motion-reduce:transition-none
        focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-px
        focus-visible:after:border-2 focus-visible:after:border-focus
        ${main ? 'border-phosphor' : 'border-line'}`}
    >
      <span
        className="realm-cover relative flex min-h-0 w-full grow items-center justify-center overflow-hidden [container-type:size]"
        aria-hidden="true"
      >
        <img
          src={`/assets/realms/covers/${artwork}.webp`}
          alt=""
          draggable={false}
          className={`size-full max-w-[260cqh] object-cover transition-transform duration-300 motion-safe:group-hover:scale-105
            ${artwork === 'chapter' ? 'max-h-[48cqw]' : 'max-h-[72cqw]'}`}
        />
        <span className="absolute inset-0 bg-linear-to-t from-console via-transparent to-transparent" />
      </span>
      {recent && (
        <span
          title="Recently visited"
          className="absolute top-1.5 left-1.5 rounded-full bg-space/90 p-1 text-phosphor"
        >
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="8" cy="8" r="6.5" />
            <path d="M8 4v4l3 2" />
          </svg>
          <span className="sr-only">Recently visited</span>
        </span>
      )}
      <span
        className={`relative flex w-full items-center justify-between gap-2 font-sans font-bold leading-tight tracking-tight
        ${compact ? 'px-3 pb-1 text-[clamp(1rem,8cqw,1.35rem)]' : 'px-4 pb-1.5 text-[clamp(1.25rem,8cqw,1.75rem)]'}
        ${main ? 'text-phosphor' : 'text-copy'}`}
      >
        {name}
        {compact && (
          <span className="shrink-0 text-phosphor">
            <RealmArrow />
          </span>
        )}
      </span>
      <span
        id={`details-${id}`}
        className={`text-phosphor-dim ${compact ? 'px-3 pb-2.5' : 'px-4 pb-3'}`}
      >
        <span
          className={`font-sans text-pretty ${compact ? 'hidden text-[13px]/4 [@media(min-height:850px)]:block' : 'block text-sm/4.5 [@media(max-height:680px)]:text-[13px]/4'}`}
        >
          {description}
        </span>
        {compact && (
          <span className="block text-[11px]/4 uppercase tracking-wider text-phosphor [@media(min-height:850px)]:mt-2">
            {walkingChooser(destination) ? action : multiplayer ? 'Solo / Multiplayer' : 'Solo'}
          </span>
        )}
      </span>
      {!compact && (
        <span
          className={`flex min-h-9 w-full items-center justify-between border-t px-4 text-xs font-bold uppercase tracking-widest [@media(min-height:800px)]:min-h-11
          group-hover:bg-phosphor group-hover:text-console group-focus-visible:bg-phosphor group-focus-visible:text-console
          ${main ? 'border-phosphor bg-phosphor text-console group-hover:bg-focus' : 'border-line text-phosphor'}`}
        >
          {action}
          <RealmArrow />
        </span>
      )}
    </button>
  );
}
