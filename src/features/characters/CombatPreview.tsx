import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimationMixer, type Material, Mesh, Quaternion, SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Grip } from '@/engine/characters/groundGrip';
import type { LoadedProductionAsset } from '@/features/assets/useProductionAsset';
import { animalFooting } from './animalFooting';
import { combatMotion } from './combatMotion';
import { type CombatAction, combatPreview } from './combatPlayback';
import { Sidearm } from './Sidearm';
import { walkingRig } from './walkingRig';

const visible = () => true;
const level = new Quaternion();

function stageRig(asset: LoadedProductionAsset, preview: ReturnType<typeof combatPreview>) {
  const { gun, pose, deck } = preview;
  // The stage has already dressed the pilot, including the selected suit.
  if (gun.grip === 'pilot') {
    const pilot = walkingRig(asset, deck, 1, false, null);
    return {
      scene: pilot.scene,
      update: () => pilot.update(pose, level, false, 0, false, false, pose.time, gun),
      dispose: pilot.dispose,
    };
  }
  const scene = clone(asset.gltf.scene);
  const mixer = new AnimationMixer(scene);
  const animate = combatMotion(mixer, asset.gltf.animations, gun.grip);
  const feet = animalFooting(scene, gun.grip);
  return {
    scene,
    update(hurt: number) {
      feet.restore();
      animate(pose, gun, 'Engage', hurt, false);
      feet.update(pose, deck, 0, 0, 0);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      scene.traverse((part) => {
        if (part instanceof SkinnedMesh) part.skeleton.dispose();
      });
    },
  };
}

export function CombatPreview({
  asset,
  profile,
  action,
  playing,
  samplePhase,
  shadow,
}: {
  asset: LoadedProductionAsset;
  profile: { rig: Grip; scale: number };
  action: CombatAction;
  playing: boolean;
  samplePhase: ((phase: number) => number) | undefined;
  shadow: Material;
}) {
  const preview = useMemo(
    () => combatPreview(profile.rig, profile.scale, action),
    [profile, action],
  );
  const [rig, setRig] = useState<ReturnType<typeof stageRig>>();
  useLayoutEffect(() => {
    const rig = stageRig(asset, preview);
    rig.scene.traverse((part) => {
      if (part instanceof Mesh) {
        part.castShadow = part.receiveShadow = true;
        part.customDepthMaterial = shadow;
      }
    });
    setRig(rig);
    return () => rig.dispose();
  }, [asset, preview, shadow]);
  const phase = useRef(playing ? 0 : preview.still);
  // Sample after the stage captures its scrub and before Sidearm binds the weapon.
  useFrame((_, dt) => {
    if (!rig) return;
    if (playing) phase.current = (phase.current + Math.min(dt, 0.1) / preview.seconds) % 1;
    if (samplePhase) phase.current = samplePhase(phase.current);
    rig.update(preview.seek(phase.current));
  }, -0.32);
  if (!rig) return null;
  return (
    <>
      <primitive object={rig.scene} dispose={null} />
      <Sidearm
        scene={rig.scene}
        gun={preview.gun}
        pose={preview.pose}
        scale={profile.scale}
        visible={visible}
        reduced={false}
      />
    </>
  );
}
