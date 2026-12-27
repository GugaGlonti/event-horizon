import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  CanvasTexture,
  type Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { type TransitLine, transitLine } from '@/engine/planetary/urbanTransit';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import type { FlightSession } from '@/features/flight/FlightSession';
import { transitArchitecture } from './urbanTransitGeometry';
import { disposeTransit, sides } from './urbanTransitParts';
import { skywayTraffic } from './urbanTransitSkyway';
import { transitFleet } from './urbanTransitVehicles';

function routeBoards(line: TransitLine, root: Group, car: Group) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Transit signage canvas unavailable');
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new MeshBasicMaterial({ map, toneMapped: false });
  const title = line.name.toUpperCase();
  const stations = [
    line.site === 'haven'
      ? 'HAVEN QUAY'
      : line.site === 'helios'
        ? 'HELIOS CENTRAL'
        : 'RIME SURVEY',
    'NORTH GARDENS',
  ];
  for (const [i, name] of [...stations, title].entries()) {
    const y = 128 * i;
    c.fillStyle = '#102d32';
    c.fillRect(0, y, 1024, 128);
    c.fillStyle = '#ef9957';
    c.fillRect(4, y + 4, 141, 120);
    c.fillStyle = '#1b2b30';
    c.font = '900 72px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(i === 2 ? '16' : i === 1 ? 'B' : 'A', 74, y + 69);
    c.fillStyle = '#ffe2ab';
    c.font = i === 2 ? 'bold 76px sans-serif' : 'bold 62px sans-serif';
    c.fillText(name, 584, y + (i === 2 ? 69 : 47), 815);
    if (i !== 2) {
      c.font = 'bold 34px sans-serif';
      c.fillStyle = '#edb36f';
      c.fillText(
        i === 0 ? 'STREET   /   TO NORTH GARDENS' : 'TO HIGH STREET   /   A',
        584,
        y + 101,
        801,
      );
    }
  }
  function plate(row: number, x: number, y: number, z: number, w: number, h: number, turn: number) {
    const g = new PlaneGeometry(w, h).rotateY(turn).translate(x, y, z);
    const uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setY(j, (2 - row + uv.getY(j) * 0.966 + 0.017) / 3);
    return g;
  }
  for (const [i, z] of [line.a, line.b].entries()) {
    const panel = new Mesh(
      plate(i, line.x + 2.921, line.y + 3.073, z, 5.818, 0.637, Math.PI / 2),
      mat,
    );
    panel.userData.owner = `urban/Transit shelter#${i === 0 ? 'south' : 'north'}`;
    root.add(panel);
  }
  const placards = sides.map((s) => plate(2, s * 2.365, 2.788, 0, 3.126, 0.345, (s * Math.PI) / 2));
  car.add(new Mesh(mergeGeometries(placards), mat));
  for (const g of placards) g.dispose();
}

export function UrbanTransit({
  city,
  session,
}: {
  city: SettlementDefinition;
  session: FlightSession;
}) {
  const line = useMemo(() => transitLine(city), [city]);
  const model = useMemo(() => {
    if (!line) return;
    const root = transitArchitecture(city);
    const fleet = transitFleet(line);
    root.add(fleet.root);
    routeBoards(line, root, fleet.car);
    const express = line.site === 'helios' ? skywayTraffic(city.radius * 0.64, line.period) : null;
    if (express) root.add(express.group);
    return { root, step: fleet.step, express, pos: new Vector3() };
  }, [city, line]);
  useEffect(
    () => () => {
      if (model) disposeTransit(model.root);
    },
    [model],
  );
  useFrame(({ camera, size }) => {
    if (!model || !line) return;
    const { root, pos } = model;
    pos.copy(camera.position);
    root.worldToLocal(pos);
    const dz = Math.max(0, line.b - pos.z, pos.z - line.a);
    const distance = Math.hypot(pos.x - line.x, pos.y - line.y, dz);
    const px = projectedRadius(
      5,
      distance,
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    root.visible = px > (root.visible ? 0.51 : 0.71);
    if (root.visible) {
      model.step(session.renderWorld.time);
      model.express?.step(session.renderWorld.time);
    }
  });
  return model ? <primitive object={model.root} dispose={null} /> : null;
}
