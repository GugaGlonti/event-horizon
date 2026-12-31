import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { PMREMGenerator, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { type ShipModelId, shipModel } from '@/engine/fleet/definitions';
import type { ShipAppearance } from '@/engine/fleet/fleetTypes';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { LitShipAsset } from '@/features/spacecraft/components/ShipEffects';
import { ShipRegistration } from '@/features/spacecraft/components/ShipRegistration';
import { shipColors } from './shipColors';

function PreviewLighting() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    if (!(gl instanceof WebGLRenderer)) return;
    const room = new RoomEnvironment();
    const converter = new PMREMGenerator(gl);
    const target = converter.fromScene(room, 0.04);
    scene.environment = target.texture;
    invalidate();
    room.dispose();
    converter.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene, invalidate]);
  return null;
}

type PreviewStatus = ReturnType<typeof useProductionAsset>['status'];

function PreviewHull({
  model,
  colors,
  sockets,
  registration,
  onStatus,
}: {
  model: ShipModelId;
  colors: Readonly<Record<string, string>>;
  sockets: boolean;
  registration: string;
  onStatus: (status: PreviewStatus) => void;
}) {
  const state = useProductionAsset(productionAsset(shipModel(model).asset));
  useEffect(() => onStatus(state.status), [onStatus, state.status]);
  if (state.status !== 'ready') return null;
  return (
    <>
      <LitShipAsset asset={state.asset} colors={colors} lod={0} />
      {registration && <ShipRegistration text={registration} hull={state.asset.entry} />}
      {sockets &&
        state.asset.entry.attachments
          .filter(({ kind }) => ['weapon', 'engine', 'equipment', 'sensor'].includes(kind))
          .map(({ name, translation, kind }) => (
            <mesh key={name} position={translation}>
              <sphereGeometry args={[0.12, 8, 6]} />
              <meshBasicMaterial
                color={kind === 'weapon' ? '#ffa343' : '#92faf0'}
                depthTest={false}
              />
            </mesh>
          ))}
    </>
  );
}

export function ShipPreview({
  model,
  appearance,
  registration = '',
}: {
  model: ShipModelId;
  appearance: ShipAppearance;
  registration?: string;
}) {
  const [sockets, showSockets] = useState(false);
  const [status, setStatus] = useState<PreviewStatus>('loading');
  const [primary, secondary, accent] = appearance;
  const colors = useMemo(
    () => shipColors(model, [primary, secondary, accent]),
    [model, primary, secondary, accent],
  );
  return (
    <section
      className="relative h-52 overflow-hidden border border-line bg-space"
      aria-label="Spacecraft preview"
      data-preview-status={status}
    >
      <SceneCanvas
        pixelRatio={1}
        frameloop="demand"
        label="Orbitable spacecraft preview"
        cameraSettings={{ position: [6.8, 3.8, -8.8], fov: 39, near: 0.1, far: 120 }}
      >
        <PreviewLighting />
        <color attach="background" args={['#101c22']} />
        <hemisphereLight args={['#bed5ee', '#647570', 1.65]} />
        <directionalLight position={[5, 7, -5]} intensity={3.5} color="#fff4e3" />
        <directionalLight position={[-3, 5, 6]} intensity={2.2} color="#75b9ff" />
        <OrbitControls enablePan={false} minDistance={6} maxDistance={25} />
        <PreviewHull
          model={model}
          colors={colors}
          sockets={sockets}
          registration={registration}
          onStatus={setStatus}
        />
      </SceneCanvas>
      {status !== 'ready' && (
        <p
          role="status"
          className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-phosphor-dim"
        >
          {status === 'error' ? 'Spacecraft preview unavailable' : 'Loading spacecraft…'}
        </p>
      )}
      <InstrumentButton
        variant="hud"
        aria-pressed={sockets}
        className="absolute right-2 bottom-2 bg-space/85"
        onClick={() => showSockets(!sockets)}
      >
        Hardpoints
      </InstrumentButton>
    </section>
  );
}
