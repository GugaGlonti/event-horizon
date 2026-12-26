import { memo } from 'react';

const segments = [
  '3,1 17,1 19,3 17,5 3,5 1,3',
  '18,6 20,4 22,6 22,18 20,20 18,18',
  '18,24 20,22 22,24 22,36 20,38 18,36',
  '3,37 17,37 19,39 17,41 3,41 1,39',
  '0,24 2,22 4,24 4,36 2,38 0,36',
  '0,6 2,4 4,6 4,18 2,20 0,18',
  '4,19 17,19 19,21 17,23 4,23 2,21',
];
const glyphs: Readonly<Record<string, string>> = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  M: 'bcef',
  S: 'acdfg',
};

/** The text alternative remains readable when SVG or its phosphor treatment is unavailable. */
export const SegmentReadout = memo(function SegmentReadout({
  value,
  label,
  groupThousands = false,
  className = '',
}: {
  value: string;
  label: string;
  groupThousands?: boolean;
  className?: string;
}) {
  const places = Array.from(value, (character, position) => ({
    character,
    lit: glyphs[character],
    digitsToRight: value.length - position - 1,
    x: position * 29,
  }));
  return (
    <output aria-label={label} aria-live="off" className={`block ${className}`}>
      <span className="sr-only">{value}</span>
      <svg
        viewBox={`0 0 ${value.length * 29 - 7} 42`}
        className="instrument-glow h-full max-w-full"
        aria-hidden="true"
        fill="currentColor"
      >
        {places.map(({ character, lit, digitsToRight, x }) => (
          <g key={digitsToRight} transform={`translate(${x} 0)`}>
            {character === '/' && <path d="M1 39 17 2 20 1 21 4 5 40 2 41Z" />}
            {character === 'M' && <path d="M1 3 4 1 11 15 18 1 21 3 11 23Z" />}
            {lit &&
              segments.map((points, segment) => (
                <polygon
                  key={points}
                  points={points}
                  opacity={lit.includes('abcdefg'[segment] ?? '') ? 1 : 0.07}
                />
              ))}
            {groupThousands && digitsToRight > 0 && digitsToRight % 3 === 0 && (
              <circle cx="25.5" cy="39" r="2.25" />
            )}
          </g>
        ))}
      </svg>
    </output>
  );
});
