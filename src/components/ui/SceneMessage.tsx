import type { ReactNode } from 'react';

import { DeckBrand } from './DeckBrand';

interface SceneMessageProps {
  title: string;
  children: ReactNode;
}

export function SceneMessage({ title, children }: SceneMessageProps) {
  return (
    <div
      className="deck-backdrop absolute inset-0 flex flex-col items-center justify-center p-8 text-center text-copy"
      role="status"
    >
      <DeckBrand />
      <div
        aria-hidden="true"
        className="my-5 h-px w-72 bg-linear-to-r from-transparent via-phosphor to-transparent"
      />
      <p className="text-3xl font-semibold tracking-tight">{title}</p>
      <p className="mt-3 max-w-md font-mono text-sm leading-6 text-phosphor-dim">{children}</p>
    </div>
  );
}
