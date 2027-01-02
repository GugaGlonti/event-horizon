import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  SRGBColorSpace,
} from 'three';
import type { RangePlate, ShootingRange } from '@/engine/characters/groundTargets';
import { scorePanel } from '@/engine/stations/trainingFacility';

export function boardTexture(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, ctx: canvas.getContext('2d') };
}

function face(ctx: CanvasRenderingContext2D, plate: RangePlate) {
  ctx.fillStyle = '#efe7cd';
  ctx.fillRect(0, 0, 480, 608);
  for (const [i, radius] of [0.64, 0.51, 0.36, 0.22, 0.1].entries()) {
    ctx.beginPath();
    ctx.arc(240, 304, radius * 320, 0, Math.PI * 2);
    ctx.fillStyle = i === 4 ? '#df5527' : i % 2 ? '#efe7cd' : '#15262f';
    ctx.fill();
  }
  ctx.fillStyle = '#293e48';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`SOLARA    /    ${plate.id}`, 26, 42);
  ctx.fillText(`HP   ${plate.hp}`, 334, 580);
  for (const mark of plate.marks) {
    ctx.beginPath();
    ctx.arc(240 + mark.x * 320, 304 - mark.y * 320, 8, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffae32';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#101616';
    ctx.fill();
  }
}

function score(ctx: CanvasRenderingContext2D, plate: RangePlate) {
  const { shots, hits, attempts, damage } = plate;
  ctx.fillStyle = '#081921';
  ctx.fillRect(0, 0, 640, 304);
  ctx.fillStyle = '#ffbe56';
  ctx.fillRect(0, 0, 9, 304);
  ctx.font = 'bold 32px monospace';
  ctx.fillText(
    `LANE ${plate.id}   /   ${hits ? `${Math.round(plate.travel * 1000)} MS` : 'GROUP'}`,
    35,
    52,
  );
  ctx.fillStyle = '#a1ffdc';
  ctx.font = 'bold 50px monospace';
  ctx.fillText(
    `${hits} / ${attempts}   ${attempts ? `${((hits * 100) / attempts).toFixed(1)}%` : '—'}`,
    32,
    124,
    578,
  );
  ctx.font = '32px monospace';
  ctx.fillText('HITS / TRACES      ACCURACY', 35, 168);
  ctx.strokeStyle = '#7affa9';
  ctx.lineWidth = 5;
  ctx.beginPath();
  plate.recoil.forEach((value, i) => {
    ctx.lineTo(42 + i * 23, 222 - value * 22);
  });
  ctx.stroke();
  ctx.fillStyle = '#ffdf99';
  ctx.fillText(`KICK ↑   ${shots} SHOTS   ${damage.toFixed(0)} HP`, 35, 274, 570);
}

function Target({ plate, line, time }: { plate: RangePlate; line: number; time: () => number }) {
  const { center, half } = plate.body;
  const mount = useRef<Group>(null);
  const mat = useRef<MeshBasicMaterial>(null);
  const panel = useRef<Mesh>(null);
  const group = useMemo(
    () => ({
      face: boardTexture(480, 608),
      stats: plate.body.center.z < line || plate.kind === 'pattern' ? boardTexture(640, 304) : null,
      hits: -1,
      shots: -1,
      hp: -1,
      paintedAt: -Infinity,
    }),
    [line, plate],
  );
  useEffect(
    () => () => {
      group.face.texture.dispose();
      group.stats?.texture.dispose();
    },
    [group],
  );
  useFrame(() => {
    const now = time();
    const hit = group.hits !== plate.hits;
    const repaint = hit || group.hp !== plate.hp;
    const rescore = hit || group.shots !== plate.shots;
    // Merge fragments and bursts into the latest board state at 10 Hz. Hit
    // flashes and moving contacts still follow every frame.
    if ((repaint || rescore) && (now < group.paintedAt || now - group.paintedAt >= 0.1)) {
      group.paintedAt = now;
      group.hits = plate.hits;
      group.shots = plate.shots;
      group.hp = plate.hp;
      if (repaint && group.face.ctx) {
        face(group.face.ctx, plate);
        group.face.texture.needsUpdate = true;
      }
      if (rescore && group.stats?.ctx) {
        score(group.stats.ctx, plate);
        group.stats.texture.needsUpdate = true;
      }
    }
    if (mount.current) {
      mount.current.position.copy(center);
      mount.current.visible = plate.hp > 0;
    }
    const age = now - plate.hit;
    if (mat.current)
      mat.current.color.setHex(age < 0.15 ? (plate.hp === 100 ? 0xff7c51 : 0x79ffad) : 0xffffff);
    if (panel.current)
      panel.current.rotation.x = age < 0.45 ? Math.sin(33 * age) * Math.exp(-age * 8) * 0.065 : 0;
  });
  return (
    <>
      <group ref={mount}>
        {plate.kind !== 'plate' && (
          <mesh>
            <boxGeometry args={[half.x * 2, half.y * 2, half.z * 2]} />
            <meshStandardMaterial color={plate.kind === 'crate' ? '#bf622c' : '#233843'} />
          </mesh>
        )}
        <mesh ref={panel} position={[0, 0, half.z + 0.026]}>
          <planeGeometry args={[2 * half.x - 0.01, 2 * half.y - 0.01]} />
          <meshBasicMaterial ref={mat} map={group.face.texture} toneMapped={false} />
        </mesh>
      </group>
      {group.stats && (
        <mesh
          position={[
            center.x + (plate.kind === 'pattern' ? 0 : scorePanel.offset),
            plate.kind === 'pattern'
              ? center.y + half.y + 0.37
              : center.y - half.y - 0.12 + scorePanel.height,
            plate.kind === 'pattern' ? center.z + 0.25 : line - scorePanel.depth,
          ]}
        >
          <planeGeometry args={[1.28, 0.608]} />
          <meshBasicMaterial map={group.stats.texture} toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

export function RangeTargets({ range, time }: { range: ShootingRange; time: () => number }) {
  return (
    <>
      {range.armory &&
        [4, 8, 12, 16].map((m) => (
          <group key={m} position={[13, (range.armory?.y ?? 0) + 0.012, -23 - m]}>
            {[0.55, 1.2].map((r) => (
              <mesh key={r} rotation-x={-Math.PI / 2}>
                <ringGeometry args={[r - 0.06, r, 48]} />
                <meshBasicMaterial color={m === 16 ? '#ffbf57' : '#78dbc6'} />
              </mesh>
            ))}
            {[1.6, 1.76, 1.92, 2.08].slice(0, m / 4).map((x) => (
              <mesh key={x} position={[x, 0, 0]} rotation-x={-Math.PI / 2}>
                <planeGeometry args={[0.09, 0.4]} />
                <meshBasicMaterial color="#ffbf57" />
              </mesh>
            ))}
          </group>
        ))}
      {range.plates.map((plate) => (
        <Target key={plate.id} plate={plate} line={range.line} time={time} />
      ))}
    </>
  );
}
