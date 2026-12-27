import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import { Box3, type Group, PerspectiveCamera, Vector3 } from 'three';
import { views } from './catalogue';
import { halfTurn, type Part } from './fabrication';
import type { Models } from './passengerParts';
import { Guide, StudioFloor, useOrbit } from './StudioFloor';

type XYZ = [number, number, number];
export function PartModel({
  model,
  at,
  turn = 0,
  tilt = 0,
}: {
  model: Group;
  at: XYZ;
  turn?: number;
  tilt?: number;
}) {
  const copy = useMemo(() => model.clone(), [model]);
  return <primitive object={copy} dispose={null} position={at} rotation={[tilt, turn, 0]} />;
}

export function Inspection({
  models,
  part,
  exploded,
  dark,
}: {
  dark: boolean;
  models: Models;
  part: Part | null;
  exploded: boolean;
}) {
  const { camera, size } = useThree();
  const framing = useMemo(() => {
    if (part) {
      const bounds = new Box3().setFromObject(models[part], true);
      return {
        target: bounds.getCenter(new Vector3()).toArray() as XYZ,
        view: views[part],
        width: bounds.getSize(new Vector3()).length() * 1.08,
        height: bounds.getSize(new Vector3()).length() * 0.84,
      };
    }
    return exploded
      ? {
          target: [0.28, 2.21, 0] as XYZ,
          view: [-0.24, 0.293, 1] as XYZ,
          width: 13.6,
          height: 9.53,
        }
      : { target: [0, 1.9, 0] as XYZ, view: [-0.318, 0.205, 1] as XYZ, width: 9.33, height: 6.96 };
  }, [models, part, exploded]);
  // Swapping the lighting replaces the material batches. Keep the pilot's
  // inspection angle and zoom when the physical bounds stay the same.
  const {
    target: [x, y, z],
    view: [vx, vy, vz],
    width,
    height,
  } = framing;
  const target = useMemo<XYZ>(() => [x, y, z], [x, y, z]);
  const view = useMemo<XYZ>(() => [vx, vy, vz], [vx, vy, vz]);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = 27;
    const distance =
      (Math.max((width * size.height) / size.width, height) * 0.5) /
      Math.tan((camera.fov * Math.PI) / 360);
    camera.position
      .set(...view)
      .setLength(distance)
      .add(new Vector3(...target));
    camera.lookAt(...target);
    camera.updateProjectionMatrix();
  }, [camera, size, target, view, height, width]);
  useOrbit(target);
  return (
    <>
      <StudioFloor exploded={exploded} isolated={!!part} dark={dark} />
      {part ? (
        <PartModel model={models[part]} at={[0, 0, 0]} />
      ) : (
        <>
          <PartModel model={models.Deck} at={[0, 0, 0]} />
          <PartModel model={models.Frame} at={[0, 0, 1.78]} />
          <PartModel model={models.Frame} at={[0, 0, -1.78]} />
          <PartModel
            model={models.Ceiling}
            at={exploded ? [0, 1.83, 1.51] : [0, 0, 0]}
            tilt={exploded ? -0.41 : 0}
          />
          <PartModel
            model={models.Glazing}
            at={exploded ? [-4.93, 0, 0] : [-2.95, 0, 0]}
            turn={exploded ? 1.104 : halfTurn}
          />
          <PartModel
            model={models.Airlock}
            at={exploded ? [5.24, 0, 0] : [2.95, 0, 0]}
            turn={exploded ? -0.92 : -halfTurn}
          />
          <PartModel
            model={models.Seating}
            at={exploded ? [0, -0.27, 4.35] : [-2.43, 0, 0]}
            turn={exploded ? 0.08 : halfTurn}
          />
          {exploded &&
            [-1, 1].flatMap((s) =>
              [-1, 1].flatMap((t) => {
                const line = (a: XYZ, b: XYZ) => <Guide key={a.join()} start={a} end={b} />;
                return [
                  line([s * 2.52, 4, t * 1.72], [s * 2.52, 5.55 + t * 0.65, t * 1.72]),
                  line([s * 3, t * 1.2 + 1.93, 0], [s * 4.82, t * 1.2 + 1.93, 0]),
                ];
              }),
            )}
        </>
      )}
    </>
  );
}
