const paths = {
  clear:
    'M12 7a5 5 0 1 1 0 10 5 5 0 1 1 0-10M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  night: 'M20.5 15A9 9 0 0 1 9 3.5 9.2 9.2 0 1 0 20.5 15ZM17 3v6m-3-3h6',
  rain: 'M5 14a4 4 0 0 1 .6-8 6.5 6.5 0 0 1 12.3 1A3.5 3.5 0 0 1 19 14H5ZM7 17l-2 4m8-4-2 4m8-4-2 4',
  snow: 'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-.5L7 6m10 12-1-3.5 4-.5M4 14l4 .5L7 18M17 6l-1 3.5 4 .5',
  'heavy snow':
    'M5 12a4 4 0 0 1 1-7 6.5 6.5 0 0 1 12 1 3 3 0 0 1 1 6H5ZM6 15v7m-3-5.3 6 3.6m-6 0 6-3.6M18 15v7m-3-5.3 6 3.6m-6 0 6-3.6',
  blizzard:
    'M2 9h8a3 3 0 1 0-3-3M1 13h18a3 3 0 1 0-3-3M4 17h6a2.5 2.5 0 1 1-2.5 2.5M18 16v6m-3-4.5 6 3m-6 0 6-3',
  dust: 'M2 6h12m4 0h2M4 11h2m4 0h12M2 16h14m4 0h1M6 20h12',
  sandstorm: 'M2 4h20M4 8h13l3-2M7 12h11m-9 4h6l2-2M9 20h4l2-2',
  ash: 'M2 21l7-10h6l7 10H2Zm6-8 4 3 4-3M12 8l-1-3m4 3 4-4M8 8 4 6M6 2h.5M15 2h.5',
  warning: 'M12 2 23 21H1L12 2ZM12 9v5m0 3v.5',
  regions: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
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
