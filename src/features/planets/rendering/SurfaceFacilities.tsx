import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  type Group,
  type MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { LandingZoneDefinition } from '@/engine/planetary/planetTypes';
import { range } from '@/engine/planetary/surfaceNoise';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SurfaceInspectionContext } from '@/features/planets/rendering/surfaceInspection';

function SurfacePad({
  body,
  zone,
  session,
}: {
  body: CelestialDefinition;
  zone: LandingZoneDefinition;
  session: FlightSession;
}) {
  const inspection = useContext(SurfaceInspectionContext);
  const group = useRef<Group>(null);
  const deck = useRef<MeshStandardMaterial>(null);
  const lights = useRef<MeshStandardMaterial>(null);
  const local = useMemo(() => {
    const direction = surfaceDirection(zone.latitude, zone.longitude);
    const frame = tangentFrame(direction);
    return { direction, frame: new Quaternion(frame.x, frame.y, frame.z, frame.w) };
  }, [zone]);
  const scratch = useMemo(() => ({ up: new Vector3(), rotation: new Quaternion() }), []);
  const palette = ENVIRONMENT_ART[environmentArt(body)];
  const radius = Math.min(56, zone.radius * 0.64);
  const kit = useMemo(() => {
    const parts: BufferGeometry[] = [];
    const lamps: BufferGeometry[] = [];
    const add = (source: BufferGeometry, hex: string, target = parts) => {
      const geometry = source.index ? source.toNonIndexed() : source;
      if (geometry !== source) source.dispose();
      geometry.deleteAttribute('uv');
      const color = new Color(hex);
      const values = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
      geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
      target.push(geometry);
    };
    add(new CylinderGeometry(radius, radius, 0.25, 16).translate(0, -0.09, 0), '#41505e');
    for (const [inner, outer, height, paint, facets] of [
      [radius, radius * 1.105, 0.026, palette.construction, 16],
      [radius * 0.9, radius * 0.95, 0.04, palette.trim, 16],
      [radius * 0.44, radius * 0.46, 0.046, palette.accent, 48],
    ] as const) {
      add(
        new RingGeometry(inner, outer, facets)
          .rotateZ(Math.PI / 16)
          .rotateX(-Math.PI / 2)
          .translate(0, height, 0),
        paint,
      );
    }
    for (const i of [-1, 0, 1]) {
      add(
        new PlaneGeometry(0.21, radius * 1.65)
          .rotateX(-Math.PI / 2)
          .translate(i * radius * 0.49, 0.043, 0),
        '#777675',
      );
    }
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      add(
        new PlaneGeometry(0.75, radius * 0.18)
          .rotateX(-Math.PI / 2)
          .translate(0, 0.045, radius * 0.66)
          .rotateY(angle),
        palette.construction,
      );
      add(
        new BoxGeometry(1.3, 0.31, 0.75).translate(0, 0.17, radius * 0.85).rotateY(angle),
        '#4b4638',
      );
      add(
        new BoxGeometry(0.88, 0.055, 0.38).translate(0, 0.351, radius * 0.85).rotateY(angle),
        '#8bfbdf',
        lamps,
      );
    }
    const combine = (items: BufferGeometry[]) => {
      const geometry = mergeGeometries(items);
      for (const item of items) item.dispose();
      if (!geometry) throw new Error('Invalid surface pad kit.');
      return geometry;
    };
    return { deck: combine(parts), lamps: combine(lamps) };
  }, [palette, radius]);
  useEffect(
    () => () => {
      kit.deck.dispose();
      kit.lamps.dispose();
    },
    [kit],
  );
  useFrame(({ camera, size }) => {
    const root = group.current;
    const center = session.renderWorld.positions.get(zone.id);
    if (!root || !center || !(camera instanceof PerspectiveCamera)) return;
    const distance = Math.max(1, center.distanceTo(inspection?.position ?? session.viewerPosition));
    const pixels = (radius * size.height * camera.projectionMatrix.elements[5]) / distance;
    const opacity = range(0.95, 3.2, pixels);
    root.visible = opacity > 0;
    if (deck.current) deck.current.opacity = opacity;
    if (lights.current) lights.current.opacity = opacity * range(2, 5, pixels);
    if (!root.visible) return;
    bodyRotation(body, session.renderWorld.time, scratch.rotation);
    scratch.up.copy(local.direction).applyQuaternion(scratch.rotation);
    root.quaternion.copy(scratch.rotation).multiply(local.frame);
    // Navigation raises its marker two metres. Place the deck flush with the landing datum.
    root.position.copy(center).sub(session.origin.position).addScaledVector(scratch.up, -2);
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={kit.deck}>
        <meshStandardMaterial ref={deck} vertexColors alphaHash roughness={0.88} />
      </mesh>
      <mesh geometry={kit.lamps}>
        <meshStandardMaterial
          ref={lights}
          vertexColors
          alphaHash
          color="#8bfbdf"
          emissive="#67e5c4"
          emissiveIntensity={2.2}
        />
      </mesh>
    </group>
  );
}

export function SurfaceFacilities({
  body,
  session,
}: {
  body: CelestialDefinition;
  session: FlightSession;
}) {
  return (
    <>
      {body.landingZones?.map((zone) => (
        <SurfacePad key={zone.id} body={body} zone={zone} session={session} />
      ))}
    </>
  );
}
