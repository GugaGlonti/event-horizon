import { useMouseStore } from '@/stores/mouseStore';

const switches = [
  ['invert', 'Invert vertical movement'],
  ['smoothing', 'Smooth mouse movement'],
  ['toggle', 'Toggle aim instead of holding'],
  ['left', 'Start over left shoulder'],
  ['crosshair', 'Show crosshair while aiming'],
  ['chase', 'Mouse look in Chase'],
  ['returnChase', 'Recenter Chase after 2 seconds'],
] as const;

export function MouseSettings() {
  const settings = useMouseStore((s) => s.settings);
  const change = useMouseStore((s) => s.change);
  return (
    <section aria-label="Mouse" className="mb-6 max-w-6xl border-b border-line pb-5">
      <h4 className="mb-2 font-mono text-xs uppercase tracking-[.16em] text-phosphor">Mouse</h4>
      <p className="mb-4 text-sm text-phosphor-dim">
        Click the view to look around. Right-click on foot to aim, Q to swap shoulders. Press Alt to
        release the cursor or Home to recenter Chase.
      </p>
      <div className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {(['look', 'aim'] as const).map((id) => (
          <label key={id} className="flex items-center gap-3">
            {id === 'look' ? 'Look sensitivity' : 'Aim sensitivity'}
            <input
              type="range"
              min="10"
              max={id === 'look' ? 200 : 150}
              step="5"
              aria-label={id === 'look' ? 'Look sensitivity' : 'Aim sensitivity'}
              className="min-w-16 flex-1 accent-phosphor focus-visible:outline-2"
              value={settings[id]}
              onChange={(e) => change({ [id]: e.currentTarget.valueAsNumber })}
            />
            <span className="w-12 text-right font-mono text-instrument">{settings[id]}%</span>
          </label>
        ))}
        {switches.map(([id, label]) => (
          <label key={id} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-phosphor focus-visible:outline-2"
              checked={settings[id]}
              onChange={(e) => change({ [id]: e.currentTarget.checked })}
            />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}

export function GroundSettings() {
  const settings = useMouseStore((s) => s.settings);
  const change = useMouseStore((s) => s.change);
  return (
    <section aria-label="Ground Combat" className="mb-6 max-w-6xl border-b border-line pb-5">
      <h4 className="mb-2 font-mono text-xs uppercase tracking-[.16em] text-phosphor">
        Ground Combat
      </h4>
      <p className="mb-4 text-sm text-phosphor-dim">
        On foot, tap Tab to equip or stow. Hold Tab and move the mouse to choose. Press 1 for the
        pistol or R to reload.
      </p>
      <div className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {(
          [
            ['autoReload', 'Auto-reload when empty'],
            ['wheelSlow', 'Slow solo play to 20% in the wheel'],
            ['scopeToggle', 'Toggle scope instead of holding'],
            ['reducedFlash', 'Reduce flash intensity'],
            ['steady', 'Reduce scope sway'],
          ] as const
        ).map(([id, label]) => (
          <label key={id} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-phosphor focus-visible:outline-2"
              checked={settings[id]}
              onChange={(e) => change({ [id]: e.currentTarget.checked })}
            />
            {label}
          </label>
        ))}
        {(
          [
            ['wheelHold', 'Wheel hold duration', 100, 600, 25],
            ['blastShake', 'Blast shake', 0, 100, 5],
            ['wheelGain', 'Wheel sensitivity', 25, 200, 5],
            ['scopeGain', 'Scope sensitivity', 10, 150, 5],
            ['switchVolume', 'Weapon switching volume', 0, 100, 5],
          ] as const
        ).map(([id, label, min, max, step]) => (
          <label key={id} className="flex items-center gap-3">
            {label}
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              step={step}
              value={settings[id]}
              onChange={(e) => change({ [id]: e.currentTarget.valueAsNumber })}
              className="min-w-16 flex-1 accent-phosphor focus-visible:outline-2"
            />
            <span className="w-16 text-right font-mono text-instrument">
              {settings[id]}
              {id === 'wheelHold' ? ' ms' : '%'}
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}
