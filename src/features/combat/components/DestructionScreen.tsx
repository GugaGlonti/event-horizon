import { InstrumentButton } from '@/components/ui/InstrumentButton';
import './destructionScreen.css';

interface Recovery {
  name: string;
  cost: number;
  credits: number;
  pending: boolean;
  message: string;
}

export function DestructionScreen({
  kills,
  onRespawn,
  recovery,
}: {
  kills: number;
  onRespawn: () => void;
  recovery?: Recovery | undefined;
}) {
  return (
    <section
      role="dialog"
      aria-labelledby="destruction-title"
      aria-describedby="destruction-summary"
      className="pointer-events-auto absolute inset-0 z-30 grid place-content-center overflow-hidden px-6 py-8 text-center font-mono"
    >
      <div aria-hidden="true" className="destruction-veil absolute inset-0" />
      <div className="relative w-[min(48rem,calc(100vw-3rem))]">
        <p className="mx-auto mb-3 flex max-w-lg flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2 text-[11px] tracking-[0.16em] text-instrument uppercase">
          <span>Flight recorder</span>
          <span aria-hidden="true" className="h-px w-8 bg-instrument/45" />
          <span>{recovery?.name ?? 'Kestrel'} / Signal lost</span>
        </p>
        <div className="destruction-band relative py-4 sm:py-6">
          <h2
            id="destruction-title"
            className="destruction-title font-sans text-[clamp(2.5rem,9vw,7rem)] leading-none font-semibold tracking-tight"
          >
            DESTROYED
          </h2>
        </div>
        <div id="destruction-summary" className="mx-auto mt-5 max-w-sm">
          <p className="text-xs tracking-[0.14em] text-combat uppercase">
            {kills} {kills === 1 ? 'contact' : 'contacts'} destroyed
          </p>
          <p className="mt-2 font-sans text-base leading-relaxed text-copy">
            {recovery
              ? recovery.credits >= recovery.cost
                ? `Recover your spacecraft and installed equipment for ${recovery.cost.toLocaleString('en-US')} CR.`
                : 'Emergency recovery keeps your spacecraft and equipment, with limited fuel and ammunition.'
              : 'Respawn at a safe arrival in this system with full shields, hull and three seconds of protection.'}
          </p>
        </div>
        {recovery?.message && (
          <p role="status" className="mt-2 text-sm text-instrument">
            {recovery.message}
          </p>
        )}
        <InstrumentButton
          primary
          disabled={recovery?.pending}
          onClick={onRespawn}
          className="mt-6 min-w-44"
          autoFocus
        >
          {recovery ? 'Recover spacecraft' : 'Respawn'}
        </InstrumentButton>
      </div>
    </section>
  );
}
