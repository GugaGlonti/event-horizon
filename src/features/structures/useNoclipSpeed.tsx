import { useState } from 'react';

export type NoclipSpeeds = { normal: number; fast: number };

// Keep the chosen multiplier across lab tabs, scaling it to the active scene.
export function useNoclipSpeed(destination: boolean, span: number) {
  const [multiplier, setMultiplier] = useState(0);
  const normal = destination ? 23 : 4;
  const automatic = destination ? 115 : span > 100 ? 42 : 13;
  const speeds = { normal, fast: multiplier ? normal * multiplier : automatic };
  const selector = (
    <label className="mx-2 flex shrink-0 items-center gap-2 text-[.9em] uppercase tracking-wider text-[#9dd5c4]">
      Shift speed
      <select
        className="cursor-pointer border-b border-[#598880] bg-[#091f28] px-2 py-1.5 text-[#ffc053] tabular-nums focus-visible:outline-2 focus-visible:outline-focus"
        value={multiplier}
        onChange={(event) => {
          setMultiplier(Number(event.currentTarget.value));
          event.currentTarget.blur();
        }}
      >
        <option value={0}>Auto · {automatic} m/s</option>
        {[2, 5, 10, 25, 50].map((factor) => (
          <option key={factor} value={factor}>
            {factor}× · {normal * factor} m/s
          </option>
        ))}
      </select>
    </label>
  );
  return { speeds, selector };
}
