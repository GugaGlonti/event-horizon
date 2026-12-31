import type { ButtonHTMLAttributes } from 'react';

const interaction =
  'inline-flex cursor-pointer items-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:cursor-not-allowed disabled:text-phosphor-dim/50 motion-reduce:transition-none';
const buttonClassName = `${interaction} min-h-9 justify-center gap-2 px-3 py-2 font-mono text-[12px] font-bold uppercase tracking-[0.06em] text-phosphor`;
const menuButton = `${interaction} gap-2 py-2 font-sans text-sm font-medium normal-case tracking-normal`;

export const instrumentButtonClassName = `${buttonClassName} border border-line bg-console hover:border-phosphor hover:bg-phosphor/10 disabled:border-line/50 aria-pressed:border-phosphor aria-pressed:bg-phosphor aria-pressed:text-console`;

const hudButtonClassName = `${buttonClassName} border-b border-transparent bg-transparent hover:border-phosphor/60 hover:text-instrument aria-pressed:border-phosphor aria-pressed:text-instrument`;

const variants = {
  panel: instrumentButtonClassName,
  hud: hudButtonClassName,
  section: `${menuButton} min-h-9 border-b-2 border-transparent px-1.5 text-phosphor-dim hover:text-copy aria-pressed:border-phosphor aria-pressed:text-phosphor`,
  rail: `${menuButton} w-full min-h-9 gap-3 px-3 text-phosphor-dim hover:bg-phosphor/5 hover:text-copy aria-selected:bg-linear-to-r aria-selected:from-phosphor/15 aria-selected:to-transparent aria-selected:text-phosphor aria-selected:shadow-[inset_2px_0_currentColor] aria-selected:after:ml-auto aria-selected:after:content-['›']`,
  quiet: `${menuButton} min-h-9 px-1 text-[13px] text-phosphor-dim hover:text-phosphor`,
  toggle: `${menuButton} w-full min-h-13 justify-between border-b border-line/60 text-copy hover:text-phosphor after:h-4 after:w-8 after:rounded-full after:bg-line after:content-[''] after:bg-[radial-gradient(circle_at_8px_50%,var(--color-copy)_4px,transparent_5px)] aria-pressed:after:bg-phosphor/25 aria-pressed:after:bg-[radial-gradient(circle_at_24px_50%,var(--color-phosphor)_4px,transparent_5px)]`,
};

export function InstrumentButton({
  primary = false,
  variant = 'panel',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean;
  variant?: keyof typeof variants;
}) {
  return (
    <button
      type="button"
      {...props}
      data-primary={primary}
      className={`${variants[variant]} data-[primary=true]:border-phosphor data-[primary=true]:bg-phosphor data-[primary=true]:text-console data-[primary=true]:hover:bg-focus data-[primary=true]:disabled:bg-line/30 ${className}`}
    />
  );
}
