// Plan in berth-local metres. The level service spur replaces four segments
// of the landing disc. Leave a three metre opening to the hangar ramp.
export const discRadius = 20 / Math.sqrt(3);
export const discSegments = 24;
export type Edge = readonly [number, number, number, number];
export const platformEdge: Edge[] = [];
function point(i: number): [number, number] {
  const angle = (2 * Math.PI * i) / discSegments;
  return [discRadius * Math.cos(angle), discRadius * Math.sin(angle)];
}
for (let i = 0; i < discSegments - 4; i++) platformEdge.push([...point(i), ...point(i + 1)]);
platformEdge.push(
  [discRadius / 2, -10, 22, -10],
  [22, -10, 22, 0],
  [22, 0, 19.5, 0],
  [16.5, 0, discRadius, 0],
);
