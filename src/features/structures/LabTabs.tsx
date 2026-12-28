import { InstrumentButton } from '@/components/ui/InstrumentButton';

const tabs = ['Kits', 'Assemblies', 'Cities', 'Space Stations', 'Landing Spots'] as const;
export type Category = (typeof tabs)[number];

export function LabTabs({
  category,
  change,
  onLeave,
}: {
  category: Category;
  change: (tab: Category) => void;
  onLeave: () => void;
}) {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-[#598880] py-1">
      <h1 className="font-bold tracking-[.18em] text-[#ffedcc] uppercase max-[1100px]:tracking-normal max-[900px]:max-w-24">
        Structure Laboratory
      </h1>
      <div role="tablist" aria-label="Structure categories" className="flex gap-[.6vw]">
        {tabs.map((tab, i) => (
          <button
            type="button"
            key={tab}
            role="tab"
            id={`category-${i}`}
            aria-selected={category === tab}
            aria-controls="structure-content"
            tabIndex={category === tab ? 0 : -1}
            className="cursor-pointer whitespace-nowrap border-b-2 border-transparent px-[1vw] py-2 tracking-widest max-[1100px]:tracking-normal max-[1100px]:px-1 uppercase hover:text-white focus-visible:outline-2 focus-visible:outline-focus aria-selected:border-[#ffc053] aria-selected:bg-[#382410]/70 aria-selected:text-[#ffc053]"
            onKeyDown={(event) => {
              const next = (
                {
                  ArrowRight: (i + 1) % tabs.length,
                  ArrowLeft: (i + tabs.length - 1) % tabs.length,
                  Home: 0,
                  End: tabs.length - 1,
                } as Record<string, number>
              )[event.key];
              if (next === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              document.getElementById(`category-${next}`)?.focus();
              change(tabs[next] ?? 'Kits');
            }}
            onClick={() => change(tab)}
          >
            {tab}
          </button>
        ))}
      </div>
      <InstrumentButton variant="hud" onClick={onLeave}>
        Exit lab
      </InstrumentButton>
    </header>
  );
}
