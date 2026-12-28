import { type ReactNode, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { type Appearance, options, saveAppearance } from './pilotAppearance';

export function Wardrobe({
  look,
  change,
  preview,
  done,
  save,
  counter,
}: {
  look: Appearance;
  change: (look: Appearance) => void;
  preview: (seated: boolean) => void;
  counter?: (field: keyof typeof options, value: string) => ReactNode;
  save?: (value: Appearance) => boolean;
  done: (save: boolean) => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <section className="space-y-3">
      <h2 className="text-lg tracking-widest text-instrument">Pilot fitting</h2>
      <div className="grid grid-cols-2 gap-1">
        <InstrumentButton onClick={() => preview(false)}>Standing</InstrumentButton>
        <InstrumentButton onClick={() => preview(true)}>Seated</InstrumentButton>
      </div>
      {(Object.keys(options) as (keyof typeof options)[]).map((field) => (
        <div key={field} className="flex items-center gap-1">
          <label className="flex min-w-0 flex-1 items-center justify-between gap-1 capitalize">
            {field === 'badge' ? 'Insignia' : field}
            <select
              value={look[field]}
              className="h-9 min-w-0 w-28 border border-line bg-space px-2 focus-visible:outline-2 focus-visible:outline-focus"
              onChange={(e) => change({ ...look, [field]: e.target.value })}
            >
              {options[field].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {counter?.(field, look[field])}
        </div>
      ))}
      <p className="text-xs text-phosphor-dim">
        {save ? 'Saved with your offline fleet.' : 'Saved in this tab for all lab flights.'} Your
        radio portrait stays separate.
      </p>
      {failed && (
        <p role="alert" className="text-instrument">
          Tab storage unavailable. Allow storage to save this fitting.
        </p>
      )}
      <div className="flex gap-2">
        <InstrumentButton
          primary
          onClick={() => ((save ?? saveAppearance)(look) ? done(true) : setFailed(true))}
        >
          {save ? 'Save fitting' : 'Save pilot'}
        </InstrumentButton>
        <InstrumentButton onClick={() => done(false)}>Cancel</InstrumentButton>
      </div>
    </section>
  );
}
