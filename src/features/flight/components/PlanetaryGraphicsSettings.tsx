import { InstrumentButton } from '@/components/ui/InstrumentButton';
import {
  type GraphicsOptions,
  graphicsControls,
  graphicsRatios,
  qualityLevels,
} from '@/features/planets/rendering/celestialQuality';
import { useSceneStore } from '@/stores/sceneStore';

const presets = ['low', 'medium', 'high', 'ultra', 'custom', 'adaptive'] as const;
const labels = ['Low', 'Medium', 'High', 'Ultra'] as const;
const selectClass =
  'min-h-9 border border-line bg-console px-3 py-1.5 text-sm text-copy focus-visible:outline-2 focus-visible:outline-focus';

export function PlanetaryGraphicsSettings() {
  const quality = useSceneStore((state) => state.celestialQuality);
  const adaptive = useSceneStore((state) => state.adaptiveLevel);
  const custom = useSceneStore((state) => state.customGraphics);
  const scanlines = useSceneStore((state) => state.scanlines);

  return (
    <div className="grid max-w-5xl gap-5">
      <div className="flex max-w-3xl flex-col gap-2">
        <label className="flex items-center justify-between gap-4 text-sm">
          Planetary detail
          <select
            value={quality}
            onChange={(event) => {
              const value = presets.find((preset) => preset === event.currentTarget.value);
              if (value) useSceneStore.getState().setCelestialQuality(value);
            }}
            className={selectClass}
          >
            {presets.map((preset) => (
              <option className="capitalize" key={preset} value={preset}>
                {preset.charAt(0).toUpperCase() + preset.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <InstrumentButton
          variant="toggle"
          aria-pressed={scanlines}
          onClick={useSceneStore.getState().toggleScanlines}
        >
          Scanlines {scanlines ? 'on' : 'off'}
        </InstrumentButton>
        {quality === 'adaptive' && (
          <p className="self-center text-xs text-phosphor-dim">{labels[adaptive]} active</p>
        )}
      </div>
      {quality === 'custom' && (
        <div className="grid grid-cols-2 gap-4 min-[1000px]:grid-cols-3 min-[1500px]:grid-cols-4">
          {(Object.keys(graphicsControls) as (keyof GraphicsOptions)[]).map((key) => (
            <label key={key} className="grid gap-1.5 text-[13px] text-phosphor-dim">
              {graphicsControls[key]}
              <select
                className={selectClass}
                value={custom[key]}
                onChange={(event) => {
                  const level = qualityLevels.find(
                    (option) => String(option) === event.currentTarget.value,
                  );
                  if (level !== undefined) useSceneStore.getState().setGraphicsOption(key, level);
                }}
              >
                {qualityLevels.map((level) => (
                  <option key={level} value={level}>
                    {key === 'resolution'
                      ? `${Math.round(graphicsRatios[level] * 100)}%`
                      : labels[level]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
