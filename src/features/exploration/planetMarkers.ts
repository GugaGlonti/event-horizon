import { type PerspectiveCamera, Vector3 } from 'three';
import { type NavigationContact, navigationContacts } from '@/engine/navigation/contacts';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';

type MarkerEdge = 'left' | 'right' | 'top' | 'bottom';
type MarkerRole = 'selected' | 'suggested' | 'nearby';

export interface NavigationMarker {
  id: string;
  name: string;
  surfaceDistance: number;
  x: number;
  y: number;
  angle: number;
  behind: boolean;
  edge: MarkerEdge | null;
  role: MarkerRole;
}

export const PLANET_MARKER_SIZE = { width: 152, height: 56, gap: 10 } as const;
export const MARKER_EDGE_INSET = { x: 26, y: 62 } as const;
export const LAUNCH_WAYPOINT_MARKER_ID = 'departure:launch-waypoint';
const waypointContacts = [
  { id: LAUNCH_WAYPOINT_MARKER_ID, name: 'Launch waypoint', radius: 0, kind: 'waypoint' },
] as const;

interface Viewport {
  readonly width: number;
  readonly height: number;
}

interface PlanetMarkerConfig {
  readonly range: number;
  readonly limit: number;
}

interface MarkerSelection {
  readonly selectedId: string | null;
  readonly suggestedId: string | null;
  readonly showNearby: boolean;
  readonly impactPoint?: Readonly<{ x: number; y: number }> | null;
  readonly instrumentInset?: number;
  readonly beaconMinRange?: number;
  readonly beacons?:
    | readonly {
        readonly id: string;
        readonly name: string;
        readonly position: Position3;
      }[]
    | undefined;
  readonly waypoint?: { readonly position: Position3; readonly role: MarkerRole };
}

const nearbyOnly: MarkerSelection = { selectedId: null, suggestedId: null, showNearby: true };
const priority = { selected: 0, suggested: 1, nearby: 2 } as const;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Projects navigation cues through the active camera and reuses the result buffers each frame. */
export class PlanetMarkerProjector {
  private readonly viewPosition = new Vector3();
  private readonly waypointPosition = new Vector3();
  private readonly candidatePool: NavigationMarker[] = [];
  private readonly candidates: NavigationMarker[] = [];
  private readonly markers: NavigationMarker[] = [];
  private definition: StarSystemDefinition | null = null;
  private contacts: NavigationContact[] = [];
  private readonly config: PlanetMarkerConfig;

  constructor(config: PlanetMarkerConfig) {
    this.config = config;
  }

