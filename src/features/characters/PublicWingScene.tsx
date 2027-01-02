import { useFrame } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Group } from 'three';
import { surveyDeckY } from '@/engine/characters/deck';
import type { PublicWing } from '@/engine/characters/publicWing';
import { createPanels, HangarPanels } from './HangarPanels';
import { portPart } from './portParts';
import { type SignPanel, Signs } from './StationSigns';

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
  const { x, z, sideX, shopX, frontZ, sideZ } = wing.location;
  const displays = useMemo(() => {
    const { panel, pieces } = createPanels();
    for (const s of [-1, 1]) {
      const x = 4.5 * s;
      panel(x, 1.43, 0, 1.76, 1.3, 0.12, '#233348');
      panel(x, 2.1, 0, 1.8, 0.045, 0.25, '#ffc469', true);
      for (const y of [1.18, 1.69]) {
        panel(x - 0.18, y, 0.1, 0.47, 0.109, 0.082, '#b3c2c2');
        panel(x - 0.29, y - 0.097, 0.1, 0.094, 0.16, 0.09, '#708599');
        panel(x - 0.1, y, 0.15, 0.095, 0.024, 0.012, '#ffc469', true);
        if (s === 1) {
          panel(x + 0.29, y, 0.1, 0.51, 0.045, 0.065, '#99aabb');
          panel(x - 0.12, y + 0.08, 0.1, 0.04, 0.1, 0.05, '#768392');
          panel(x - 0.12, y + 0.14, 0.1, 0.32, 0.064, 0.071, '#bbc7ce');
        }
      }
    }
    return pieces;
  }, []);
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
      sign('GUN SHOP', 'PILOT EQUIPMENT', shopX, 3.38, z + 0.25, 3.65);
      sign('LOADOUT', 'HOLD TAB  /  SCROLL', shopX, 2.11, frontZ - 2.62, 3.81);
      sign('SIDEARMS', '01', shopX - 4.5, 2.48, z - 6.95, 1.81);
      sign('LONGARMS', '02', shopX + 4.5, 2.48, z - 6.95, 1.81);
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
  }, [wing, reserve, x, z, sideX, shopX, frontZ, sideZ]);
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
        {wing.shop && (
          <group position={[shopX, 0, z - 7]}>
            <HangarPanels items={displays} deck />
          </group>
        )}
        <group ref={shutter} position={[x, 0, z]} scale-x={wing.shutter.half.x}>
          <HangarPanels items={leaf} deck />
        </group>
      </group>
      {requested && <Staff wing={wing}>{children}</Staff>}
    </>
  );
}
