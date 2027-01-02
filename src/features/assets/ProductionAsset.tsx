import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  SkinnedMesh,
  Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { assetLodCuts } from '@/engine/rendering/assetLod';
import {
  type FlightLighting,
  FlightLightingContext,
  shadeFlightHull,
} from '@/engine/rendering/flightLighting';
import {
  advanceBlend,
  focalPixels,
  lodDither,
  projectedRadius,
} from '@/engine/rendering/renderLod';
import { clipFor } from '@/features/characters/studyClip';
import { bearIds } from './assetCatalogue';
import { characterPlayback } from './characterPlayback';
import { cullHullFaces } from './hullFaces';
import { finishHull } from './hullFinish';
import type { LoadedProductionAsset } from './useProductionAsset';

export type InspectionMaterial =
  | 'pbr'
  | 'wireframe'
  | 'roughness'
  | 'metallic'
  | 'emissive'
  | 'normal';
type Window = { value: Vector3 };

export interface AssetSurfaceEffect {
  readonly key: string;
  readonly outline?: Material;
  apply(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0], material: string): void;
}

function surfaceMaterial(
  base: MeshStandardMaterial,
  interval: Window | null,
  inspection: InspectionMaterial,
  paint?: string,
  flight = false,
  hull = false,
  field?: FlightLighting | null,
  surfaceEffect?: AssetSurfaceEffect,
) {
  const material = base.clone();
  if (paint) material.color.set(paint);
  material.wireframe = inspection === 'wireframe';
  material.onBeforeCompile = (shader) => {
    if (interval) {
      shader.uniforms.uAssetInterval = interval;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
        uniform vec3 uAssetInterval;
        ${lodDither}`,
        )
        .replace(
          '#include <alphatest_fragment>',
          `#include <alphatest_fragment>
        float coverage = lodNoise();
        if (coverage < uAssetInterval.x || coverage >= uAssetInterval.y) discard;`,
        );
    }
    const display = {
      pbr: '',
      wireframe: '',
      roughness: 'outgoingLight = vec3(roughnessFactor);',
      metallic: 'outgoingLight = vec3(metalnessFactor);',
      emissive: 'outgoingLight = totalEmissiveRadiance;',
      normal: 'outgoingLight = normal * .5 + .5;',
    }[inspection];
    if (display || (flight && !field))
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `${display || 'outgoingLight += diffuseColor.rgb * (.16 + .14 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.));'}
      #include <opaque_fragment>`,
      );
    if (hull) finishHull(shader, !field);
    if (field) shadeFlightHull(shader, field);
    surfaceEffect?.apply(shader, base.name);
  };
  material.customProgramCacheKey = () =>
    `production-asset/${Boolean(interval)}/${inspection}/${flight}/${hull}/${Boolean(field)}/${surfaceEffect?.key ?? ''}`;
  return material;
}

