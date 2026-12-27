import { useFrame } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Group } from 'three';
import type { PublicWing } from '@/engine/characters/publicWing';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { HangarPanels } from './HangarPanels';
import { portPart } from './portParts';
import { type SignPanel, Signs } from './Workshop';

function Staff({ wing, children }: { wing: PublicWing; children: ReactNode }) {
  useLayoutEffect(() => {
    wing.ready = true;
    return () => {
      wing.ready = false;
    };
  }, [wing]);
  return children;
}

export function PublicWingScene({ wing, children }: { wing: PublicWing; children: ReactNode }) {
  const requested = useSyncExternalStore(wing.subscribe, wing.requested);
  const reserve = useSyncExternalStore(wing.subscribe, wing.emergency);
  const shutter = useRef<Group>(null);
  const { x, z, sideX, frontZ, sideZ } = wing.location;
  const leaf = useMemo(() => portPart('Pressure leaf', wing.site), [wing.site]);
  const signs = useMemo(() => {
    const color = reserve ? '#ff6436' : '#ffce87';
    const panels: SignPanel[] = [];
    const sign = (title: string, small: string, u: number, h: number, v: number, width: number) =>
      panels.push({ title, small, color, at: [u, h, v], width, yaw: 0 });
    if (wing.site === 'rime') {
      sign('SURVEY RELAY', 'FIELD WORKSHOP', x, 2.77, frontZ + 0.03, 2.91);
      sign('SOCKET', 'MECHANIC', sideX, 2.5, frontZ + 0.04, 2.1);
    } else {
      sign(
        'CLINIC',
        reserve ? 'RESERVE  /  AUTO DOOR' : 'INTAKE  /  AUTO DOOR',
        x,
        3.38,
        z + 0.25,
        3.65,
      );
      sign(
        wing.site === 'haven' ? 'SUPPLY' : 'POWER',
        'EAST  /  SERVICES',
        sideX,
        3.38,
        z + 0.25,
        3.65,
      );
      sign('RECEPTION', wing.name.toUpperCase(), x, 2.11, frontZ - 2.62, 3.81);
      sign(
        wing.site === 'haven' ? 'DISPATCH' : 'GRID CONTROL',
        reserve ? 'RESERVE' : 'ONLINE',
        sideX,
        2.11,
        sideZ - 2.62,
        3.81,
      );
    }
    return panels;
  }, [wing, reserve, x, z, sideX, frontZ, sideZ]);
  useFrame(() => {
    if (shutter.current) {
      shutter.current.position.y = wing.fraction * wing.shutter.half.y * 2;
      shutter.current.scale.y = ((1 - wing.fraction) * wing.shutter.half.y) / 1.2;
      shutter.current.visible = wing.fraction < 1;
    }
  });
  return (
    <>
      <group position-y={surveyDeckY}>
        <Signs panels={signs} />
        <group ref={shutter} position={[x, 0, z]} scale-x={wing.shutter.half.x}>
          <HangarPanels items={leaf} deck />
        </group>
      </group>
      {requested && <Staff wing={wing}>{children}</Staff>}
    </>
  );
}
