const outlines = {
  ready: 'M-12 -17H-20V-9M12 -17H20V-9M-20 9V17H-12M20 9V17H12',
  locked: 'M-11 -18H-20V-9M11 -18H20V-9M-20 9V18H-11M20 9V18H11M0 -7L7 0 0 7 -7 0Z',
  autopilot: 'M-9 -19H-20V-8M9 -19H20V-8M-20 8V19H-9M20 8V19H9M0 -10L8 7 0 3 -8 7Z',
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