function assemble(
  asset: LoadedProductionAsset,
  {
    inspection,
    field,
    paint,
    paintRegion,
    colors,
    shadow,
    count,
    instanced,
    interior,
    surfaceEffect,
  }: {
    inspection: InspectionMaterial;
    field: FlightLighting | null;
    paint: string | undefined;
    paintRegion: string | undefined;
    colors: Readonly<Record<string, string>> | undefined;
    shadow: Material | undefined;
    count: number;
    instanced: boolean;
    interior: boolean;
    surfaceEffect: AssetSurfaceEffect | undefined;
  },
) {
  const object = clone(asset.gltf.scene);
  const levels = asset.entry.lods.map(({ node }) => object.getObjectByName(node));
  const intervals = levels.map(() => ({ value: new Vector3(0, 1, 0) }));
  const materials: Material[] = [];
  const ownInstances: InstancedMesh[] = [];
  const mechanics = object.getObjectByName('Mechanism');
  function configure(root: Object3D, interval: Window | null) {
    const byOriginal = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    root.traverse((child) => {
      if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial)) return;
      const base = child.material;
      let material = byOriginal.get(base);
      if (!material) {
        material = surfaceMaterial(
          base,
          interval,
          inspection,
          colors?.[base.name] ??
            (asset.entry.paint.includes(base.name) && (!paintRegion || paintRegion === base.name)
              ? paint
              : undefined),
          Boolean(shadow) && asset.entry.category !== 'character',
          (asset.entry.category === 'capital' || asset.entry.category === 'spacecraft') &&
            !interior &&
            inspection === 'pbr' &&
            (asset.entry.paint.includes(base.name) ||
              ['Steel', 'Aluminum', 'Composite', 'Porcelain'].includes(base.name)),
          field,
          surfaceEffect,
        );
        if (asset.entry.category === 'spacecraft' && base.name === 'Canopy' && !interior) {
          material.color.set(0x134066);
          material.roughness = 0.128;
          material.metalness = 0.72;
          material.envMapIntensity = 1.44;
        }
        if (shadow && field && count === 1 && !interior && asset.entry.category === 'spacecraft')
          cullHullFaces(material);
        byOriginal.set(base, material);
        materials.push(material);
      }
      child.material = material;
      if (
        shadow &&
        asset.entry.category === 'spacecraft' &&
        !interior &&
        !/indicator|ion|glass|window|lamp|emiss/i.test(base.name)
      ) {
        child.userData.starCaster = 3;
        child.userData.starPlayer = true;
      }
      child.castShadow = Boolean(shadow);
      child.receiveShadow = Boolean(shadow);
      if (shadow) child.customDepthMaterial = shadow;
    });
  }
  const panel = object.getObjectByName('Interior');
  if (panel && !interior && asset.entry.id === 'foundry-tern' && count === 1) {
    levels[0]?.add(panel);
  } else panel?.removeFromParent();
  if (interior) {
    object.clear();
    if (panel) {
      object.add(panel);
      configure(panel, null);
    }
    return { object, levels: [], intervals: [], mechanics: undefined, materials, ownInstances };
  }
  levels.forEach((level, index) => {
    const interval = intervals[index];
    if (level && interval) configure(level, interval);
  });
  if (mechanics) configure(mechanics, null);

  if (count > 1) {
    const distance = Math.max(...asset.entry.dimensions) * 1.3;
    const columns = Math.ceil(Math.sqrt(count));
    const dummy = new Object3D();
    const offset = (index: number) => {
      dummy.position.set(
        ((index % columns) - (columns - 1) / 2) * distance,
        0,
        (Math.floor(index / columns) - (columns - 1) / 2) * distance,
      );
      dummy.rotation.y = Math.floor(index / columns) % 2 ? Math.PI / 3 : 0;
      dummy.updateMatrix();
    };
    for (const level of levels) {
      if (!level) continue;
      const grid = new Group();
      level.updateMatrixWorld(true);
      const inverse = new Matrix4().copy(level.matrixWorld).invert();
      const transform = new Matrix4();
      level.traverse((child) => {
        if (!(child instanceof Mesh) || !instanced) return;
        const batch = new InstancedMesh(child.geometry, child.material, count);
        for (let i = 0; i < count; i++) {
          offset(i);
          batch.setMatrixAt(
            i,
            transform.copy(dummy.matrix).multiply(inverse).multiply(child.matrixWorld),
          );
        }
        batch.computeBoundingSphere();
        grid.add(batch);
        ownInstances.push(batch);
      });
      if (!instanced) {
        for (let i = 0; i < count; i++) {
          offset(i);
          const variant = level.clone(true);
          variant.position.copy(dummy.position);
          variant.rotation.copy(dummy.rotation);
          grid.add(variant);
        }
      }
      level.clear();
      level.add(grid);
    }
  }
  return { object, levels, intervals, mechanics, materials, ownInstances };
}

