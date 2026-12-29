import {
  type BufferGeometry,
  DepthTexture,
  DoubleSide,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  NearestFilter,
  type Object3D,
  OrthographicCamera,
  RedFormat,
  Scene,
  UnsignedShortType,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { createShadowDepthMaterial } from './shadowDepth';

const halfWidth = 240;
const depth = 1440;
export const shadowTiers = [
  { size: 0, batches: 0 },
  { size: 512, batches: 8 },
  { size: 1024, batches: 12 },
  { size: 1024, batches: 16 },
] as const;

export function shadowInputs(source?: ShadowInputs) {
  return {
    uStarDepth: source?.uStarDepth ?? { value: null as DepthTexture | null },
    uStarProjection: source?.uStarProjection ?? { value: new Matrix4() },
    // reciprocal map edge, world metres per texel, filter radius, player included
    uStarMap: source?.uStarMap ?? { value: new Vector4() },
    uShelter: source?.uShelter ?? { value: new Matrix4().multiplyScalar(0) },
  };
}
interface ShadowInputs {
  uStarDepth: { value: DepthTexture | null };
  uStarProjection: { value: Matrix4 };
  uStarMap: { value: Vector4 };
  uShelter: { value: Matrix4 };
}

// The map stores hardware depth, not the logarithmic fragment depth of the flight camera.
// Return visibility and the weight with which this map replaces approximate shadows.
export const starShadowGLSL = /* glsl */ `
uniform sampler2D uStarDepth;
uniform mat4 uStarProjection, uShelter;
uniform vec4 uStarMap;
float starWeight(vec3 clip) {
  return 1.-smoothstep(.76,.985,max(max(abs(clip.x),abs(clip.y)),abs(clip.z)*2.));
}
vec2 starShadow(vec3 p,float cosine) {
  float coarse=1.;
  if (uShelter[3].w>0.) {
    vec3 enclosure=abs((uShelter*vec4(p,1.)).xyz);
    coarse=mix(.08,1.,smoothstep(.78,1.,max(max(enclosure.x,enclosure.y),enclosure.z)));
  }
  if(uStarMap.x==0.)return vec2(coarse,0.);
  vec3 clip=(uStarProjection*vec4(p,1.)).xyz;
  float weight=starWeight(clip);
  if(weight<=0.)return vec2(coarse,0.);
  vec3 uvz=.5+.5*clip;
  float tilt=1.-clamp(cosine,0.,1.);
  float slope=sqrt(tilt*(2.-tilt))/max(.10,1.-tilt);
  float bias=(.14+1.23*slope)*uStarMap.y/${depth}.;
  vec2 texel=uvz.xy/uStarMap.x-.5;
  vec2 f=fract(texel);
  vec2 base=(floor(texel)+.5)*uStarMap.x;
  vec4 samples=vec4(
    texture(uStarDepth,base).r,
    texture(uStarDepth,base+vec2(uStarMap.x,0.)).r,
    texture(uStarDepth,base+vec2(0.,uStarMap.x)).r,
    texture(uStarDepth,base+uStarMap.xx).r);
  vec4 light=step(vec4(uvz.z-bias),samples);
  float visible=mix(mix(light.x,light.y,f.x),mix(light.z,light.w,f.x),f.y);
  if(uStarMap.z>1.){
    vec2 h=uStarMap.xx*.95;
    vec4 taps=vec4(texture(uStarDepth,uvz.xy+h).r,texture(uStarDepth,uvz.xy-h).r,
      texture(uStarDepth,uvz.xy+vec2(h.x,-h.y)).r,texture(uStarDepth,uvz.xy+vec2(-h.x,h.y)).r);
    visible=mix(visible,dot(step(vec4(uvz.z-bias*1.5),taps),vec4(.25)),.35);
  }
  return vec2(mix(coarse,visible,weight),weight);
}`;

type Point = Pick<Vector3, 'x' | 'y' | 'z'>;
export class StarProjection {
  readonly camera = new OrthographicCamera(
    -halfWidth,
    halfWidth,
    halfWidth,
    -halfWidth,
    1,
    depth + 1,
  );
  readonly matrix = new Matrix4();
  private readonly axis = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly center = new Vector3();
  fit(eye: Vector3, origin: Point, ray: Vector3, size: number) {
    const { camera, axis, right, up, center } = this;
    // Snap logical coordinates in a light basis independent of the pilot's orientation.
    axis.copy(ray).normalize();
    up.set(0, 1, 0);
    if (Math.abs(axis.y) > 0.98) up.set(0, 0, 1);
    right.crossVectors(up, axis).normalize();
    up.crossVectors(axis, right);
    center.set(eye.x + origin.x, eye.y + origin.y, eye.z + origin.z);
    const step = (2 * halfWidth) / size;
    const x = center.dot(right),
      y = center.dot(up),
      z = center.dot(axis);
    camera.position
      .copy(eye)
      .addScaledVector(right, Math.round(x / step) * step - x)
      .addScaledVector(up, Math.round(y / step) * step - y)
      .addScaledVector(axis, Math.round(z / step) * step - z + depth / 2 + 1);
    camera.quaternion.setFromRotationMatrix(this.matrix.makeBasis(right, up, axis));
    camera.updateMatrixWorld();
    return this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
}

export function starMapBytes(size: number) {
  // R8 colour attachment required by Three r182 and unsigned 16-bit depth, no mipmaps.
  return size * size * 3;
}

export class StarShadowPass {
  readonly projection = new StarProjection();
  private readonly scene = new Scene();
  private readonly depthMaterial = createShadowDepthMaterial();
  private readonly frustum = new Frustum();
  private readonly viewport = new Vector4();
  private readonly scissor = new Vector4();
  private readonly lastProjection = new Matrix4();
  private readonly previous: Array<{
    mesh: Mesh | null;
    geometry: BufferGeometry | null;
    matrix: Matrix4;
    version: number;
  }> = Array.from({ length: 16 }, () => ({
    mesh: null,
    geometry: null,
    matrix: new Matrix4(),
    version: -1,
  }));
  private readonly proxy = new WeakMap<Mesh, Mesh>();
  private target: WebGLRenderTarget | null = null;
  private release: (() => void) | null = null;
  private limit = 0;
  private busy = false;

  // Use the previous main and auxiliary draws, excluding this pass, to avoid feedback.
  // Reserve six batches for enclosing structure in a busy view. Restore detail only
  // after enough headroom returns to avoid toggling as city blocks stream in.
  setSceneDraws(draws: number) {
    this.busy = draws > (this.busy ? 148 : 160);
  }
  private priorCount = 0;
  private previousWorld: object | null = null;
  private fallback = 'inactive';
  private requested = 0;
  private readonly shelterMatrix = new Matrix4();
  private readonly offset = new Vector3();
  private shelterDistance = Infinity;
  private readonly eye = new Vector3();
  readonly stats = {
    size: 0,
    bytes: 0,
    draws: 0,
    triangles: 0,
    updates: 0,
    casters: 0,
    reason: 'inactive',
  };
  private readonly inputs: ShadowInputs;
  constructor(inputs: ShadowInputs) {
    this.inputs = inputs;
    if (import.meta.env.DEV) this.scene.userData.profilePass = 'shadow';
    this.scene.matrixWorldAutoUpdate = false;
    this.depthMaterial.side = DoubleSide;
    this.depthMaterial.colorWrite = false;
    this.scene.overrideMaterial = this.depthMaterial;
  }
  configure(level: number, reserve: (bytes: number) => (() => void) | null) {
    this.free();

    const tier = shadowTiers[level] ?? shadowTiers[0];
    this.requested = tier.size;
    this.limit = tier.batches;
    this.fallback = this.stats.reason = level ? 'budget' : 'low';
    for (let n = tier.size; n >= 512; n /= 2) {
      const bytes = starMapBytes(n);
      const release = reserve(bytes);
      if (!release) continue;
      this.release = release;
      try {
        const texture = new DepthTexture(n, n, UnsignedShortType);
        texture.minFilter = texture.magFilter = NearestFilter;
        this.target = new WebGLRenderTarget(n, n, {
          format: RedFormat,
          depthTexture: texture,
          minFilter: NearestFilter,
          magFilter: NearestFilter,
          generateMipmaps: false,
        });
        this.stats.size = n;
        this.stats.bytes = bytes;
        if (n < tier.size) this.limit = 8;
        break;
      } catch {
        this.free();
      }
    }
  }
  yieldToTerrain(reserve: (bytes: number) => (() => void) | null, root: boolean) {
    if (!this.target || (this.target.width <= 512 && !root)) return;
    const requested = this.requested;
    const next = this.target.width > 512 ? 1 : 0;
    this.configure(next, reserve);
    this.requested = requested;
    this.fallback = this.stats.reason = 'terrain priority';
  }
  private free() {
    this.inputs.uStarDepth.value = null;
    this.inputs.uStarMap.value.set(0, 0, 0, 0);
    this.inputs.uShelter.value.elements[15] = 0;
    this.target?.dispose();
    this.target = null;
    this.release?.();
    this.release = null;
    this.stats.bytes = this.stats.size = 0;
    this.invalidate();
  }
  private invalidate() {
    for (const entry of this.previous) {
      entry.mesh = null;
      entry.geometry = null;
    }
    this.priorCount = 0;
    this.previousWorld = null;
  }
  dispose() {
    this.free();
    this.depthMaterial.dispose();
  }
  // Borrow only opaque leaf batches. Never reparent the originals or test against
  // the viewer frustum. Lower priority numbers denote enclosing structure.
  private readonly collect = (object: Object3D) => {
    if (!(object instanceof Mesh)) return;
    const priority: number = object.userData.starCaster;
    if (!priority) return;
    const bounds: readonly number[] | undefined = object.userData.starShelter;
    if (bounds) {
      const [x = 0, y = 0, z = 0, w = 1, h = 1, d = 1] = bounds;
      const inverse = this.shelterMatrix.copy(object.matrixWorld).invert();
      const distance = this.offset
        .copy(this.eye)
        .applyMatrix4(inverse)
        .sub(this.offsetCenter.set(x, y, z))
        .lengthSq();
      if (distance < this.shelterDistance) {
        this.shelterDistance = distance;
        this.inputs.uShelter.value
          .makeScale(1 / w, 1 / h, 1 / d)
          .multiply(this.translation.makeTranslation(-x, -y, -z))
          .multiply(inverse);
      }
    }
    if (
      !this.target ||
      object.children.length ||
      Array.isArray(object.material) ||
      !object.material.visible ||
      (object.material.transparent && !object.userData.starProxy) ||
      object.material.opacity <= 0 ||
      (object instanceof InstancedMesh && !object.count)
    )
      return;
    // Instance transforms on the lifts move outside the initial Three bounds.
    // City footprints use a camera-facing plane with a different extent from the proxy.
    if (object.userData.starRadius) {
      const center = this.offset.setFromMatrixPosition(object.matrixWorld);
      if (this.eye.distanceToSquared(center) > (object.userData.starRadius + 800) ** 2) return;
    } else if (!this.frustum.intersectsObject(object)) return;
    let mesh = object;
    if (object.userData.starProxy) {
      let proxy = this.proxy.get(object);
      if (!proxy) {
        proxy =
          object instanceof InstancedMesh
            ? new InstancedMesh(object.userData.starProxy, this.depthMaterial, 0)
            : new Mesh(object.userData.starProxy, this.depthMaterial);
        proxy.frustumCulled = object.frustumCulled;
        this.proxy.set(object, proxy);
      }
      // Share the live instance buffer. The visible batch owns and disposes it.
      if (proxy instanceof InstancedMesh && object instanceof InstancedMesh) {
        proxy.instanceMatrix = object.instanceMatrix;
        proxy.count = object.count;
        proxy.boundingSphere = object.boundingSphere;
      }
      proxy.geometry = object.userData.starProxy;
      proxy.matrixWorld.copy(object.matrixWorld);
      proxy.userData.starCaster = priority;
      mesh = proxy;
    }
    const list = this.scene.children;
    const limit = this.busy ? Math.min(6, this.limit) : this.limit;
    let i = list.length;
    while (i > 0 && (list[i - 1]?.userData.starCaster ?? 0) > priority) i--;
    if (i >= limit) return;
    if (list.length === limit) list.pop();
    for (let j = list.length; j > i; j--) list[j] = list[j - 1] as Object3D;
    list[i] = mesh;
  };
  private readonly translation = new Matrix4();
  private readonly offsetCenter = new Vector3();

  render(
    gl: WebGLRenderer,
    world: Scene,
    eye: Vector3,
    origin: Point,
    ray: Vector3,
    skip: string,
    system: object,
  ) {
    const { stats, inputs, projection, target, scene } = this;
    stats.draws = stats.triangles = stats.casters = 0;
    inputs.uStarMap.value.set(0, 0, 0, 0);
    inputs.uShelter.value.elements[15] = 0;
    if (skip) {
      stats.reason = skip;
      this.invalidate();
      return;
    }
    this.eye.copy(eye);
    this.shelterDistance = Infinity;
    if (target)
      this.frustum.setFromProjectionMatrix(projection.fit(eye, origin, ray, target.width));
    world.traverseVisible(this.collect);
    if (!target) {
      stats.reason = this.fallback;
      return;
    }
    const list = scene.children;
    const count = list.length;
    stats.casters = count;
    if (!count) {
      stats.reason = 'empty';
      this.invalidate();
      return;
    }
    let dirty =
      system !== this.previousWorld ||
      count !== this.priorCount ||
      !this.lastProjection.equals(projection.matrix);
    let player = false;
    for (let i = 0; i < count; i++) {
      const mesh = list[i] as Mesh;
      const state = this.previous[i];
      if (!state) continue;
      const version = mesh instanceof InstancedMesh ? mesh.instanceMatrix.version : 0;
      if (mesh.userData.starPlayer) player = true;
      if (
        mesh !== state.mesh ||
        mesh.geometry !== state.geometry ||
        version !== state.version ||
        !state.matrix.equals(mesh.matrixWorld)
      ) {
        dirty = true;
        state.mesh = mesh;
        state.geometry = mesh.geometry;
        state.matrix.copy(mesh.matrixWorld);
        state.version = version;
      }
    }
    for (let i = count; i < this.priorCount; i++) {
      const old = this.previous[i];
      if (old) {
        old.mesh = null;
        old.geometry = null;
      }
    }
    this.priorCount = count;
    this.previousWorld = system;
    this.lastProjection.copy(projection.matrix);
    stats.reason =
      target.width < this.requested ? 'budget reduced' : this.busy ? 'draw pressure' : 'active';
    try {
      if (dirty) {
        this.draw(gl, target);
        stats.updates++;
        stats.draws = gl.info.render.calls;
        stats.triangles = gl.info.render.triangles;
      }
      inputs.uStarProjection.value.copy(projection.matrix);
      inputs.uStarDepth.value = target.depthTexture;
      inputs.uStarMap.value.set(
        1 / target.width,
        (2 * halfWidth) / target.width,
        this.limit === 16 ? 2 : 1,
        Number(player),
      );
    } catch (error) {
      this.free();
      this.fallback = stats.reason = 'unavailable';
      console.warn('Local shadow map unavailable', error);
    } finally {
      list.length = 0;
    }
  }
  private draw(gl: WebGLRenderer, target: WebGLRenderTarget) {
    const old = gl.getRenderTarget(),
      face = gl.getActiveCubeFace(),
      mip = gl.getActiveMipmapLevel();
    const test = gl.getScissorTest();
    gl.getViewport(this.viewport);
    gl.getScissor(this.scissor);
    try {
      gl.setRenderTarget(target);
      gl.clear(false, true, false);
      gl.render(this.scene, this.projection.camera);
    } finally {
      gl.setRenderTarget(old, face, mip);
      if (!old) {
        gl.setViewport(this.viewport);
        gl.setScissor(this.scissor);
        gl.setScissorTest(test);
      }
    }
  }
}
