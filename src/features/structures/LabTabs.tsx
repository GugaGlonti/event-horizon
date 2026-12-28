import { categoryButton } from '@/features/assets/assetStyles';

export const tabs = [
  'Kits',
  'Assemblies',
  'Interiors',
  'Furniture & Props',
  'Cities',
  'Space Stations',
  'Landing Spots',
] as const;
export type Category = (typeof tabs)[number];

export function LabTabs({
  category,
  change,
}: {
  category: Category;
  change: (tab: Category) => void;
}) {
  return (
    <header className="flex items-center justify-center gap-2 border-b border-[#598880] py-1">
      <div role="tablist" aria-label="Architecture categories" className="flex gap-[.6vw]">
        {tabs.map((tab, i) => (
          <button
            type="button"
            key={tab}
            role="tab"
            id={`category-${i}`}
            aria-selected={category === tab}
            aria-controls="structure-content"
            tabIndex={category === tab ? 0 : -1}
            className={categoryButton}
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
    </header>
  );
}
