import { useContext, useEffect, useMemo } from 'react';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import { type EquipmentPart, equipmentGeometry, equipmentShading } from './equipmentGeometry';

export function EquipmentMesh({ parts }: { parts: EquipmentPart[] }) {
  const incident = useContext(FlightLightingContext);
  const geometry = useMemo(() => equipmentGeometry(parts), [parts]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        vertexColors
        flatShading
        customProgramCacheKey={() => `equipment/${!!incident}`}
        onBeforeCompile={(shader, renderer) => {
          equipmentShading(shader, renderer);
          if (incident) lightSurface(shader, incident);
        }}
      />
    </mesh>
  );
}
