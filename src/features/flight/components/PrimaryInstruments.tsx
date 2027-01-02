import type { Ref } from 'react';
import { WIND_CONFIG } from '@/engine/planetary/config';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import type { StationReadout } from '@/engine/stations/telemetry';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import {
  descentTape,
  formatVerticalSpeed,
  instrumentHeight,
  signedRate,
  weatherLabel,
} from '@/features/planets/descentTape';
import type { DisplayPriorities } from '../displayPriorities';
import {
  type InstrumentDisplay,
  instrumentEmphasis,
  instrumentMode,
  surfaceTurn,
  syntheticVision,
} from '../instrumentModes';

const rail =
  'flight-projection absolute top-1/2 translate-y-[min(-50%,11vh_-_100%)] max-w-[calc(var(--room)_-_var(--gap)_-_6px)] px-2 py-1.5';
const switchStyle =
  'pointer-events-auto flex w-full items-center justify-between gap-1 px-1 py-0.5 text-xs uppercase text-phosphor-dim hover:bg-space/60 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:text-phosphor aria-pressed:font-bold';
const digits = 'text-[clamp(16px,1.4vw,21px)] leading-tight text-copy';

export function PrimaryInstruments({
  planet,
  display,
  cues,
  gear,
  toggle,
  toggleVision,
  pad,
  ref,
}: {
  planet: PlanetaryReadout;
  display: InstrumentDisplay;
  cues: DisplayPriorities;
  gear: boolean;
  toggleVision: () => void;
  toggle: (() => void) | undefined;
  pad: StationReadout['surfacePad'];
  ref: Ref<HTMLElement>;
}) {
  const { groundSpeed, altitude, verticalSpeed, clearance, descentLimit, wind, weather } = planet;
  const vision = syntheticVision(display);
  const emphasized = instrumentEmphasis(display);
  const { landing, manual, lowVisibility, dark } = display;
  const { course } = cues;
  const showWeather =
    cues.wind ||
    (weather && weather.intensity > 0.15) ||
    planet.windShear >= WIND_CONFIG.shearWarning;
  const correction =
    course && course.bearing !== null ? surfaceTurn(planet.heading, course.bearing) : null;
  const tape = descentTape(verticalSpeed, descentLimit);
  const unsafe = verticalSpeed < -descentLimit;
  return (
    <section
      ref={ref}
      aria-label="Primary flight instruments"
      className="absolute inset-0 z-1 font-mono text-[clamp(12px,1vw,15px)] leading-tight uppercase tabular-nums text-phosphor [--room:calc(50vw_-_var(--wing)_-_var(--inset))] [--gap:clamp(98px,var(--room)_-_max(146px,12vw),min(13vw,235px))]"
    >
      <div className={`${rail} right-[calc(50%+var(--gap))] border-r-2 border-current text-right`}>
        <div className="mb-1 border-b border-phosphor/40 pb-1">
          <p className={emphasized ? 'font-bold text-copy' : ''}>{instrumentMode(display)}</p>
          {(lowVisibility || dark) && (
            <p className="text-instrument">
              {[lowVisibility && 'Low vis', dark && 'Night'].filter(Boolean).join(' / ')}
            </p>
          )}
          {toggle && (
            <button
              type="button"
              aria-label="Instrument flight"
              aria-keyshortcuts="Z"
              aria-pressed={manual}
              title={manual ? 'Return to automatic display (Z)' : 'Select instrument flight (Z)'}
              className={switchStyle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggle}
            >
              <kbd className="font-bold">Z</kbd>
              {manual ? 'Inst pinned' : 'Inst auto'}
            </button>
          )}
          {toggle && (
            <button
              type="button"
              aria-label="Synthetic vision"
              aria-keyshortcuts="T"
              aria-pressed={vision}
              title="Toggle synthetic vision (T)"
              className={switchStyle}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleVision}
            >
              <kbd className="font-bold">T</kbd>
              SV {display.vision === null ? 'auto ' : ''}
              {vision ? 'on' : 'off'}
            </button>
          )}
        </div>
        <p>{landing ? (pad ? 'Pad drift' : 'Ground drift') : 'Ground speed'}</p>
        <p className={digits}>
          {formatVerticalSpeed(landing && pad ? pad.drift : groundSpeed)} <small>m/s</small>
        </p>
        {planet.windShear >= WIND_CONFIG.shearWarning && (
          <p className="font-bold text-instrument">
            Wind shear
            <span className="block font-normal">
              {Math.round(planet.windShear)} m/s in {WIND_CONFIG.shearDepth} m
            </span>
          </p>
        )}
        {(emphasized || landing || planet.approachStage === 'FINAL APPROACH') && (
          <p>
            Hull clr <span className="text-copy">{instrumentHeight(clearance)} m</span>
          </p>
        )}
        {pad && (
          <p>
            Pad ht{' '}
            <span className={landing ? digits : 'text-copy'}>{instrumentHeight(pad.height)} m</span>
          </p>
        )}
        {landing && <p className="font-bold">Gear {gear ? '↓ Down' : '↑ Up'}</p>}
      </div>
      <div className={`${rail} left-[calc(50%+var(--gap))] flex gap-2`}>
        <div className="relative my-1 w-2 border-l border-current" aria-hidden="true">
          <div
            className="absolute inset-x-0 top-1/2 border-b-2 border-instrument bg-phosphor/45"
            style={{ height: `${tape.limit - 50}%` }}
          />
          <div className="absolute top-1/2 -left-1 h-px w-3 bg-copy" />
          <div
            className={`absolute -left-2 size-0 -translate-y-1/2 border-y-[5px] border-l-[8px] border-y-transparent ${unsafe ? 'border-l-instrument' : 'border-l-copy'}`}
            style={{ top: `${tape.needle}%` }}
          />
        </div>
        <div>
          <p>
            <abbr className="no-underline" title="Height above ground">
              AGL
            </abbr>{' '}
            <span className={digits}>
              {instrumentHeight(Math.max(0, altitude))} <small>m</small>
            </span>
          </p>
          <p className={unsafe ? 'text-instrument' : ''}>
            <abbr className="no-underline" title="Vertical speed">
              V/S
            </abbr>{' '}
            <span className={unsafe ? 'text-lg font-bold' : digits}>
              {signedRate(verticalSpeed)} <small>m/s</small>
            </span>
          </p>
          <p className={unsafe ? 'font-bold text-instrument' : 'text-phosphor-dim'}>
            {unsafe ? '▼ ' : ''}Limit −{formatVerticalSpeed(descentLimit)} m/s
          </p>
        </div>
      </div>
      <div className="absolute left-1/2 top-[62%] flex -translate-x-1/2 flex-col items-center whitespace-nowrap">
        {course && (
          <div className="flight-projection relative flex items-center gap-2 px-2 py-1">
            <span className="max-w-[16vw] truncate">{course.name}</span>
            <span className="text-copy">{formatDistance(course.distance)}</span>
            {correction !== null && (
              <>
                <span>Course {formatBearing(course.bearing)}</span>
                <span className="text-copy">
                  {Math.abs(correction) <= 2
                    ? 'On course'
                    : `${correction < 0 ? 'Left' : 'Right'} ${Math.abs(correction)}°`}
                </span>
              </>
            )}
          </div>
        )}
        {showWeather && weather && wind && (
          <div className="flight-projection relative flex items-center gap-2 px-2 py-1">
            <span>
              {weatherLabel(weather)} / Vis {formatDistance(weather.visibility)}
            </span>
            <span className="flex items-center gap-1 border-l border-line pl-2">
              Wind
              {wind.speed >= 0.05 && (
                <svg
                  aria-hidden="true"
                  viewBox="-8 -8 16 16"
                  className="size-4 stroke-current"
                  style={{ rotate: `${wind.angle}deg` }}
                >
                  <path d="M0 7V-6M-5-1L0-6L5-1" strokeWidth="1.7" fill="none" />
                </svg>
              )}
              {wind.speed.toFixed(1)} m/s
            </span>
            <span className="border-l border-line pl-2">
              {wind.approach ? 'PAD XW' : 'XW'} {signedRate(wind.cross)} m/s
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
