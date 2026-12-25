const outlines = {
  ready: 'M-25-14l12 14-12 14m50-28L13 0l12 14',
  locked: 'M-27-15l13 15-13 15m54-30L14 0l13 15M-7-7H7V7H-7Z',
  autopilot: 'M-27-15l12 15-12 15m54-30L15 0l12 15M-9-3l9-10 9 10M-9 7l9-10 9 10M0 10v12',
};

export function ContactMarkerSymbol({
  state,
  className,
}: {
  state: keyof typeof outlines;
  className: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-32 -32 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`[filter:drop-shadow(0_0_1px_var(--color-space))_drop-shadow(0_0_2px_var(--color-space))] ${className}`}
    >
      <path d={outlines[state]} />
      {state === 'ready' && <circle r="2" strokeWidth="1.25" />}
      {state === 'locked' && <circle r="2.25" fill="currentColor" stroke="none" />}
    </svg>
  );
}
