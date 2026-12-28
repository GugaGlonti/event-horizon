export const banks = [-60, 0, 60];
export const liftDwell = 8,
  liftLeg = liftDwell + 8;
export const mantaLifts = Array.from({ length: 12 }, (_, i) => {
  const side = i < 6 ? -1 : 1;
  const index = Math.floor((i % 6) / 2);
  const bank = banks[index];
  if (bank === undefined) throw Error('Missing Manta bank');
  const direction = i % 2 ? -side : side;
  return {
    id: String(i + 1).padStart(2, '0'),
    side,
    bank,
    direction,
    z: bank + direction * 3.75,
    offset: (i % 2) * liftLeg + index * 5 + (side === 1 ? 3 : 0) - 5,
  };
});
export type MantaLift = (typeof mantaLifts)[number];
