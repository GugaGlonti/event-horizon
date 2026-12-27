export function FpsReadout({ fps }: { fps: number | undefined }) {
  return (
    <dl
      aria-label="Rendering performance"
      className="pointer-events-none fixed top-0 left-4 z-20 flex items-baseline gap-1.5 border-x border-b border-line bg-space/90 px-2 font-mono text-[11px] leading-[15px] tracking-wider text-phosphor"
    >
      <dt className="order-last text-phosphor-dim">
        <abbr title="Frames per second" className="no-underline">
          FPS
        </abbr>
      </dt>
      <dd className="min-w-6 text-right tabular-nums">{fps?.toFixed(0) ?? '—'}</dd>
    </dl>
  );
}
