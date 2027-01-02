import { RETICLE_RADIUS } from '@/features/flight/camera/ContactReticle';

export function FlightReticle({
  deck,
  candidateColor = '',
}: {
  deck: boolean;
  candidateColor?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      data-flight-reticle
      viewBox="-16 -16 32 32"
      className={`absolute top-1/2 left-1/2 size-8 -translate-1/2 text-copy ${candidateColor}`}
    >
      <path data-aim="" d="M0 -12v6" stroke="currentColor" strokeWidth="1.75" />
      <circle
        r={deck ? 2 : 1.75}
        fill="currentColor"
        stroke="var(--color-space)"
        strokeWidth="1"
        paintOrder="stroke"
      />
    </svg>
  );
}

export function WalkingReticle() {
  return (
    <svg
      aria-hidden="true"
      data-flight-reticle
      viewBox="-38 -38 76 76"
      className="absolute top-1/2 left-1/2 size-[76px] -translate-1/2 text-copy [filter:drop-shadow(0_0_2px_var(--color-space))]"
    >
      <g data-aim="">
        <circle
          r={RETICLE_RADIUS}
          stroke="currentColor"
          strokeWidth="1"
          opacity="0.22"
          fill="none"
        />
        <path d="M-36 0h20M16 0h20M0-18v7" strokeWidth="1.6" fill="none" stroke="currentColor" />
        <circle r="6" stroke="currentColor" strokeWidth="1.6" fill="none" />
      </g>
      <circle r="1.25" fill="currentColor" />
    </svg>
  );
}