export function ProductionAsset({
  asset,
  lod = 'auto',
  detail = 1,
  inspection = 'pbr',
  paint,
  paintRegion,
  colors,
  shadow,
  count = 1,
  instanced = true,
  interior = false,
  clip,
  comparisonClip,
  playing = false,
  cycleSeconds,
  samplePhase,
  progress,
  illumination,
  surfaceEffect,
}: {
  asset: LoadedProductionAsset;
  lod?: number | 'auto';
  detail?: number;
  inspection?: InspectionMaterial;
  paint?: string | undefined;
  paintRegion?: string | undefined;
  colors?: Readonly<Record<string, string>> | undefined;
  shadow?: Material | undefined;
  count?: number;
  instanced?: boolean;
  interior?: boolean;
  clip?: string | undefined;
  comparisonClip?: AnimationClip;
  playing?: boolean;
  /** Override the preview duration for motion driven by distance in flight. */
  cycleSeconds?: number | undefined;
  /** Optional inspection transport. Keep sampling outside React's render loop. */
  samplePhase?: ((phase: number) => number) | undefined;
  progress?: (() => number) | undefined;
  illumination?: (material: MeshStandardMaterial) => void;
  surfaceEffect?: AssetSurfaceEffect | undefined;
}) {
  const environment = useContext(FlightLightingContext);
  const field =
    inspection === 'pbr' &&
    (asset.entry.category === 'spacecraft' ||
      asset.entry.category === 'equipment' ||
      asset.entry.category === 'capital')
      ? environment
      : null;
  const root = useRef<Group>(null);
  const [view, setView] = useState<ReturnType<typeof assemble>>();
  const centre = useRef(new Vector3());
  const animation = useRef<
    { mixer: AnimationMixer; action: AnimationAction; duration: number } | undefined
  >(undefined);
  const preview = useRef<ReturnType<typeof characterPlayback> | undefined>(undefined);
  const phase = useRef(0);
  const cuts = useRef(new Float32Array(6));
  useEffect(() => {
    const instance = assemble(asset, {
      field,
      inspection,
      paint,
      paintRegion,
      colors,
      shadow,
      count,
      instanced,
      interior,
      surfaceEffect,
    });
    const ink = surfaceEffect?.outline;
    const skin = ink && instance.object.getObjectByName('Crew');
    // Keep the outline outside the skeleton hierarchy. The shallow copy
    // shares its sibling's animated skeleton, geometry and bind matrices.
    const contour = skin instanceof SkinnedMesh ? skin.clone(false) : undefined;
    if (ink && contour && skin) {
      contour.name = 'Coat contour';
      contour.material = ink;
      contour.castShadow = false;
      contour.receiveShadow = false;
      skin.parent?.add(contour);
    }
    setView(instance);
    return () => {
      // Only the original skin owns the cloned skeleton.
      contour?.removeFromParent();
      if (asset.entry.category === 'character')
        instance.object.traverse((child) => {
          if (child instanceof SkinnedMesh) child.skeleton.dispose();
        });
      for (const batch of instance.ownInstances) batch.dispose();
      for (const material of instance.materials) material.dispose();
    };
  }, [
    asset,
    field,
    inspection,
    paint,
    paintRegion,
    colors,
    shadow,
    count,
    instanced,
    interior,
    surfaceEffect,
  ]);
  const source = comparisonClip ?? clipFor(asset, clip);
  const character = asset.entry.category === 'character' && !!source && count === 1;
  useEffect(() => {
    if (!view || !character) return;
    const player = characterPlayback(
      view.object,
      bearIds.some((id) => id === asset.entry.id),
    );
    preview.current = player;
    return () => {
      player.dispose();
      preview.current = undefined;
    };
  }, [view, character, asset.entry.id]);
  useEffect(() => {
    if (!view?.mechanics || !source || character || count > 1) return;
    const mixer = new AnimationMixer(view.object);
    const action = mixer.clipAction(source);
    action.play().paused = true;
    phase.current = progress?.() ?? 0;
    animation.current = { mixer, action, duration: source.duration };
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(view.object);
      animation.current = undefined;
    };
  }, [view, source, character, count, progress]);

  // A floor reflection can render the clone before its first frame callback.
  // Apply a fixed inspection level before that pass can upload all three hulls.
  useLayoutEffect(() => {
    if (!view?.levels.length || lod === 'auto') return;
    for (const [index, level] of view.levels.entries()) {
      if (level) level.visible = index === lod;
      view.intervals[index]?.value.set(0, Number(index === lod), 0);
    }
    if (view.mechanics) view.mechanics.visible = count === 1 && lod === 0;
  }, [view, count, lod]);

  useFrame(({ camera, size }, dt) => {
    if (!view) return;
    // Keep the gear in sync while the cockpit camera hides the exterior.
    if (animation.current && progress)
      phase.current = advanceBlend(phase.current, progress(), dt, animation.current.duration);
    if (!root.current?.parent?.visible) return;
    if (illumination)
      for (const finish of view.materials) {
        if (finish instanceof MeshStandardMaterial) illumination(finish);
      }
    if (preview.current && source) {
      preview.current.sample(source, dt, playing, cycleSeconds, samplePhase);
    } else if (animation.current) {
      const { mixer, action, duration } = animation.current;
      if (!progress && playing)
        phase.current = (phase.current + dt / (cycleSeconds ?? duration)) % 2;
      if (samplePhase) phase.current = samplePhase(phase.current);
      action.time = duration * (1 - Math.abs(phase.current - 1));
      mixer.update(0);
    }
    if (lod !== 'auto' || !view.levels.length || !(camera instanceof PerspectiveCamera)) return;
    root.current.getWorldPosition(centre.current);
    const radius = Math.max(...asset.entry.dimensions) * 0.5;
    const pixels = projectedRadius(
      radius,
      camera.position.distanceTo(centre.current),
      focalPixels(size.height, camera.projectionMatrix.elements[5]) * detail,
    );
    assetLodCuts(pixels, view.levels.length, cuts.current);
    for (const [index, level] of view.levels.entries()) {
      if (!level) continue;
      const lo = cuts.current[index] ?? 0;
      const hi = cuts.current[index + 1] ?? 0;
      level.visible = hi - lo > 0.0001;
      view.intervals[index]?.value.set(lo, hi, 0);
    }
    if (view.mechanics) view.mechanics.visible = count === 1 && pixels > 43;
  }, -0.07);
  return (
    <group ref={root} dispose={null}>
      {view && <primitive object={view.object} />}
    </group>
  );
}
