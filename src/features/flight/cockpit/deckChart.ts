import type { NavigationContact } from '@/engine/navigation/contacts';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import {
  type ChartRoute,
  galaxyChartRoute,
  hyperspaceLaneProgress,
  traveledChartRoute,
} from '@/features/exploration/hyperspaceLane';
import { localChart } from '@/features/exploration/localChart';
import type { useExplorationStore } from '@/stores/explorationStore';

type Navigation = ReturnType<typeof useExplorationStore.getState>;

/** Owns only a projected route for this canvas. The chart and travel clock remain authoritative. */
export function deckChart(c: CanvasRenderingContext2D, ink: string) {
  let lane: ChartRoute | null = null;
  let from: StarSystemDefinition | undefined;
  let to: StarSystemDefinition | undefined;
  const amber = '#ffcb6d';
  function dot(x: number, y: number, r: number, color: string, outline = false) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (outline) {
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function ship(x: number, y: number, angle: number) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(-4, -3.6);
    c.lineTo(-2, 0);
    c.lineTo(-4, 3.6);
    c.closePath();
    c.strokeStyle = '#021019';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = '#fff';
    c.fill();
    c.restore();
  }
  function local(state: Navigation, contacts: readonly NavigationContact[], heading: number) {
    const { project, marker } = localChart(state.chart.bodies);
    const target = contacts.find((contact) => contact.id === state.navigation.targetId);
    const selected = target?.surface ? target.parentId : target?.id;
    const player = project(state.chart.ship);
    const radial = Math.max(1, Math.hypot(player[0] - 50, player[1] - 50) / 42);
    const px = (player[0] - 50) / radial,
      py = (player[1] - 50) / radial;
    for (const body of contacts) {
      if (body.surface) continue;
      const [x, y] = marker(body);
      const ox = x - 50,
        oy = y - 50;
      if (body.id === selected) {
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(ox, oy);
        c.strokeStyle = amber;
        c.stroke();
        dot(ox, oy, 7, amber, true);
      }
      dot(
        ox,
        oy,
        body.kind === 'star'
          ? 3.8
          : body.kind === 'rocky' || body.kind === 'gas-giant'
            ? 2.8
            : 1.55,
        body.kind === 'star' || body.kind === 'station' ? amber : ink,
      );
    }
    ship(px, py, ((heading - 90) * Math.PI) / 180);
  }
  function travel(state: Navigation, systems: readonly StarSystemDefinition[]) {
    const { jump } = state;
    const source = systems.find((s) => s.id === jump.sourceId);
    const destination = systems.find((s) => s.id === jump.destinationId);
    if (from !== source || to !== destination) {
      from = source;
      to = destination;
      lane = source && destination ? galaxyChartRoute(source, destination, systems) : null;
    }
    if (!lane) return;
    const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
    const { point, path, heading } = traveledChartRoute(lane, progress);
    const scale = 76 / lane.distance;
    c.scale(scale, scale);
    c.translate(-(lane.start.x + lane.end.x) / 2, -(lane.start.y + lane.end.y) / 2);
    c.lineWidth = 1.8 / scale;
    c.strokeStyle = amber;
    c.stroke(new Path2D(lane.path));
    c.strokeStyle = ink;
    c.stroke(new Path2D(path));
    dot(lane.start.x, lane.start.y, 3.5 / scale, ink);
    dot(lane.end.x, lane.end.y, 4 / scale, amber, true);
    c.translate(point.x, point.y);
    c.scale(1 / scale, 1 / scale);
    ship(0, 0, heading);
  }
  return (
    radius: number,
    state: Navigation,
    contacts: readonly NavigationContact[],
    heading: number,
    systems: readonly StarSystemDefinition[],
    transit: boolean,
  ) => {
    c.save();
    c.scale(radius / 50, radius / 50);
    c.lineWidth = 0.85;
    for (const r of [16, 32, 49]) dot(0, 0, r, `${ink}68`, true);
    c.fillStyle = `${ink}49`;
    c.fillRect(-49, -0.5, 98, 1);
    c.fillRect(-0.5, -49, 1, 98);
    c.lineWidth = 1.3;
    if (transit) travel(state, systems);
    else local(state, contacts, heading);
    c.restore();
  };
}
