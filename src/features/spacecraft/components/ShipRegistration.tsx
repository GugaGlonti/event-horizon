import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import {
  CanvasTexture,
  type Mesh,
  type MeshStandardMaterial,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { AssetEntry } from '@/engine/assets/assetManifest';
import { focalPixels, projectedRadius, smoothLod } from '@/engine/rendering/renderLod';

function RegistrationPlate({
  text,
  position,
}: {
  text: string;
  position: AssetEntry['attachments'][number]['translation'];
}) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const center = useRef(new Vector3());
  const [texture, setTexture] = useState<CanvasTexture>();
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.font = 'bold 42px monospace';
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.fillStyle = '#e2eee8';
    context.fillText(text, 128, 37, 238);
    const inscription = new CanvasTexture(canvas);
    inscription.colorSpace = SRGBColorSpace;
    setTexture(inscription);
    return () => inscription.dispose();
  }, [text]);
  useFrame(({ camera, size }) => {
    if (!mesh.current || !material.current || !(camera instanceof PerspectiveCamera)) return;
    mesh.current.getWorldPosition(center.current);
    const pixels = projectedRadius(
      0.32,
      camera.position.distanceTo(center.current),
      focalPixels(size.height, camera.projectionMatrix.elements[5]),
    );
    const opacity = smoothLod(3, 10, pixels);
    mesh.current.visible = opacity > 0;
    material.current.opacity = opacity;
  });
  return texture ? (
    <mesh ref={mesh} position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.6, 0.169]} />
      <meshStandardMaterial
        ref={material}
        map={texture}
        transparent
        depthWrite={false}
        roughness={0.75}
        metalness={0.05}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  ) : null;
}

export function ShipRegistration({ text, hull }: { text: string; hull: AssetEntry }) {
  const socket = hull.attachments.find(({ kind }) => kind === 'marking');
  return socket ? <RegistrationPlate key={text} text={text} position={socket.translation} /> : null;
}