  /** Read after the camera update and consume before the next sample. */
  sample(
    world: SystemRuntime,
    ship: Readonly<Vector3>,
    camera: Readonly<PerspectiveCamera>,
    origin: { readonly x: number; readonly y: number; readonly z: number },
    viewport: Viewport,
    selection = nearbyOnly,
  ): readonly Readonly<NavigationMarker>[] {
    const { candidates, markers } = this;
    candidates.length = 0;
    markers.length = 0;
    const waypoint = selection.waypoint;
    const { width, height } = viewport;
    const centreX = width / 2;
    const centreY = height / 2;
    const sideInset = waypoint ? 34 : MARKER_EDGE_INSET.x;
    const edgeWidth = centreX - sideInset;
    const upperEdge = MARKER_EDGE_INSET.y;
    const lowerEdge = height - Math.max(MARKER_EDGE_INSET.y, (selection.instrumentInset ?? 0) + 22);
    const labelHalfWidth = PLANET_MARKER_SIZE.width / 2;
    const labelHalfHeight = PLANET_MARKER_SIZE.height / 2;
    if (
      !Number.isFinite(width + height) ||
      edgeWidth <= labelHalfWidth ||
      centreY - upperEdge <= labelHalfHeight ||
      lowerEdge - centreY <= labelHalfHeight
    )
      return markers;

    if (!waypoint && this.definition !== world.definition) {
      this.contacts = navigationContacts(world.definition);
      this.definition = world.definition;
    }
    const projection = camera.projectionMatrix.elements;
    for (const contact of waypoint ? waypointContacts : (selection.beacons ?? this.contacts)) {
      const { id, name } = contact;
      const beacon = 'position' in contact;
      const radius = beacon ? 0 : contact.radius;
      const role =
        waypoint?.role ??
        (id === selection.selectedId
          ? 'selected'
          : id === selection.suggestedId
            ? 'suggested'
            : 'nearby');
      if (
        !waypoint &&
        !beacon &&
        role === 'nearby' &&
        (!selection.showNearby || (contact.kind !== 'rocky' && contact.kind !== 'gas-giant'))
      )
        continue;
      const position = waypoint
        ? this.waypointPosition.fromArray(waypoint.position)
        : beacon
          ? this.waypointPosition.fromArray(contact.position)
          : world.positions.get(id);
      if (!position) continue;
      const surfaceDistance = Math.max(0, ship.distanceTo(position) - radius);
      // Bearings give way to the reticle and individual ships at close range.
      if (beacon && surfaceDistance < (selection.beaconMinRange ?? 0)) continue;
      if (!waypoint && role === 'nearby' && surfaceDistance > this.config.range) continue;

      this.viewPosition.copy(position).sub(origin).applyMatrix4(camera.matrixWorldInverse);
      const { x, y, z } = this.viewPosition;
      const behind = z >= 0;
      const dx = x * (projection[0] ?? 1) * centreX;
      let dy = -y * (projection[5] ?? 1) * centreY;
      if (behind && dx === 0 && dy === 0) dy = 1;
      const offScreen =
        behind ||
        Math.abs(dx) > -z * centreX ||
        dy < z * centreY ||
        dy > -z * (selection.instrumentInset ? lowerEdge - centreY : centreY);
      if (!waypoint && !beacon && role === 'nearby' && !offScreen) continue;

      const horizontal = Math.abs(dx) / edgeWidth;
      const vertical = Math.abs(dy) / (dy < 0 ? centreY - upperEdge : lowerEdge - centreY);
      const edge = offScreen
        ? horizontal > vertical
          ? dx < 0
            ? 'left'
            : 'right'
          : dy < 0
            ? 'top'
            : 'bottom'
        : null;
      // The unmirrored bearing points toward the turn for contacts behind the camera.
      const scale = offScreen ? Math.max(horizontal, vertical) : -z;
      const screenX = centreX + dx / scale;
      const screenY = centreY + dy / scale;
      const impact = selection.impactPoint;
      if (
        role === 'suggested' &&
        !offScreen &&
        impact &&
        Math.abs(screenX - impact.x) < 40 &&
        Math.abs(screenY - impact.y) < 40
      )
        continue;
      const index = candidates.length;
      this.candidatePool[index] ??= {
        id: '',
        name: '',
        surfaceDistance: 0,
        x: 0,
        y: 0,
        angle: 0,
        behind: false,
        edge: null,
        role: 'nearby',
      };
      const candidate = this.candidatePool[index];
      candidate.id = id;
      candidate.name = name;
      candidate.surfaceDistance = surfaceDistance;
      candidate.x = screenX;
      candidate.y = screenY;
      candidate.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      candidate.behind = behind;
      candidate.edge = edge;
      candidate.role = role;
      candidates.push(candidate);
    }

    candidates.sort(
      (a, b) =>
        priority[a.role] - priority[b.role] ||
        a.surfaceDistance - b.surfaceDistance ||
        a.id.localeCompare(b.id),
    );
    let nearbyCount = 0;
    for (const candidate of candidates) {
      if (
        !waypoint &&
        !selection.beacons &&
        candidate.role === 'nearby' &&
        nearbyCount >= this.config.limit
      )
        break;
      const { x, y, edge } = candidate;
      const vertical = edge === 'left' || edge === 'right';
      const spacing =
        (vertical ? PLANET_MARKER_SIZE.height : PLANET_MARKER_SIZE.width) + PLANET_MARKER_SIZE.gap;
      const attempts = edge ? markers.length * 2 + 1 : 1;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const offset = Math.ceil(attempt / 2) * (attempt % 2 === 0 ? 1 : -1) * spacing;
        const nextX =
          edge && !vertical
            ? clamp(x + offset, sideInset + labelHalfWidth, width - sideInset - labelHalfWidth)
            : x;
        const nextY = vertical
          ? clamp(y + offset, upperEdge + labelHalfHeight, lowerEdge - labelHalfHeight)
          : y;
        if (
          markers.some(
            (other) =>
              Math.abs(nextX - other.x) < PLANET_MARKER_SIZE.width + PLANET_MARKER_SIZE.gap &&
              Math.abs(nextY - other.y) < PLANET_MARKER_SIZE.height + PLANET_MARKER_SIZE.gap,
          )
        )
          continue;
        candidate.x = nextX;
        candidate.y = nextY;
        markers.push(candidate);
        if (candidate.role === 'nearby') nearbyCount++;
        break;
      }
    }
    return markers;
  }
}
