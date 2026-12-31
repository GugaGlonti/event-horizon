import { type BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Vector4 } from 'three';
import type { OrbitalVessel, OrbitalVesselType } from '@/engine/stations/orbitalTraffic';
import { lampColors, sampleSignals } from '@/features/spacecraft/navigationLights';

// Normalized to each vessel's swept envelope. Keep boarding seals, hoists and drives clear.
function stations(type: OrbitalVesselType) {
  switch (type) {
    case 'liner':
    case 'commuter':
      return {
        x: 0.414 + 0.78 / (type === 'liner' ? 16 : 13),
        y: 0.11,
        z: -0.307,
        roof: 0.391,
        keel: -0.391,
        mast: 0.36,
        tail: 0.484,
        aft: 0.25,
      };
    case 'freighter':
      return {
        x: 0.479,
        y: 0.008,
        z: -0.39,
        roof: 0.478,
        keel: -0.36,
        mast: -0.398,
        tail: 0.5,
        aft: 0.29,
      };
    case 'tug':
    case 'tanker':
      return {
        x: 0.452,
        y: 0.06,
        z: -0.285,
        roof: 0.305,
        keel: -0.367,
        mast: -0.398,
        tail: 0.411,
        aft: 0.08,
      };
    default: {
      const probe = type === 'probe' || type === 'inspection';
      return {
        x: type === 'supply' ? 0.494 : 0.489,
        y: 0.01,
        z: 0,
        roof: 0.428,
        keel: probe ? -0.185 : -0.29,
        mast: 0.06,
        tail: 0.38,
        aft: 0.04,
      };
    }
  }
}

/** One draw per traffic lane, including all the dark mounting shoes and lenses. */
export function vesselSignals(box: BoxGeometry) {
  const mesh = new InstancedMesh(box, new MeshBasicMaterial({ toneMapped: false }), 14);
  const frame = new Matrix4(),
    color = new Color(),
    pulse = new Vector4();
  const metal = new Color('#384856');
  let current: OrbitalVesselType | undefined;
  function mountSignals(v: OrbitalVessel) {
    current = v.type;
    const { x, y, z, roof, keel, mast, tail, aft } = stations(v.type);
    const [width, height, length] = v.size;
    const radius = Math.min(0.86, width * 0.023);
    function fixture(i: number, u: number, h: number, w: number) {
      // Correct the nonuniform envelope scale so lamps stay compact on long freighters.
      const side = i < 2 || i >= 5;
      if (side) u = Math.sign(u) * Math.min(Math.abs(u), 0.5 - (1.34 * radius) / width);
      if (i === 2) w = Math.min(w, 0.5 - (1.34 * radius) / length);
      if (i === 3) h = Math.min(h, 0.5 - (1.34 * radius) / height);
      frame.makeScale((radius * 1.6) / width, (radius * 1.6) / height, (radius * 1.6) / length);
      frame.setPosition(u, h, w);
      mesh.setMatrixAt(i + 7, frame);
      mesh.setColorAt(i + 7, metal);
      frame.makeScale(radius / width, radius / height, radius / length);
      frame.setPosition(
        u + (side ? (Math.sign(u) * radius * 0.84) / width : 0),
        h + ((i === 3 ? 1 : i === 4 ? -1 : 0) * radius * 0.84) / height,
        w + (i === 2 ? (radius * 0.84) / length : 0),
      );
      mesh.setMatrixAt(i, frame);
    }
    fixture(0, -x, y, z);
    fixture(1, x, y, z);
    fixture(2, 0, aft, tail);
    fixture(3, 0, roof, mast);
    fixture(4, 0, keel, mast);
    fixture(5, -x, y, z + (1.67 * radius) / length);
    fixture(6, x, y, z + (1.67 * radius) / length);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  return {
    mesh,
    update(v: OrbitalVessel, time: number, reduced: boolean) {
      if (current !== v.type) mountSignals(v);
      sampleSignals(pulse, time + v.gateIndex * 0.41, reduced, 0, v.phase === 'turnaround');
      mesh.setColorAt(0, lampColors.port);
      mesh.setColorAt(1, lampColors.starboard);
      mesh.setColorAt(2, lampColors.tail);
      color.copy(lampColors.dorsal).multiplyScalar(pulse.x);
      mesh.setColorAt(3, color);
      mesh.setColorAt(4, color);
      color.copy(lampColors['pulse-port']).multiplyScalar(pulse.y + 0.018);
      mesh.setColorAt(5, color);
      mesh.setColorAt(6, color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
