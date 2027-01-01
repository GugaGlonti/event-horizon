import {
  type Camera,
  type Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  type WebGLRenderer,
} from 'three';
import type { FramePacing } from '@/engine/rendering/framePacing';
import { ArmourUniforms, shadeArmour } from './armourShader';

export function armourMaterial(
  source: MeshStandardMaterial,
  uniforms: ArmourUniforms,
  transform: Matrix4,
  refined: { value: boolean },
) {
  const finish = source.clone();
  finish.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile.call(finish, shader, renderer);
    shadeArmour(shader, uniforms, transform, refined);
  };
  finish.customProgramCacheKey = () => `${source.customProgramCacheKey()}/armour`;
  return finish;
}

// Link one representative of an already visible program in a spare frame.
// The proxy is never drawn and holds no ownership of the source buffers.
export class ArmourPreparation {
  private readonly programs = new Map<
    object,
    { mesh: Mesh; release: () => void; ready: boolean }
  >();
  private readonly uniforms = new ArmourUniforms();
  private cursor = 0;
  prepare(
    gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    pacing: FramePacing,
    hulls: Map<string, Group>,
  ) {
    if (!hulls.size || !gl.extensions.has('KHR_parallel_shader_compile')) return;
    for (const entry of this.programs.values()) {
      if (entry.ready) continue;
      entry.ready = pacing.prepare(gl, scene, camera, entry.mesh);
      return;
    }
    if (this.programs.size >= 24) return;
    const slot = this.cursor++ % hulls.size;
    let index = 0;
    for (const root of hulls.values()) {
      if (index++ !== slot) continue;
      if (!root.visible) return;
      const model = root.getObjectByName('LOD0') ?? root.children[0];
      if (!model?.visible) return;
      const offer = (mesh: Mesh) => {
        const source = mesh.material;
        if (
          !(source instanceof MeshStandardMaterial) ||
          !gl.properties.has(source) ||
          source.customProgramCacheKey().endsWith('/armour')
        )
          return false;
        const { currentProgram } = gl.properties.get(source) as { currentProgram?: object };
        if (!currentProgram || this.programs.has(currentProgram)) return false;
        const material = armourMaterial(source, this.uniforms, new Matrix4(), { value: false });
        const proxy = new Mesh(mesh.geometry, material);
        const release = () => {
          material.dispose();
          source.removeEventListener('dispose', release);
          this.programs.delete(currentProgram);
        };
        source.addEventListener('dispose', release);
        this.programs.set(currentProgram, { mesh: proxy, release, ready: false });
        return true;
      };
      if (model instanceof Mesh) offer(model);
      else for (const child of model.children) if (child instanceof Mesh && offer(child)) break;
      return;
    }
  }
  dispose() {
    for (const entry of this.programs.values()) entry.release();
  }
}
