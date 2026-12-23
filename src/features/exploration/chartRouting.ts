export type ChartPoint = { x: number; y: number };

type ChartObstacle = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
type RouteNode = {
  point: ChartPoint;
  cost: number;
  visited: boolean;
  previous: RouteNode | null;
};

// Leave room for the map's system glyphs and their labels, with extra room to round corners.
export const chartCornerRadius = 20;
const symbolHalfWidth = 56;
const symbolTop = 48;
const symbolBottom = 72;

function crossesObstacle(start: ChartPoint, end: ChartPoint, obstacle: ChartObstacle) {
  let enter = 0;
  let exit = 1;
  for (const [from, to, min, max] of [
    [start.x, end.x, obstacle.left, obstacle.right],
    [start.y, end.y, obstacle.top, obstacle.bottom],
  ] as const) {
    const delta = to - from;
    if (delta === 0) {
      if (from <= min || from >= max) return false;
      continue;
    }
    const a = (min - from) / delta;
    const b = (max - from) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (exit - enter <= 1e-9) return false;
  }
  return true;
}

/** Shortest clear polyline on the map. A shortest detour bends at obstacle corners. */
export function shortestChartPath(
  start: ChartPoint,
  end: ChartPoint,
  systems: readonly ChartPoint[],
) {
  const obstacles = systems.map(({ x, y }) => ({
    left: x - symbolHalfWidth - chartCornerRadius,
    right: x + symbolHalfWidth + chartCornerRadius,
    top: y - symbolTop - chartCornerRadius,
    bottom: y + symbolBottom + chartCornerRadius,
  }));
  const clear = (from: ChartPoint, to: ChartPoint) =>
    !obstacles.some((obstacle) => crossesObstacle(from, to, obstacle));
  if (clear(start, end)) return [start, end];

  const origin: RouteNode = { point: start, cost: 0, visited: false, previous: null };
  const goal: RouteNode = { point: end, cost: Infinity, visited: false, previous: null };
  const corners = obstacles.flatMap(({ left, top, right, bottom }) => [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ]);
  const nodes: RouteNode[] = [
    origin,
    goal,
    ...corners.map((point) => ({ point, cost: Infinity, visited: false, previous: null })),
  ];
  while (!goal.visited) {
    let nearest: RouteNode | null = null;
    for (const node of nodes) {
      if (!node.visited && node.cost < (nearest?.cost ?? Infinity)) nearest = node;
    }
    if (!nearest) return null;
    nearest.visited = true;
    if (nearest === goal) break;
    for (const node of nodes) {
      if (node.visited) continue;
      const cost =
        nearest.cost + Math.hypot(node.point.x - nearest.point.x, node.point.y - nearest.point.y);
      if (cost < node.cost && clear(nearest.point, node.point)) {
        node.cost = cost;
        node.previous = nearest;
      }
    }
  }

  const path = [end];
  for (let node = goal.previous; node; node = node.previous) path.push(node.point);
  return path.reverse();
}
