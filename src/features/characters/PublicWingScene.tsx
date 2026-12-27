import { useFrame } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Group } from 'three';
import {
  apronY,
  entrance,
  type PublicWing,
  wingFloor,
  wingWalls,
} from '@/engine/characters/publicWing';
import { createPanels, HangarPanels } from './HangarPanels';
import { Sign } from './Workshop';

const navy = '#1b2b3c',
  steel = '#526678',
  ivory = '#c4d6ce',
  copper = '#c76835',
  amber = '#ffbc52';
function colors(wing: PublicWing, reserve: boolean) {
  const industrial = wing.site === 'rime';
  return {
    paint: reserve ? '#412836' : industrial ? '#805037' : '#267773',
    accent: reserve ? '#ff6436' : industrial ? '#72caff' : '#68ffce',
    industrial,
  };
}

export function wingShell(wing: PublicWing, reserve: boolean) {
  const { panel, pieces } = createPanels();
  const { paint, accent } = colors(wing, reserve);
  for (const { center: c, half: h } of wingWalls)
    panel(c.x, c.y - apronY, c.z, h.x * 2, h.y * 2, h.z * 2, paint);
  panel(18, -0.1, wingFloor.z, wingFloor.width, 0.2, wingFloor.depth, navy);
  panel(18, 3.83, 37, 12.4, 0.2, 11.4, navy);
  panel(18, 3.05, 31.29, 11.9, 1.34, 0.24, navy);
  panel(18, 2.4, 30.94, 4.7, 0.2, 1.15, steel);
  panel(18, 2.28, 30.5, 4.3, 0.04, 0.15, accent, true);
  for (const side of [-1, 1]) {
    for (const dx of [1.65, 5.75]) {
      panel(18 + dx * side, 1.76, 31.27, 0.3, 3.52, 0.36, steel);
      panel(18 + dx * side, 1.36, 31.07, 0.1, 2.62, 0.04, accent, true);
    }
    const x = 18 + 3.7 * side;
    panel(x, 1.33, 31.36, 3.55, 1.54, 0.1, navy);
    for (let i = 0; i < 6; i++) panel(x, 0.78 + 0.21 * i, 31.29, 3.26, 0.088, 0.07, steel);
    for (let i = 0; i < 4; i++) {
      const z = 21.4 + i * 2.7;
      panel(18 + 5.38 * side, 0.36, z, 0.22, 0.72, 0.3, steel);
      panel(18 + 5.38 * side, 0.76, z, 0.26, 0.12, 0.34, accent, true);
      panel(18 + side * 1.21, 0.023, z, 0.09, 0.012, 2.52, amber, true);
    }
    for (const z of [22, 25, 28, 30])
      panel(18 + side * 0.21, 0.026, z, 0.55, 0.012, 0.086, accent, true, side * 0.62);
  }
  return pieces;
}

function details(wing: PublicWing, reserve: boolean) {
  const { panel, pieces } = createPanels();
  const { paint, accent, industrial } = colors(wing, reserve);
  const ceiling = reserve ? '#d64928' : '#bbebff';
  for (let i = 0; i < 5; i++) {
    const z = 32.4 + 2.25 * i;
    panel(18, 3.6, z, 11.9, 0.24, 0.32, steel);
    panel(18, 3.46, z, 6.8, 0.045, 0.22, ceiling, true);
    panel(18, 0.004, z, 12, 0.008, 0.025, steel);
    for (const side of [-1, 1]) {
      const x = 18 + 5.72 * side;
      panel(x, 1.8, z, 0.34, 3.6, 0.29, navy);
      panel(x - side * 0.19, 1.8, z, 0.048, 1.9, 0.09, accent, true);
    }
  }
  for (const side of [-1, 1]) {
    const x = 18 + side * 1.3;
    panel(x, 0.01, 35.42, 0.058, 0.012, 7.86, amber, true);
    panel(18 + side * 3.68, 1.32, 42.22, 3.7, 2.55, 0.22, steel);
    for (let i = 0; i < 5; i++)
      panel(18 + side * 3.68, 0.41 + i * 0.45, 42.09, 3.5, 0.4, 0.08, industrial ? navy : ivory);
  }
  for (const { center: c, half: h } of wing.equipment) {
    panel(c.x, h.y, c.z, h.x * 2, h.y * 2, h.z * 2, navy);
    for (let i = 0; i < 4; i++) {
      panel(
        c.x,
        h.y * 2 + 0.02,
        c.z + (i - 1.5) * h.z * 0.47,
        h.x * 1.96,
        0.06,
        h.z * 0.42,
        industrial ? copper : ivory,
      );
      panel(
        c.x,
        0.21 + i * 0.23,
        c.z - h.z - 0.02,
        h.x * 1.74,
        0.09,
        0.048,
        i === 3 ? accent : steel,
        i === 3,
      );
    }
  }
  const { center: c, half: h } = wing.front.body;
  panel(c.x, h.y, c.z, h.x * 2, h.y * 2, h.z * 2, paint);
  panel(18, 0.75, c.z, 4.15, 0.1, 1.25, industrial ? steel : ivory);
  panel(18, 0.48, c.z - 0.58, 3.84, 0.05, 0.04, accent, true);
  for (const x of [16.68, 19.32]) {
    panel(x, 1.05, 40, 0.94, 0.51, 0.12, navy);
    for (let i = 0; i < 12; i++) {
      const height = 0.1 + 0.24 * (0.5 + 0.5 * Math.sin(i * 1.7 + x));
      panel(
        x - 0.39 + i * 0.07,
        0.88 + height / 2,
        39.93,
        0.045,
        height,
        0.02,
        i === 8 ? amber : accent,
        true,
      );
    }
  }
  if (industrial) {
    // The pair of waveguides flank the listening desk. Keep their metal and
    // light strips in the two room batches, including the tuning scales.
    for (const sign of [-1, 1]) {
      const x = 18 + sign * 3.1;
      panel(x, 1.63, 41.84, 1.75, 2.88, 0.36, steel);
      panel(x, 1.64, 41.61, 1.46, 2.57, 0.19, navy);
      for (let i = 0; i < 8; i++) {
        const w = 1.04 + 0.29 * Math.sin((Math.PI * i) / 7);
        panel(x, 0.71 + 0.27 * i, 41.44, w, 0.15, 0.2, copper);
        panel(x, 0.8 + 0.27 * i, 41.46, w - 0.18, 0.038, 0.14, accent, true);
      }
      for (const dx of [-0.7, 0.7]) panel(x + dx, 1.63, 41.35, 0.076, 2.39, 0.09, ivory);
      panel(x, 2.8, 41.49, 0.55, 0.08, 0.17, amber, true);
      for (let i = 0; i < 6; i++)
        panel(18 + sign * (0.6 + i * 0.18), 0.23, 39.42, 0.115, 0.2, 0.05, i % 2 ? navy : amber);
    }
    // Receiver coils and their isolation rack.
    for (let i = 0; i < 9; i++) {
      panel(13.45, 1.68, 38 + i * 0.3, 1.18, 1.04, 0.19, steel);
      panel(13.45, 1.68, 37.97 + i * 0.3, 1.05, 1.12, 0.042, accent, true);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const px = 17.64 + 0.36 * i;
      panel(px, 0.89, 40.13, 0.29, 0.18, 0.41, ivory);
      panel(px, 0.89, 39.918, 0.067, 0.18, 0.014, paint);
    }
    for (const x of [14.2, 21.8]) {
      panel(x, 1.72, 42.048, 1.87, 1.76, 0.054, paint);
      panel(x, 1.72, 42, 1.35, 0.39, 0.13, accent, true);
      panel(x, 1.72, 42, 0.39, 1.35, 0.13, accent, true);
    }
  }
  if (wing.side.verb !== 'talk') {
    const { center: s, half: t } = wing.side.body;
    panel(s.x, t.y, s.z, t.x * 2, t.y * 2, t.z * 2, steel);
    panel(s.x - t.x, 0.81, s.z, 0.04, 0.68, 1.72, navy);
    for (let i = 0; i < 7; i++)
      panel(
        s.x - t.x - 0.032,
        0.8,
        s.z - 0.67 + 0.22 * i,
        0.042,
        0.41,
        0.12,
        i < 4 ? accent : amber,
        true,
      );
  }
  return pieces;
}

