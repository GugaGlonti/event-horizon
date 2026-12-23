import type { ReactNode } from 'react';

export function InstrumentHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-[10px] tracking-[0.16em] text-phosphor-dim before:h-px before:w-4 before:shrink-0 before:bg-phosphor/50 before:content-['']">
      {children}
    </h2>
  );
}
