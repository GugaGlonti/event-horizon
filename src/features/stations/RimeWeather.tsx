import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { snowDeposit } from '@/engine/planetary/snow';
import { surfaceConditions } from '@/engine/planetary/surfaceConditions';
import { rime } from '@/engine/stations/rime';
import type { FlightSession } from '@/features/flight/FlightSession';

export function RimeWeather({ session }: { session: FlightSession }) {
  const world = session.renderWorld;
  const board = useMemo(() => {
    const body = world.definition.bodies.find((b) => b.id === 'rime');
    const site = world.definition.stations?.find((s) => s.id === rime.id)?.surfaceAnchor;
    if (!site || !body) return;
    const up = surfaceDirection(site.latitude, site.longitude);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 400;
    const c = canvas.getContext('2d');
    if (!c) return;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const refresh = () => {
      const w = weatherAt(body, world.time, up);
      const t = surfaceConditions(body, up, world);
      c.fillStyle = '#132832';
      c.fillRect(0, 0, 256, 400);
      c.strokeStyle = '#b78454';
      c.lineWidth = 7;
      c.strokeRect(4, 4, 248, 392);
      c.textAlign = 'center';
      c.fillStyle = '#ffdc92';
      c.font = 'bold 34px monospace';
      c.fillText('WEATHER', 128, 55);
      c.font = 'bold 48px monospace';
      c.fillText(`${Math.round(t.celsius)}°C`, 128, 139);
      c.font = 'bold 29px monospace';
      c.fillText(
        w.intensity > 0.025 ? w.kind.toUpperCase() : w.cloudCover > 0.6 ? 'CLOUDY' : 'FAIR',
        128,
        190,
      );
      c.strokeRect(22, 229, 212, 1);
      c.fillStyle = '#fbeece';
      c.font = 'bold 24px monospace';
      c.fillText(`WIND ${Math.round(Math.hypot(w.windEast, w.windNorth) * 3.6)} KM/H`, 128, 273);
      c.fillText(
        w.visibility < 1000
          ? `VIS ${Math.round(w.visibility)} M`
          : `VIS ${Math.round(w.visibility / 1000)} KM`,
        128,
        320,
      );
      const deposit = snowDeposit(body, world.time, up);
      c.fillText(`FRESH ${deposit.cm.toFixed(1)} CM`, 128, 367);
      map.needsUpdate = true;
    };
    refresh();
    return { refresh, map };
  }, [world]);
  const last = useRef(world.time);
  useFrame(() => {
    if (board && Math.abs(world.time - last.current) > 5) {
      board.refresh();
      last.current = world.time;
    }
  });
  useEffect(() => () => board?.map.dispose(), [board]);
  return board ? (
    <mesh position={[-38.98, 1.94, -78.744]}>
      <planeGeometry args={[1.04, 1.66]} />
      <meshBasicMaterial map={board.map} toneMapped={false} />
    </mesh>
  ) : null;
}
