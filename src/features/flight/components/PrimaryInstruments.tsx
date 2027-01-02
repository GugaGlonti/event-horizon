import type { Ref } from 'react';
import {
  type PlanetaryFlightConfig,
  SURFACE_FLIGHT_CONFIG,
  WIND_CONFIG,
} from '@/engine/planetary/config';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import {
  descentTape,
  formatVerticalSpeed,
  instrumentHeight,
  signedRate,
  weatherLabel,
} from '@/features/planets/descentTape';
import type { DisplayPriorities } from '../displayPriorities';
import { flightScale, verticalGuidance } from '../flightScales';
import {
  type InstrumentDisplay,
  instrumentEmphasis,
  landingScale,
  syntheticVision,
} from '../instrumentModes';

const switchStyle =
  'flight-projection pointer-events-auto px-1 py-0.5 text-xs uppercase hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:text-copy aria-pressed:font-bold';
const rail =
  'flight-projection absolute top-1/2 -translate-y-[54px] w-[min(146px,var(--room)_-_var(--gap)_-_4px)]';
const digits = 'text-[clamp(17px,1.4vw,22px)] font-bold leading-tight';
const ink = '[filter:drop-shadow(0_1px_1px_#01060e)_drop-shadow(0_0_1px_#01060e)]';

export function InstrumentSwitches({
  display,
  toggle,
  toggleVision,
}: {
  display: InstrumentDisplay;
  toggle: () => void;
  toggleVision: () => void;
}) {
  const vision = syntheticVision(display);
  return (
    <div className="flex items-center gap-1 border-l border-current pl-2 tracking-normal">
      <button
        type="button"
        aria-label="Instrument flight"
        aria-keyshortcuts="Z"
        aria-pressed={display.manual}
        title={display.manual ? 'Return to automatic instruments (Z)' : 'Pin instrument flight (Z)'}
        className={switchStyle}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggle}
      >
        Inst {display.manual ? 'pin' : 'auto'}
      </button>
      <button
        type="button"
        aria-label="Synthetic vision"
        aria-keyshortcuts="T"
        aria-pressed={vision}
        title={
          display.vision === null
            ? 'Override automatic synthetic vision (T)'
            : 'Toggle synthetic vision (T) to match automatic selection'
        }
        className={switchStyle}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleVision}
      >
        SV {display.vision === null ? 'auto ' : 'pin '}
        {vision ? 'on' : 'off'}
      </button>
    </div>
  );
}

function Tape({
  value,
  label,
  unit,
  warning = false,
}: {
  value: number;
  label: string;
  unit: 'm' | 'm/s';
  warning?: boolean;
}) {
  const left = unit === 'm/s';
  const sign = left ? -1 : 1;
  return (
    <div data-scale="" className="relative flex h-[108px] items-center">
      <svg
        aria-hidden="true"
        viewBox="-54 -54 108 108"
        className={`absolute size-[108px] overflow-visible ${ink} ${left ? 'right-0' : 'left-0'}`}
      >
        <g transform={`translate(${-sign * 51} 0)`}>
          <path d="M0 -50V50" stroke="currentColor" opacity=".65" />
          {flightScale(value).map(({ tick, major, y, label }) => (
            <g key={tick} transform={`translate(0 ${y})`}>
              <path
                d={`M0 0h${sign * (major ? 12 : 5)}`}
                stroke="currentColor"
                strokeWidth={major ? 2 : 1}
              />
              {label && (
                <text
                  x={sign * 16}
                  y="4"
                  fontSize="12"
                  textAnchor={left ? 'end' : 'start'}
                  fill="currentColor"
                >
                  {label}
                </text>
              )}
            </g>
          ))}
          <path d="M-2 0L8 -5V5Z" transform={`scale(${sign} 1)`} fill="currentColor" />
        </g>
      </svg>
      <div className={`relative w-full ${left ? 'pr-5' : 'pl-5'}`}>
        <div>{label}</div>
        <span className={`${digits} ${warning ? 'text-instrument' : 'text-copy'}`}>
          {left ? formatVerticalSpeed(value) : instrumentHeight(value)}
        </span>{' '}
        {unit}
      </div>
    </div>
  );
}

function VerticalRate({ rate, target, pad, unsafe }: ReturnType<typeof verticalGuidance>) {
  const tape = descentTape(rate, Math.max(0, -target));
  return (
    <div className="flex items-center gap-1">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 100"
        preserveAspectRatio="none"
        className={`h-14 w-4 shrink-0 ${ink}`}
      >
        <path
          d="M6 0V100M6 0H14M6 25H11M6 50H23M6 75H11M6 99H14"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path d={`M6 ${tape.limit}H23`} stroke="var(--color-instrument)" strokeWidth="4" />
        <path
          d={`M1 ${tape.needle - 7}l11 7-11 7Z`}
          fill="currentColor"
          className={unsafe ? 'text-instrument' : 'text-copy'}
        />
      </svg>
      <div>
        <p>
          V/S{' '}
          <span className={`${digits} ${unsafe ? 'text-instrument' : 'text-copy'}`}>
            {signedRate(rate)}
          </span>{' '}
          m/s
        </p>
        <p className={unsafe ? 'font-bold text-instrument' : ''}>
          {pad ? 'Pad tgt' : 'Limit'} {signedRate(target)} m/s
        </p>
      </div>
    </div>
  );
}

