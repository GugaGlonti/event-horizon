import { Portrait, PortraitName } from '@/features/fleet/Portrait';
import { arrivalsCrew, type crewLocation } from '../mapContacts';
import { CapitalName } from './CapitalName';

export const crewDescription = `Crew in Arrivals: ${arrivalsCrew.map(({ name }) => name).join(', ')}`;

const placements = {
  // Lift the cluster above Meridian as the galaxy chart gets shorter.
  galaxy: 'left-full ml-1.5 top-[calc(50%+min(0px,11cqh-44px))]',
  // Keep the 7% moon orbit and its clickable markers clear.
  local: 'left-[calc(50%+7cqmin+13px)] top-1/2 -mt-4',
};

export function MapCrew({ placement }: { placement: keyof typeof placements | 'list' }) {
  const row = placement === 'list';
  return (
    <span
      className={
        row
          ? 'inline-flex shrink-0 -space-x-1'
          : `absolute grid -translate-y-1/2 grid-flow-col grid-rows-2 items-center ${placements[placement]}`
      }
    >
      {arrivalsCrew.map(({ face, name }) => (
        <span
          key={face}
          title={name}
          className={`relative overflow-hidden rounded-full border border-phosphor bg-console shadow-sm shadow-black hover:z-10 hover:ring-1 hover:ring-instrument ${row ? 'size-6' : 'size-[clamp(20px,8cqmin,26px)] first:row-span-2 first:-mr-1'}`}
        >
          <Portrait face={face} size={row ? 22 : 24} />
        </span>
      ))}
    </span>
  );
}

export function SystemCrew({
  location,
}: {
  location: NonNullable<ReturnType<typeof crewLocation>>;
}) {
  const { body, city, crew } = location;
  return (
    <section aria-label="Crew in system" className="mb-3">
      <h5 className="flex justify-between border-y border-line py-1 text-[11px] tracking-widest text-phosphor-dim">
        Crew in system / {crew.length}
        <span className="text-instrument">{body.name}</span>
      </h5>
      <div className="my-2 flex flex-wrap items-center justify-between gap-1 normal-case tracking-normal xl:text-sm">
        {crew.map(({ face, name }) => (
          <PortraitName key={face} face={face} size={30}>
            {name}
          </PortraitName>
        ))}
      </div>
      <p className="text-[11px] tracking-wider">
        <CapitalName name={city.name} /> <span className="text-phosphor-dim">/ Arrivals</span>
      </p>
    </section>
  );
}
