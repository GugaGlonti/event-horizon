import { cargoLayouts } from '@/engine/stations/kits/cargo';
import { type ElevatorOptions, exits, kitLift } from '@/engine/stations/kits/elevators';
import { stationElevator } from '@/engine/stations/kits/stationElevators';
import { panelInput } from '@/features/realms/TestRealmPanel';

const dimensions = [
  ['floors', 'Floors', [2, 3, 4], ''],
  ['size', 'Cabin width', [4, 5, 6], ' m'],
  ['spacing', 'Floor spacing', [6, 8, 10], ' m'],
  ['seconds', 'Time per floor', [2, 3, 4, 5], ' s'],
  ['easing', 'Acceleration', [0, 0.5, 1], ''],
] as const;

export function ElevatorControls({
  name,
  options,
  change,
}: {
  name: string;
  options: ElevatorOptions;
  change: (next: ElevatorOptions) => void;
}) {
  const site = stationElevator(name);
  const lift = kitLift(name);
  return (
    <fieldset className="grid grid-cols-2 gap-3 border-t border-[#598880] pt-3">
      <label className={lift ? 'col-span-2' : undefined}>
        Start
        <select
          aria-label="Elevator start"
          className={panelInput}
          value={options.topStart ? 'Top landing' : 'Cabin'}
          onChange={(e) =>
            change({ ...options, topStart: e.currentTarget.value === 'Top landing' })
          }
        >
          <option>Cabin</option>
          <option>Top landing</option>
        </select>
      </label>
      {lift?.name === 'Cargo' && (
        <label className="col-span-2">
          Cargo layout
          <select
            aria-label="Cargo layout"
            className={panelInput}
            value={cargoLayouts[options.coldStorage ? 1 : 0]}
            onChange={(e) =>
              change({ ...options, coldStorage: e.currentTarget.value === cargoLayouts[1] })
            }
          >
            {cargoLayouts.map((layout) => (
              <option key={layout}>{layout}</option>
            ))}
          </select>
        </label>
      )}
      {!site && !lift && (
        <>
          <label>
            Upper exit
            <select
              aria-label="Upper exit"
              className={panelInput}
              value={options.exit}
              onChange={(e) =>
                change({ ...options, exit: exits[e.currentTarget.selectedIndex] ?? 'Opposite' })
              }
            >
              {exits.map((exit) => (
                <option key={exit}>{exit}</option>
              ))}
            </select>
          </label>
          {dimensions.map(([key, label, values, unit]) => (
            <label key={key}>
              {label}
              <select
                aria-label={label}
                className={panelInput}
                value={options[key]}
                onChange={(e) => change({ ...options, [key]: Number(e.currentTarget.value) })}
              >
                {values.map((value) => (
                  <option key={value} value={value}>
                    {key === 'easing' ? ['Linear', 'Gentle', 'Smooth'][value * 2] : value + unit}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </>
      )}
      {!lift && (
        <label>
          Operation
          <select
            aria-label="Operation"
            className={panelInput}
            value={options.automatic ? 'Auto' : 'Manual'}
            onChange={(e) => change({ ...options, automatic: e.currentTarget.value === 'Auto' })}
          >
            <option>Manual</option>
            <option>Auto</option>
          </select>
        </label>
      )}
      {lift && (
        <p className="col-span-2">
          {lift.drive.label} · {lift.drive.platform.width} × {lift.drive.platform.depth} m
          <br />
          {options.spacing} m rise · {options.seconds} s travel
        </p>
      )}
      {site && (
        <p className="col-span-2">
          {site.width} × {site.depth} m cabin · {options.spacing} m rise · {options.seconds} s
          travel
          <br />
          {site.exit} exit · {site.name === 'Solara Orbital' ? 'Split doors' : 'Vertical gates'}
        </p>
      )}
      <p className="col-span-2 text-[#ffce85]">
        {lift
          ? 'E · Call, ride or reverse the lift.'
          : options.automatic
            ? site
              ? `Automatic · ${site.schedule.dwell} s per stop including doors`
              : 'Automatic · 5 s at each floor'
            : `E · Call or ride one floor. Inside, press 1–${options.floors} to choose a floor.`}
      </p>
    </fieldset>
  );
}
