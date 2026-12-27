export function CapitalName({ name }: { name: string }) {
  return (
    <span>
      <span
        aria-hidden="true"
        className="inline-block w-4 text-center align-[-0.13em] text-[2em] leading-[0] text-[#ffd34e]"
      >
        ★
      </span>
      &nbsp;{name}
    </span>
  );
}
