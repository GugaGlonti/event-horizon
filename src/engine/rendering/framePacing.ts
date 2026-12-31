import type { Camera, Material, Object3D, Scene, WebGLRenderer } from 'three';

interface PreparedProgram {
  cacheKey: string;
  isReady(): boolean;
  getUniforms(): unknown;
}

interface MaterialState {
  currentProgram?: PreparedProgram;
  programs?: Map<string, PreparedProgram>;
}

type PreparationRenderer = Pick<WebGLRenderer, 'getRenderTarget' | 'compile'> & {
  extensions: Pick<WebGLRenderer['extensions'], 'has'>;
  properties: Pick<WebGLRenderer['properties'], 'has' | 'get'>;
};

/** CPU time from flight advance through main submission. Never feeds the simulation clock. */
export class FramePacing {
  private start = 0;
  private submissions = 0;
  private readonly pending = new WeakMap<Object3D, Map<Material, PreparedProgram>>();
  private recent = 0;
  private resumed = false;
  private canPrepare = false;

  get mainFrames() {
    return this.submissions;
  }

  begin(now: number, active: boolean) {
    // Don't spend a newly resumed frame on deferred work.
    this.resumed = this.start > 0 && now - this.start >= 50;
    this.canPrepare = active && this.start > 0 && !this.resumed && this.recent < 10;
    this.start = now;
  }

  finish(now: number) {
    this.submissions++;
    // Respond to a spike immediately, recover over a few ordinary frames.
    this.recent = Math.max(now - this.start, this.recent * 0.75);
  }

  uploads(cap: number, oldestMs: number, required: boolean) {
    // Keep roots and handoffs moving. Even under sustained CPU pressure an
    // optional patch can only wait four refresh intervals at the front.
    if (cap <= 0) return 0;
    if (this.resumed || this.recent >= 13) return required || oldestMs >= 64 ? 1 : 0;
    return this.recent >= 9 ? 1 : cap;
  }

  /** A procedural template and a shader link share the same spare slot. */
  claimPreparation() {
    if (!this.canPrepare || performance.now() - this.start >= 8) return false;
    this.canPrepare = false;
    return true;
  }

  /** Submit one small mounted variant before its first draw. No deferred callbacks:
   * diversion or unmount simply stops offering the object. Three owns the program. */
  prepare(
    renderer: PreparationRenderer,
    scene: Scene,
    camera: Camera,
    object: Object3D,
    compile?: () => Set<Material>,
  ) {
    if (!this.canPrepare || renderer.getRenderTarget()) return false;
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return true;
    if (!this.claimPreparation()) return false;
    const pending = this.pending.get(object);
    if (!pending) {
      const materials = compile ? compile() : renderer.compile(object, camera, scene);
      const programs = new Map<Material, PreparedProgram>();
      // An active hull switches back to its ordinary lights on the same frame.
      // Keep the specific alternate program, not whatever is current next time.
      for (const material of materials) {
        const { currentProgram } = renderer.properties.get(material) as MaterialState;
        if (currentProgram) programs.set(material, currentProgram);
      }
      if (!programs.size) return true;
      this.pending.set(object, programs);
      return false;
    }

    // Three r182 defers uniform and attribute discovery until the first draw.
    // Only inspect a still-owned material on a subsequent offer. Unlike
    // compileAsync, this can't poll a disposed program after a reset.
    for (const [material, program] of pending) {
      if (renderer.properties.has(material)) {
        const state = renderer.properties.get(material) as MaterialState;
        if (state.currentProgram === program || state.programs?.get(program.cacheKey) === program) {
          if (!program.isReady()) return false;
          program.getUniforms();
        }
      }
      pending.delete(material);
      break;
    }
    if (pending.size) return false;
    this.pending.delete(object);
    return true;
  }
}
