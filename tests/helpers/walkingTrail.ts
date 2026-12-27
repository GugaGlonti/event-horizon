type Point = { x: number; y: number; z: number };

// Retrace the steps taken in a test. Keep the walker in the cabin until it
// reaches the recorded deck, even when both stops share the same doorway.
export function walkingTrail() {
  const steps: Point[] = [];
  return {
    record({ x, y, z }: Point) {
      const last = steps.at(-1);
      if (!last || Math.hypot(last.x - x, last.z - z) >= 1) steps.push({ x, y, z });
    },
    next(p: Point) {
      let step = steps.at(-1);
      while (step && Math.hypot(step.x - p.x, step.z - p.z) < 0.3) {
        if (Math.abs(step.y - p.y) > 1) return p;
        steps.pop();
        step = steps.at(-1);
      }
      return step;
    },
  };
}
