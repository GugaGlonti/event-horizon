import { Box3, DoubleSide, Mesh, Raycaster, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { optionsFor, plan, variants } from '@/engine/stations/kits/elevators';
import { joinKits } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';
import { WalkingCamera } from '@/features/characters/walkingCamera';
import { paintShop } from '@/features/structures/fabrication';
import { kit } from '@/features/structures/kits/elevators';

it.each(variants.map((name, i) => ({ name, i })))(
  'keeps the $name car clear of the shaft and the camera inside the cabin',
  ({ i }) => {
    const options = optionsFor(i);
    const p = plan(i, { ...options, automatic: false });
    const run = structureWalk(joinKits([p]));
    const drive = run.drives[0];
    if (!drive?.platform) throw Error('Missing moving support');
    const shop = paintShop('Signature', 'Daylight', false);
    const models = kit.models(shop, p);
    try {
      const parts = p.pieces.map((piece) => {
        const node = models[piece.model]?.clone();
        if (!node) throw Error(piece.model);
        node.rotation.y = piece.turn ?? 0;
        node.traverse((mesh) => {
          if (!(mesh instanceof Mesh)) return;
          mesh.name = piece.model;
          mesh.material.side = DoubleSide;
        });
        return { piece, node };
      });
      const position = (progress: number) => {
        for (const { piece, node } of parts) {
          node.position.set(...piece.at);
          if (piece.travel) {
            const t =
              piece.landing === undefined
                ? progress
                : (drive.elevator?.opening(piece.landing) ?? 0);
            node.position.addScaledVector(new Vector3(...piece.travel), t);
          }
          node.updateMatrixWorld();
        }
      };
      position(0);
      const car = parts.find(({ piece }) => piece.model === 'Cabin' || piece.model === 'Lift');
      if (!car) throw Error('Missing car');
      const path = new Box3().setFromObject(car.node, true);
      path.max.y += p.rise;
      path.expandByScalar(-0.001); // Allow flush joins at the sill.
      // Test both leaves in their closed positions, even at the initial stop.
      for (const { piece, node } of parts) {
        if (piece.landing === undefined) continue;
        node.position.set(...piece.at);
        node.updateMatrixWorld();
      }
      const triangle = new Triangle();
      for (const { piece, node } of parts) {
        if (piece.drive && piece.landing === undefined) continue;
        node.traverse((mesh) => {
          if (!(mesh instanceof Mesh)) return;
          const vertices = mesh.geometry.getAttribute('position');
          const index = mesh.geometry.index;
          const read = (v: Vector3, n: number) =>
            v.fromBufferAttribute(vertices, index?.getX(n) ?? n).applyMatrix4(mesh.matrixWorld);
          for (let n = 0; n < (index?.count ?? vertices.count); n += 3) {
            read(triangle.a, n);
            read(triangle.b, n + 1);
            read(triangle.c, n + 2);
            if (path.intersectsTriangle(triangle))
              throw Error(`${piece.model} crosses the car's path`);
          }
        });
      }

      position(0);
      const origin = new Vector3(...drive.origin);
      const down = new Raycaster(origin.clone().add(new Vector3(0, 0.5, 0)), new Vector3(0, -1, 0));
      const surface = down.intersectObject(car.node)[0];
      expect(Math.abs((surface?.point.y ?? Infinity) - origin.y)).toBeLessThan(0.012);

      // Look past the call panel, through the corner posts and up at the
      // entrance header. Repeat halfway up, below the next landing.
      const meshes = parts.map(({ node }) => node);
      const pose = run.pilot.pose;
      const { width, depth } = drive.platform;
      for (const travel of [false, true]) {
        if (travel) {
          const duration = (drive.source.platform?.doorSeconds ?? 0) + options.seconds / 2;
          for (let t = 0; t < Math.round(120 * duration); t++)
            run.step(neutralWalk, 1 / 120, t === 0);
          position(drive.progress);
        }
        for (const [x, z, orbit, pitch] of [
          [0, 0, -Math.PI / 2, 0.22],
          [0, 0, Math.PI / 4, 0.52],
          [0, 0, Math.PI / 4, 0.22],
          [0.3, 0, 0, -0.12],
          [-0.225, 0.26, Math.PI / 4, 0.22],
          [0.225, 0.26, 0, 1.05],
        ] as const) {
          const camera = new WalkingCamera(run.cameraDeck);
          const view = new WalkingPose();
          view.interpolate(pose, pose, 0);
          view.position.set(origin.x + x * width, pose.position.y, origin.z + z * depth);
          view.orbit = orbit;
          view.pitch = pitch;
          camera.track(view, false, 1 / 60);
          const aim = new Vector3().copy(camera.target);
          const ray = new Vector3().subVectors(camera.eye, aim);
          const length = ray.length();
          const hit = new Raycaster(aim, ray.normalize(), 0, length + 0.02)
            .intersectObjects(meshes)
            .find(({ object }) => object instanceof Mesh && !object.material.transparent);
          expect(hit?.object.name).toBeUndefined();
        }
      }
    } finally {
      for (const model of Object.values(models)) {
        if (!shop.external.has(model))
          model.traverse((node) => {
            if (node instanceof Mesh) node.geometry.dispose();
          });
      }
      shop.dispose();
    }
  },
);

it('keeps retracted Solara leaves out of the side aisles', () => {
  const p = plan(variants.indexOf('Solara Orbital'));
  const run = structureWalk(joinKits([p]));
  const leaves = run.drives[0]?.gates?.filter((g) => g.index === 0);
  expect(leaves).toHaveLength(2);
  for (const leaf of leaves ?? []) {
    expect(leaf.center.x).toBe(leaf.start[0]);
    expect(leaf.center.y - leaf.half.y).toBeGreaterThan(3);
  }
});
