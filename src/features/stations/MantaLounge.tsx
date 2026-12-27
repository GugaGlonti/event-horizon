import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Group, PerspectiveCamera } from 'three';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { mantaMaterials } from './mantaFinish';

export function MantaLounge() {
  const room = useRef<Group>(null);
  const model = useMemo(mantaMaterials, []);
  useEffect(() => {
    const release = reserveVisualBytes(model.bytes);
    return () => {
      release?.();
      model.dispose();
    };
  }, [model]);
  useFrame(({ camera, gl, size }, dt) => {
    if (!room.current?.parent?.visible || !(camera instanceof PerspectiveCamera)) return;
    model.capture(gl, camera, room.current, dt, size.height);
  });
  return (
    <group name="lab:lounge" dispose={null}>
      <group ref={room}>
        {(['shell', 'deck', 'glass'] as const).map((part) => (
          <mesh key={part} geometry={model.parts[part]} material={model.materials[part]} />
        ))}
      </group>
    </group>
  );
}
