import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';

export const panelInput =
  'mt-1 block w-full min-w-0 border border-line bg-space px-2 py-1.5 text-phosphor outline-focus accent-instrument';

export function LabSelector({
  value,
  onChange,
  onReset,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  onReset: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-end gap-2 text-phosphor-dim">
      <label className="min-w-0 flex-1">
        Scenario
        <select
          className={panelInput}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
            event.currentTarget.blur();
          }}
        >
          {children}
        </select>
      </label>
      <InstrumentButton onClick={onReset}>Reset scenario</InstrumentButton>
    </div>
  );
}

export type Binding = readonly [key: string, action: string];

export function TestRealmPanel({
  title,
  info,
  bindings = [],
  children,
}: {
  title: string;
  info: string;
  bindings?: readonly Binding[];
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener('pointerdown', outside);
    return () => window.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <aside
      ref={panel}
      aria-label="Test realm controls"
      className="pointer-events-none absolute inset-x-0 top-0 z-40 mx-auto flex w-[min(29rem,92vw)] flex-col items-center font-mono text-xs font-normal tracking-normal text-phosphor normal-case"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          setOpen(!open);
          if (event.detail) event.currentTarget.blur();
        }}
        className="pointer-events-auto order-last cursor-pointer bg-instrument/75 px-[2px] pb-px [clip-path:polygon(0_0,100%_0,calc(100%-16px)_100%,16px_100%)] hover:bg-instrument focus-visible:bg-phosphor focus-visible:outline-none"
      >
        <span className="flex h-6 items-center gap-3 bg-console px-7 text-[11px] tracking-[.15em] text-instrument uppercase [clip-path:inherit] hover:bg-space">
          Test controls
          <svg
            aria-hidden="true"
            width="10"
            height="6"
            viewBox="0 0 10 6"
            className={open ? 'rotate-180' : ''}
          >
            <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </button>
      <div
        id={id}
        hidden={!open}
        onClickCapture={(event) => {
          if (event.detail && event.target instanceof HTMLElement)
            event.target.closest('button')?.blur();
        }}
        className="pointer-events-auto max-h-[min(75svh,38rem)] w-full overflow-y-auto overscroll-contain border-x border-b border-instrument/70 bg-console/98 px-5 py-4 shadow-lg"
      >
        <h2 className="text-sm tracking-widest text-instrument uppercase">{title}</h2>
        <p className="mt-1 leading-5 text-phosphor-dim">{info}</p>
        {open && children && <div className="mt-3 space-y-3">{children}</div>}
        {bindings.length > 0 && (
          <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-line pt-3">
            {bindings.map(([key, action]) => (
              <div key={key} className="contents">
                <dt>
                  <kbd className="text-instrument">{key}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </aside>
  );
}
