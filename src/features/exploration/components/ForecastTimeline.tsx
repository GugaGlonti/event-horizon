import { InstrumentButton } from '@/components/ui/InstrumentButton';

export const forecastStops = [0, 1, 3, 5, 10] as const;

export function ForecastTimeline({
  minutes,
  onChange,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  return (
    <fieldset className="relative grid min-w-0 grid-cols-5 gap-1 pb-1 before:absolute before:inset-x-2 before:top-1/2 before:h-px before:bg-line">
      <legend className="sr-only">Forecast time in minutes</legend>
      {forecastStops.map((step) => (
        <InstrumentButton
          key={step}
          className="relative min-h-7! px-0! py-1! tracking-normal!"
          aria-pressed={minutes === step}
          aria-label={step ? `Forecast in ${step} minute${step === 1 ? '' : 's'}` : 'Live weather'}
          onClick={() => onChange(step)}
        >
          {step ? `+${step} min` : 'Live'}
        </InstrumentButton>
      ))}
    </fieldset>
  );
}