function Interior({
  wing,
  reserve,
  children,
}: {
  wing: PublicWing;
  reserve: boolean;
  children: ReactNode;
}) {
  const items = useMemo(() => details(wing, reserve), [wing, reserve]);
  useLayoutEffect(() => {
    wing.ready = true;
    return () => {
      wing.ready = false;
    };
  }, [wing]);
  return (
    <>
      <HangarPanels items={items} deck />
      <Sign
        title={wing.site === 'rime' ? 'SURVEY RELAY' : 'RECEPTION'}
        small={wing.name.toUpperCase()}
        at={[18, 1.91, 42.18]}
        color={amber}
        width={3.62}
        front
      />
      <Sign
        title={wing.site === 'rime' ? 'SOCKET' : wing.site === 'haven' ? 'SUPPLY' : 'POWER'}
        small="SERVICE  /  02"
        at={[23.46, 1.72, 36.8]}
        color={amber}
        width={2.25}
      />
      <Sign
        title="EXIT"
        small="APRON  /  SHIP"
        at={[18, 3, 31.61]}
        color={amber}
        width={2.7}
        yaw={0}
      />
      <group position-y={-apronY}>{children}</group>
    </>
  );
}

export function PublicWingScene({ wing, children }: { wing: PublicWing; children: ReactNode }) {
  const requested = useSyncExternalStore(wing.subscribe, wing.requested);
  const reserve = useSyncExternalStore(wing.subscribe, wing.emergency);
  const items = useMemo(
    () => (wing.site !== 'rime' ? null : wingShell(wing, reserve)),
    [wing, reserve],
  );
  const shutter = useRef<Group>(null);
  useFrame(() => {
    if (shutter.current) {
      shutter.current.position.y = wing.fraction * 3.7;
      shutter.current.scale.y = 1 - wing.fraction;
      shutter.current.visible = wing.fraction < 1;
    }
  });
  return (
    <group position-y={apronY}>
      {items && <HangarPanels items={items} deck />}
      <Sign
        title={wing.name.toUpperCase()}
        small={reserve ? 'RESERVE  /  AUTO DOOR' : 'ARRIVALS  /  AUTO DOOR'}
        at={[18, 3.08, 31.14]}
        color={reserve ? '#ff7841' : amber}
        width={3.38}
        front
      />
      <Sign
        title={wing.site === 'rime' ? 'RELAY' : 'CLINIC'}
        small={reserve ? 'RESERVE' : 'OPEN  /  01'}
        at={[14.24, 1.37, 31.23]}
        color={reserve ? '#ff7858' : amber}
        width={2.56}
        front
      />
      <group ref={shutter}>
        <mesh position={[18, 1.85, entrance]}>
          <boxGeometry args={[3.05, 3.7, 0.2]} />
          <meshStandardMaterial color={steel} />
        </mesh>
        <mesh position={[18, 0.19, entrance]}>
          <boxGeometry args={[2.98, 0.075, 0.215]} />
          <meshBasicMaterial color={amber} />
        </mesh>
      </group>
      {requested && (
        <Interior wing={wing} reserve={reserve}>
          {children}
        </Interior>
      )}
    </group>
  );
}
