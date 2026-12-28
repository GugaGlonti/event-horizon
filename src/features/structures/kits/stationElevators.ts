import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';
import { rimeLiftX, rimeLiftZ } from '@/engine/characters/rimeLift';
import { eclipseRoom, keel, liftHalf } from '@/engine/stations/eclipse';
import type { stationElevators } from '@/engine/stations/kits/stationElevators';
import { mantaBay } from '@/engine/stations/mantaHangar';
import { apronGate, mantaLifts, wingGate } from '@/engine/stations/mantaPromenade';
import { liftCar, liftDoor, liftShaft } from '@/features/stations/eclipseElevator';
import { EclipseBatch } from '@/features/stations/eclipseParts';
import { elevatorFinish } from '@/features/stations/elevatorFinish';
import { mantaShaft } from '@/features/stations/mantaArcade';
import { movingParts } from '@/features/stations/mantaElevators';
import { RimeBuilder } from '@/features/stations/rimeBuilder';
import { rimeCar, rimeGate, rimeShaft } from '@/features/stations/rimeVertical';
import { PortBatch } from '@/features/stations/terminalGeometry';
import type { Shop } from '../fabrication';

const quarterTurn = -Math.PI / 2;

function lampTint(shop: Shop) {
  switch (shop.light) {
    case 'Blackout':
      return new Color('#493c34');
    case 'Emergency':
      return new Color('#ff5136');
    case 'Night':
      return new Color('#ffe8d4');
    case 'Daylight':
      return new Color('#ffffff');
  }
}

function finishes(shop: Shop) {
  const color = lampTint(shop);
  const metal = shop.ownMaterial(
    new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.36,
      metalness: 0.28,
    }),
  );
  metal.onBeforeCompile = elevatorFinish(color);
  const lamps = shop.ownMaterial(
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      toneMapped: false,
      color,
    }),
  );
  return { metal, lamps };
}

function solara(shop: Shop) {
  const { metal, lamps } = finishes(shop);
  const lift = mantaLifts[0];
  if (!lift) throw Error('Missing Solara lift');
  const m = new PortBatch(),
    light = new PortBatch(),
    glass = new PortBatch();
  // Kit 26 supplies the walkable deck underneath the upper passage.
  mantaShaft(m, light, glass, lift, false);
  const local = (g: BufferGeometry) =>
    g
      .translate((-lift.side * (apronGate + wingGate)) / 2, -mantaBay.deck, -lift.z)
      .rotateY(quarterTurn);
  const Shaft = new Group().add(
    new Mesh(local(m.build(true)), metal),
    new Mesh(local(light.build()), lamps),
    new Mesh(local(glass.build(true)), shop.materials.glass),
  );
  const { car, carLight, door, indicator } = movingParts();
  return {
    Shaft,
    Cabin: new Group().add(
      new Mesh(car.rotateY(quarterTurn), metal),
      new Mesh(carLight.rotateY(quarterTurn), lamps),
    ),
    'Sliding leaf': new Group().add(new Mesh(door.rotateY(quarterTurn), metal)),
    Indicator: new Group().add(new Mesh(indicator.rotateY(quarterTurn), lamps)),
  };
}

function nivalis(shop: Shop) {
  const { metal, lamps } = finishes(shop);
  const low = keel.y + keel.deck;
  function part(build: (k: EclipseBatch) => void, y = low, z: number = keel.mastZ) {
    const k = new EclipseBatch();
    build(k);
    return new Group().add(
      new Mesh(k.m.build(true).translate(-keel.mastX, -y, -z), metal),
      new Mesh(k.light.build().translate(-keel.mastX, -y, -z), lamps),
    );
  }
  const gate = keel.mastZ + liftHalf;
  return {
    Shaft: part(liftShaft),
    Cabin: part(liftCar),
    'Lower door': part((k) => liftDoor(k, false), low, gate),
    'Upper door': part((k) => liftDoor(k, true), eclipseRoom[1], gate),
  };
}

function rime(shop: Shop) {
  const power = { value: shop.light === 'Blackout' ? 0 : 1 };
  const daylight = { value: shop.light === 'Daylight' ? 1 : 0 };
  function part(build: (b: RimeBuilder) => void, centered = false) {
    const b = new RimeBuilder();
    build(b);
    const { group, dispose } = b.build(true, power, daylight, lampTint(shop));
    // Keep station-local vertex positions for Rime's baked lighting and signs.
    group.rotation.y = quarterTurn;
    if (!centered) group.position.set(rimeLiftZ, 0, -rimeLiftX);
    const model = new Group().add(group);
    shop.external.set(model, dispose);
    return model;
  }
  return {
    Shaft: part((b) => rimeShaft(b, !!shop.materials.sign.map)),
    Cabin: part(rimeCar),
    Gate: part(rimeGate, true),
  };
}

export function stationModels(
  shop: Shop,
  name: (typeof stationElevators)[number]['name'],
): Record<string, Group> {
  switch (name) {
    case 'Solara Orbital':
      return solara(shop);
    case 'Nivalis Observatory':
      return nivalis(shop);
    case 'Rime Survey':
      return rime(shop);
  }
}
