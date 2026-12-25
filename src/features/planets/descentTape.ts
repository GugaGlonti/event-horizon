/** Preserve tenths near touchdown while keeping the high-speed readout compact. */
export function formatVerticalSpeed(speed: number) {
  const value = Math.abs(speed) < 0.05 ? 0 : speed;
  return value.toFixed(Math.abs(value) >= 100 ? 0 : 1);
}

export function landingAttitudeCue({ roll, pitch }: { roll: number; pitch: number }) {
  // Pitch first when the nose points steeply into or away from the surface.
  if (Math.abs(pitch) >= 70 || Math.abs(roll) < 5) {
    return {
      key: pitch < 0 ? '↑' : '↓',
      text: `Pitch ${pitch < 0 ? 'down' : 'up'} ${Math.round(Math.abs(pitch))}°`,
    };
  }
  return {
    key: roll < 0 ? '←' : '→',
    text: `Roll ${roll < 0 ? 'left' : 'right'} ${Math.round(Math.abs(roll))}°`,
  };
}

export function descentTape(verticalSpeed: number, descentLimit: number) {
  // Keep the live needle and the limit tick apart from the ends, including during overspeed.
  const range = Math.max(1, descentLimit * 1.5, Math.abs(verticalSpeed) * 1.1);
  return {
    needle: 50 - (verticalSpeed / range) * 50,
    limit: 50 + (descentLimit / range) * 50,
  };
}
