const paths = {
  flight: 'M12 2 21 21 12 16 3 21Z',
  operations: 'M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16ZM12 1v6m0 10v6M1 12h6m10 0h6M12 11v2',
  shipyard: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
  controls:
    'M2 5h20v14H2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
  audio: 'M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4',
  graphics: 'M2 4h20v13H2ZM12 17v4m-5 0h10',
  multiplayer:
    'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1m2-16a4 4 0 0 1 0 8m1 2a5 5 0 0 1 5 5v1',
  lab: 'M9 3h6m-5 0v7l-7 11h18l-7-11V3M7 16h10',
  expand: 'M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6',
  collapse: 'M20 10h-6V4m0 6 6-6M4 14h6v6m0-6-6 6',
  fullscreen: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  leave: 'M10 3H3v18h7M9 12h13m-5-5 5 5-5 5',
};
interface IconProps {
  name: keyof typeof paths | 'pause' | 'play' | 'stars' | 'reset' | 'orbit' | 'scroll';
  className?: string;
}

export function Icon({ name, className = '' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {name in paths && <path d={paths[name as keyof typeof paths]} />}
      {name === 'pause' && <path d="M8 6v12M16 6v12" />}
      {name === 'play' && <path d="m9 5 11 7-11 7V5Z" />}
      {name === 'stars' && (
        <>
          <path d="m12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3Z" />
          <path d="M20 3v4M18 5h4" />
        </>
      )}
      {name === 'reset' && (
        <>
          <path d="M4 10a8 8 0 1 1 .9 6M4 4v6h6" />
          <circle cx="12" cy="12" r="2" />
        </>
      )}
      {name === 'orbit' && (
        <>
          <circle cx="12" cy="12" r="3" />
          <ellipse cx="12" cy="12" rx="11" ry="5" transform="rotate(-35 12 12)" />
        </>
      )}
      {name === 'scroll' && (
        <>
          <rect x="6" y="2" width="12" height="20" rx="6" />
          <path d="M12 6v4" />
        </>
      )}
    </svg>
  );
}
