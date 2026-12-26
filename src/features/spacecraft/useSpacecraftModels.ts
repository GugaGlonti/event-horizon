import { useLoader } from '@react-three/fiber';
import { useContext, useEffect, useMemo } from 'react';
import { type BufferGeometry, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type FlightLighting, FlightLightingContext } from '@/engine/rendering/flightLighting';
import manifest from './assets/manifest.json';
import { maskHull, simplifyHull } from './hullLod';
import {
  createHullLighting,
  type EngineMount,
  type HullLighting,
  illuminateHull,
} from './spacecraftLighting';
import { retainSpacecraftResource } from './spacecraftResources';

const urls = [
  new URL('./assets/spitfire.glb', import.meta.url).href,
  new URL('./assets/striker.glb', import.meta.url).href,
  new URL('./assets/insurgent.glb', import.meta.url).href,
];

export interface SpacecraftModel {
  readonly geometry: BufferGeometry;
  readonly material: MeshStandardMaterial;
  readonly engines: readonly EngineMount[];
  readonly lighting: HullLighting;
  readonly focal: { value: number };
  readonly lod: readonly { geometry: BufferGeometry; material: MeshStandardMaterial }[];
  readonly radius: number;
}

export interface SpacecraftModels {
  readonly player: SpacecraftModel;
  readonly striker: SpacecraftModel;
  readonly insurgent: SpacecraftModel;
}

const hulls = new WeakMap<Object3D, SpacecraftModel>();

function hull(
  scene: Object3D,
  engines: SpacecraftModel['engines'],
  lampColor: string,
  field: FlightLighting | null,
): SpacecraftModel {
  const cached = hulls.get(scene);
  if (cached) return cached;
  const mesh = scene.children[0];
  if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) {
    throw new Error('The spacecraft asset must contain one textured standard-material hull.');
  }
  const lighting = createHullLighting(mesh.geometry, lampColor);
  illuminateHull(mesh.material, lighting, field);
  mesh.geometry.computeBoundingSphere();
  const radius = mesh.geometry.boundingSphere?.radius ?? 10;
  const focal = { value: 1 };
  const medium = simplifyHull(mesh.geometry, 30) ?? mesh.geometry;
  const far = simplifyHull(mesh.geometry, 12) ?? medium;
  const lod = [mesh.geometry, medium, far].map((geometry, tier) => {
    const material = mesh.material.clone();
    illuminateHull(material, lighting, field);
    maskHull(material, tier, radius, focal);
    return { geometry, material };
  });
  const result = {
    geometry: mesh.geometry,
    material: mesh.material,
    engines,
    lighting,
    focal,
    lod,
    radius,
  };
  hulls.set(scene, result);
  return result;
}

/** One library belongs to FlightWorld, survives jumps and is shared by every enemy slot. */
export function useSpacecraftModels(): SpacecraftModels {
  // The assets need no compression extensions or remotely hosted decoder scripts.
  const field = useContext(FlightLightingContext);
  const assets = useLoader(GLTFLoader, urls);
  const models = useMemo(() => {
    const [player, striker, insurgent] = assets;
    if (!player || !striker || !insurgent) throw new Error('The spacecraft library is incomplete.');
    return {
      player: hull(player.scene, manifest.spitfire.engines, '#73eaff', field),
      striker: hull(striker.scene, manifest.striker.engines, '#ff8c55', field),
      insurgent: hull(insurgent.scene, manifest.insurgent.engines, '#ff8c55', field),
    };
  }, [assets, field]);
  useEffect(() => {
    const release = assets.map((asset) =>
      retainSpacecraftResource(asset.scene, () => {
        const model = hulls.get(asset.scene);
        if (model) {
          const geometries = new Set(model.lod.map(({ geometry }) => geometry));
          geometries.delete(model.geometry);
          for (const geometry of geometries) geometry.dispose();
          for (const { material } of model.lod) material.dispose();
        }
        hulls.delete(asset.scene);
        useLoader.clear(GLTFLoader, urls);
      }),
    );
    return () => {
      for (const dispose of release) dispose();
    };
  }, [assets]);
  return models;
}
