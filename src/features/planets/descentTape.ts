export function descentTape(verticalSpeed: number, descentLimit: number) {
  // Keep the live needle and the limit tick apart from the ends, including during overspeed.
  const range = Math.max(1, descentLimit * 1.5, Math.abs(verticalSpeed) * 1.1);
  return {
    needle: 50 - (verticalSpeed / range) * 50,
    limit: 50 + (descentLimit / range) * 50,
  };
}