function WindCue({
  planet,
  display,
  windCue,
}: {
  planet: PlanetaryReadout;
  display: InstrumentDisplay;
  windCue: boolean;
}) {
  const { weather, wind, windShear } = planet;
  if (!weather || !wind) return null;
  const shear = windShear >= WIND_CONFIG.shearWarning;
  const gust = weather.gustExcess >= 5;
  const poor = display.lowVisibility || weather.intensity > 0.15;
  if (!windCue && !poor && !gust && !shear) return null;
  return (
    <div className="flight-projection relative flex flex-wrap items-center justify-center gap-x-3 text-xs">
      {poor && (
        <span className={display.lowVisibility ? 'font-bold text-instrument' : ''}>
          {weatherLabel(weather)} · Vis {formatDistance(weather.visibility)}
        </span>
      )}
      {wind.speed >= 0.05 && (
        <span className="flex items-center gap-1">
          Wind
          <svg
            aria-hidden="true"
            viewBox="-8 -8 16 16"
            className={`size-4 stroke-current ${ink}`}
            style={{ rotate: `${wind.angle}deg` }}
          >
            <path d="M0 7V-6M-5-1L0-6L5-1" strokeWidth="1.7" fill="none" />
          </svg>
          {wind.speed.toFixed(1)} m/s
        </span>
      )}
      {windCue && (
        <span>
          {wind.approach ? 'Pad XW' : 'XW'} {signedRate(wind.cross)} m/s
          {Math.abs(wind.cross) >= 0.1 && (
            <span className="text-copy"> · Correct {wind.cross > 0 ? 'L' : 'R'}</span>
          )}
        </span>
      )}
      {gust && (
        <span className="font-bold text-instrument">
          Gust +{Math.round(weather.gustExcess)} m/s
        </span>
      )}
      {shear && (
        <span className="font-bold text-instrument">Shear {Math.round(windShear)} m/s</span>
      )}
    </div>
  );
}

export function PrimaryInstruments({
  planet,
  display,
  cues,
  gear,
  station,
  config,
  destination,
  openMap,
  ref,
}: {
  planet: PlanetaryReadout;
  display: InstrumentDisplay;
  cues: DisplayPriorities;
  gear: boolean;
  station: StationReadout | null;
  config: Readonly<PlanetaryFlightConfig>;
  destination: InstrumentDisplay['course'];
  openMap: () => void;
  ref: Ref<HTMLElement>;
}) {
  const { groundSpeed, altitude, clearance } = planet;
  const vertical = verticalGuidance(planet, station);
  const { pad } = vertical;
  const low = landingScale(display, planet);
  const speed = pad ? pad.drift : groundSpeed;
  return (
    <section
      ref={ref}
      aria-label="Primary flight instruments"
      className="absolute inset-0 z-1 font-mono text-[clamp(12px,1vw,14px)] leading-tight uppercase tabular-nums text-phosphor [--room:calc(50vw_-_var(--wing)_-_var(--inset))] [--gap:clamp(102px,var(--room)_-_146px,min(13vw,235px))]"
    >
      <div data-rail="" className={`${rail} right-[calc(50%+var(--gap))] text-right`}>
        <Tape
          label={pad ? 'Pad drift' : display.landing ? 'Drift' : 'Gnd'}
          value={speed}
          unit="m/s"
          warning={display.landing && speed > config.landingGroundSpeed}
        />
        {(low || instrumentEmphasis(display)) && (
          <p>
            Hull clr <span className="text-copy">{instrumentHeight(clearance)} m</span>
          </p>
        )}
        {pad && (
          <p>
            AGL <span className="text-copy">{instrumentHeight(altitude)} m</span>
          </p>
        )}
        {low && (
          <p
            className={
              clearance <= SURFACE_FLIGHT_CONFIG.landingAssistClearance && !gear
                ? 'font-bold text-instrument'
                : 'font-bold'
            }
          >
            Gear {gear ? '↓ Down' : '↑ Up'}
          </p>
        )}
      </div>
      <div data-rail="" className={`${rail} left-[calc(50%+var(--gap))]`}>
        <Tape label={pad ? 'Pad ht' : 'AGL'} value={pad ? pad.height : altitude} unit="m" />
        <VerticalRate {...vertical} />
      </div>
      <div
        data-glass-foot=""
        className="absolute top-[max(63.5%,50%_+_110px)] left-1/2 flex w-[min(580px,2*var(--room))] -translate-x-1/2 flex-col items-center gap-1 whitespace-nowrap"
      >
        {destination && (
          <button
            type="button"
            aria-label="Choose navigation target"
            onClick={openMap}
            onMouseDown={(event) => event.preventDefault()}
            className="flight-projection pointer-events-auto relative flex max-w-full items-center gap-2 uppercase tracking-wider hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="truncate">{destination.name}</span>
            <span className="text-copy">{formatDistance(destination.distance)}</span>
          </button>
        )}
        <WindCue planet={planet} display={display} windCue={cues.wind} />
      </div>
    </section>
  );
}
