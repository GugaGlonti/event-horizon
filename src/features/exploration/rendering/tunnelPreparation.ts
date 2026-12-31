import {
  type Camera,
  type Group,
  Mesh,
  type Object3D,
  Points,
  type Scene,
  type WebGLRenderer,
} from 'three';
import type { FramePacing } from '@/engine/rendering/framePacing';

/** One pass over the active player model. Group by the programs already used in
 * flight so shared paint and repeated cockpit ribs cost a single offer each. */
export class TunnelPreparation {
  private foreground: Group | null = null;
  private system = '';
  private quads = 0;
  private readonly candidates: (Mesh | Points)[] = [];

  offer(
    gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    pacing: FramePacing,
    lights: Group,
    sky: Group | null,
    foreground: Group,
    mask: Mesh,
    flash: Mesh,
    system = '',
  ) {
    if (this.quads < 2) {
      // Only the two screen quads. Never render a dummy frame on chart open.
      const quad = this.quads === 0 ? mask : flash;
      if (this.prepare(gl, scene, camera, pacing, lights, quad)) this.quads++;
      return;
    }
    if (this.foreground !== foreground || this.system !== system) {
      this.candidates.length = 0;
      const seen = new Set<unknown>();
      const collect = (node: Object3D) => {
        if (
          !(node instanceof Mesh || node instanceof Points) ||
          !node.visible ||
          node.children.length ||
          Array.isArray(node.material) ||
          !gl.properties.has(node.material)
        )
          return;
        const { currentProgram } = gl.properties.get(node.material) as { currentProgram?: unknown };
        if (!currentProgram || seen.has(currentProgram)) return;
        seen.add(currentProgram);
        this.candidates.push(node);
      };
      // The persistent effects and asteroid batches sit at scene level.
      // Neither traverse the system nor activate any unloaded material.
      for (const node of scene.children) {
        collect(node);
        // Only direct children, including the backdrop and dust. The
        // system handles its own planet variants once travel starts.
        if (node.userData.systemScenery) for (const child of node.children) collect(child);
      }
      foreground.traverseVisible(collect);
      sky?.traverseVisible(collect);
      if (!this.candidates.length) return;
      this.foreground = foreground;
      this.system = system;
    }
    const mesh = this.candidates.at(-1);
    if (!mesh) return;
    if (
      !gl.properties.has(mesh.material) ||
      (mesh.parent !== scene &&
        !(mesh.parent?.userData.systemScenery && mesh.parent.parent === scene) &&
        !foreground.getObjectById(mesh.id) &&
        !sky?.getObjectById(mesh.id)) ||
      this.prepare(gl, scene, camera, pacing, lights, mesh)
    )
      this.candidates.pop();
  }

  private prepare(
    gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    pacing: FramePacing,
    lights: Group,
    mesh: Mesh | Points,
  ) {
    return pacing.prepare(gl, scene, camera, mesh, () => {
      lights.visible = true;
      try {
        return gl.compile(mesh, camera, scene);
      } finally {
        lights.visible = false;
      }
    });
  }
}
