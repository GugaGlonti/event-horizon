import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  type Mesh,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
  Vector4,
} from 'three';
import { surveyDeckY } from '@/engine/characters/deck';
import { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { useFixtureBank } from '@/engine/rendering/useFixtureBank';
import { useViewBatches } from '@/engine/rendering/useViewBatches';
import type { PelagosTerminal } from '@/engine/stations/pelagosTerminals';
import { serviceDepth, serviceLocations, serviceWidth } from '@/engine/stations/portServices';
import { suiteCeiling } from '@/features/characters/portParts';
import { TerminalGates } from '@/features/characters/TerminalGates';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { GridLighting } from '@/features/planets/rendering/CityLights';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { havenGeometry } from './havenGeometry';
import { conservatoryGlass } from './havenGlass';
import { portGeometry } from './heliosGeometry';
import { signCanvas } from './signCanvas';
import { litWindows, portFinish } from './terminalFinish';

export function portSigns(port: PelagosTerminal) {
  const canvas = signCanvas();
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to paint terminal signs');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const position: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function sign(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    left: number,
    top: number,
    width: number,
    height: number,
    face: 'front' | 'floor' | 'back' = 'front',
  ) {
    const start = position.length / 3;
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        const dx = (u - 0.5) * w,
          dy = (v - 0.5) * h;
        position.push(
          x + (face === 'back' ? -dx : dx),
          y + (face === 'floor' ? 0 : dy),
          z + (face === 'floor' ? -dy : 0),
        );
        uv.push((left + u * width) / canvas.width, 1 - (top + (1 - v) * height) / canvas.height);
      }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  ctx.fillStyle = '#ffdfab';
  ctx.font = 'bold 92px sans-serif';
  ctx.shadowBlur = port.site === 'haven' ? 4 : 10;
  ctx.shadowColor = '#ff9933';
  ctx.fillText(port.name.toUpperCase().split('').join(' '), 512, 69, 990);
  if (port.site === 'haven') {
    sign(0, 23.3, port.front + 8.22, 87, 7.8, 0, 0, 1024, 128);
    // Two gates leave the last third of the sign atlas for the wings.
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('CLINIC', 844, 205, 296);
    ctx.fillText('SUPPLY', 844, 321, 296);
    sign(port.clinic + 5, 18, -61.45, 25, 7.3, 684, 152, 320, 102);
    sign(port.supply, 17.4, -51.74, 30, 7.7, 684, 267, 320, 102);
  } else sign(0, 26, port.front + 9.85, 92, 8.6, 0, 0, 1024, 128);
  ctx.shadowBlur = 0;
  sign(0, 11.5, port.back + 0.5, 54, 5, 0, 0, 1024, 128);
  ctx.fillStyle = '#e7e5df';
  for (const [i, x] of port.padX.entries()) {
    ctx.font = 'italic 900 196px sans-serif';
    ctx.fillText(`0${i + 1}`, 160 + i * 336, 258, 300);
    sign(x, 2.29, 17, 19, 12, i * 336, 134, 320, 240, 'floor');
    ctx.font = 'bold 63px monospace';
    ctx.fillText(`GATE 0${i + 1}`, 160 + i * 336, 439, 304);
    sign(x + port.gate, 10.83, port.mouth - 0.63, 5.3, 1.6, i * 336, 382, 320, 122, 'back');
    sign(x + port.gate, 10.85, port.mouth + 0.67, 5.8, 1.9, i * 336, 382, 320, 122);
    sign(x + port.gate, 10.95, port.front - 0.5, 7, 2.32, i * 336, 382, 320, 122, 'back');
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (import.meta.env.DEV) geometry.userData.owner = 'TerminalScene/Wayfinding';
  return { texture, geometry };
}

function SecureGate({
  session,
  grid,
  index,
  port,
}: {
  session: FlightSession;
  index: number;
  grid: GridLighting;
  port: PelagosTerminal;
}) {
  const door = useRef<Mesh>(null);
  useFrame(() => {
    const site = session.visit?.station;
    if (door.current)
      door.current.visible = site?.site !== port.site || site.pad !== `pad-${index + 1}`;
  });
  return (
    <mesh
      ref={door}
      userData={{
        starCaster: 2,
        ...(import.meta.env.DEV ? { owner: `TerminalScene/Security screen#${index}` } : {}),
      }}
      position={[port.gate + (port.padX[index] ?? 0), 8.35, port.front]}
    >
      <boxGeometry args={[5.8, 3.5, 0.25]} />
      <meshStandardMaterial
        color="#526779"
        onBeforeCompile={(shader) => lightSurface(shader, grid.incident)}
      />
    </mesh>
  );
}

export function TerminalScene({
  port,
  session,
  z,
  grid,
}: {
  port: PelagosTerminal;
  session: FlightSession;
  z: number;
  grid: GridLighting;
}) {
  const { bank, batch } = useMemo(() => {
    const bank = new FixtureBank(port.site);
    const { x, sideX, z } = serviceLocations(port.site);
    const level = 8 + surveyDeckY;
    bank.enclosure = {
      bounds: new Vector4(port.halfWidth, level, port.back, port.front),
      top: level + 7.61,
      aperture: 0,
    };
    // Helios has continuous 6.4–6.6 m floors and 14.35–15.65 m ceiling
    // slabs in terminalSpans. Haven uses only the common foundation.
    const spans = port.site === 'helios';
    bank.solidDeck = {
      bounds: new Vector4(port.halfWidth, spans ? 6.5 : 6.3, port.back, port.front),
      ...(spans && {
        ceiling: new Vector4(port.halfWidth, 14.6, port.back + 0.8, port.front - 0.8),
      }),
      mesh: null,
    };
    bank.rooms = {
      centers: new Vector4(x, sideX, z, 0),
      size: new Vector4(level, serviceWidth / 2, serviceDepth, 1.6),
    };
    const { offsets, height, paint } = suiteCeiling;
    for (const center of [x, sideX]) {
      bank.add({
        id: `suite/${center}`,
        at: [center, level + height - 0.047, z + offsets[2]],
        strip: offsets[0] - offsets[2],
        paint,
        aim: [0, -1, 0],
        range: 9,
        output: 2.35,
      });
    }
    return { bank, batch: port.site === 'haven' ? havenGeometry(bank) : portGeometry(bank) };
  }, [port]);
  const signs = useMemo(() => portSigns(port), [port]);
  const point = useMemo(() => new Vector3(), []);
  const root = useRef<Group>(null),
    gates = useRef<Group>(null);
  useFixtureBank(bank, root);
  useViewBatches(root, batch);
  useEffect(() => {
    const meshes = [...Object.values(batch), signs.geometry];
    const bytes = meshes.reduce(
      (total, g) =>
        total +
        (g.index?.array.byteLength ?? 0) +
        Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0),
      0,
    );
    const release = reserveVisualBytes(
      bytes + Math.ceil((signs.texture.image.width * signs.texture.image.height * 16) / 3),
    );
    return () => {
      release?.();
      for (const g of meshes) g.dispose();
      signs.texture.dispose();
    };
  }, [batch, signs]);
  useFrame(({ camera, size }) => {
    if (!root.current || !gates.current || !(camera instanceof PerspectiveCamera)) return;
    const distance = root.current.getWorldPosition(point).distanceTo(camera.position);
    const focal = focalPixels(size.height, camera.projectionMatrix.elements[5]);
    const projected = projectedRadius(12, distance, focal);
    root.current.visible = projectedRadius(220, distance, focal) > 0.65;
    gates.current.visible = projected > (gates.current.visible ? 0.78 : 1);
    bank.supply = grid.supply.value;
    const wing = session.visit?.station?.wing;
    if (bank.rooms)
      bank.rooms.centers.w = wing?.site === port.site ? wing.fraction * wing.shutter.half.y * 2 : 0;
  });
  return (
    <group ref={root} name="lab:port" position={[0, 0, z]}>
      <mesh
        ref={(mesh) => {
          if (bank.solidDeck) bank.solidDeck.mesh = mesh;
        }}
        userData={{
          starCaster: 1,
          starShelter: [
            0,
            14,
            (port.front + port.back) / 2,
            port.halfWidth,
            14,
            (port.front - port.back) / 2,
          ],
        }}
      >
        <primitive attach="geometry" object={batch.structure} />
        <meshStandardMaterial
          vertexColors
          roughness={0.46}
          metalness={0.16}
          onBeforeCompile={(shader) => portFinish(shader, grid, port)}
        />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={batch.lighting} />
        <meshBasicMaterial
          onBeforeCompile={(shader) => litWindows(shader, grid)}
          vertexColors
          toneMapped={false}
        />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={batch.windows} />
        <meshBasicMaterial
          vertexColors
          side={DoubleSide}
          forceSinglePass
          transparent
          {...(port.site === 'haven' ? { onBeforeCompile: conservatoryGlass } : {})}
          opacity={0.3}
          depthWrite={false}
        />
      </mesh>
      <mesh>
        <primitive attach="geometry" object={signs.geometry} />
        <meshBasicMaterial map={signs.texture} alphaTest={0.23} toneMapped={false} />
      </mesh>
      <group ref={gates}>
        <TerminalGates
          supply={grid.supply}
          inspect={import.meta.env.DEV && session.realm.metadata.id === 'structure-lab'}
          port={port}
        />
        {port.padX.map((x, index) => (
          <SecureGate grid={grid} port={port} key={x} session={session} index={index} />
        ))}
      </group>
    </group>
  );
}
