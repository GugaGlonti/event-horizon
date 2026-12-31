import {
  Box3,
  Color,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';

const vertexLimit = 24000;
const point = new Vector3(),
  contact = new Vector3(),
  centre = new Vector3(),
  local = new Matrix4(),
  inverse = new Matrix4();
const fallback = new Color('#798592');

/** Read one resident hull LOD while its slot still belongs to the lost ship.
 * The copy is bounded and independent of the model's later eviction or reuse. */
export class HullBreakup {
  readonly positions = new Float32Array(vertexLimit * 3);
  readonly centres = new Float32Array(vertexLimit * 3);
  readonly colors = new Float32Array(vertexLimit * 3);
  readonly rotation = new Quaternion();
  readonly anchor = new Vector3();
  readonly velocity = new Vector3();
  readonly bounds = new Box3();
  readonly extent = new Vector3();
  readonly center = new Vector3();
  readonly rupture = new Vector3();
  readonly blasts = Array.from({ length: 6 }, () => new Vector3());
  readonly uniforms = {
    uAge: { value: 0 },
    uScale: { value: 1 },
    uRupture: { value: this.rupture },
  };
  count = 0;
  time = -Infinity;
  local = false;
  dirty = false;

  capture(
    root: Object3D,
    position: readonly [number, number, number],
    scale: number,
    time: number,
    own: boolean,
    strike?: readonly [number, number, number],
  ) {
    root.updateWorldMatrix(true, true);
    const hull = root.getObjectByName('LOD2') ?? root.getObjectByName('LOD0') ?? root.children[0];
    this.count = 0;
    this.velocity.set(0, 0, 0);
    this.bounds.makeEmpty();
    if (!hull) return;
    inverse.copy(root.matrixWorld).invert();
    this.anchor.fromArray(position);
    this.time = time;
    this.local = own;
    this.uniforms.uScale.value = scale;
    // Sample all materials proportionally if a capital mesh exceeds the pool.
    // Taking only the first triangles can discard the entire stern or one wing.
    let triangles = 0;
    hull.traverse((child) => {
      if (child instanceof Mesh)
        triangles += Math.floor(
          (child.geometry.index?.count ?? child.geometry.getAttribute('position')?.count ?? 0) / 3,
        );
    });
    let cursor = 0;
    const stride = Math.max(1, (triangles * 3) / vertexLimit);
    hull.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const geo = child.geometry,
        attribute = geo.getAttribute('position'),
        index = geo.index;
      if (!attribute) return;
      const color =
        child.material instanceof MeshStandardMaterial ? child.material.color : fallback;
      local.multiplyMatrices(inverse, child.matrixWorld);
      const n = index?.count ?? attribute.count;
      const paint = geo.getAttribute('color');
      for (let j = 0; j + 2 < n && this.count + 3 <= vertexLimit; j += 3) {
        if (cursor >= 1) {
          cursor--;
          continue;
        }
        cursor += stride - 1;
        for (let v = j; v < j + 3; v++) {
          const vertex = index ? index.getX(v) : v;
          point.fromBufferAttribute(attribute, vertex).applyMatrix4(local);
          this.bounds.expandByPoint(point);
          point.toArray(this.positions, this.count * 3);
          if (paint) centre.fromBufferAttribute(paint, vertex).toArray(this.colors, this.count * 3);
          else color.toArray(this.colors, this.count * 3);
          this.count++;
        }
      }
    });
    this.bounds.getSize(this.extent);
    this.bounds.getCenter(this.center);
    // Keep outboard assemblies in broad pieces. Break the central spine into
    // shorter sections, using this particular hull's measured width and length.
    const w = Math.max(0.01, this.extent.x),
      h = Math.max(0.01, this.extent.y),
      l = Math.max(0.01, this.extent.z);
    const sections = scale > 1 ? 9 : 5;
    // The authoritative contact can lie outside the visible hull. Find the
    // closest occupied section instead of starting the rupture in empty space.
    if (strike)
      contact
        .fromArray(strike)
        .sub(this.anchor)
        .applyQuaternion(this.rotation.copy(root.quaternion).invert());
    else contact.copy(this.center);
    this.rotation.copy(root.quaternion);
    let closest = Infinity;
    for (let i = 0; i < this.count * 3; i += 9) {
      centre.set(0, 0, 0);
      for (let j = 0; j < 9; j += 3) centre.add(point.fromArray(this.positions, i + j));
      centre.multiplyScalar(1 / 3).sub(this.center);
      const distance = point.copy(centre).add(this.center).distanceToSquared(contact);
      const wing = Math.abs(centre.x) > w * 0.23;
      const step = l / (wing ? Math.ceil(sections * 0.56) : sections);
      centre
        .set(
          wing ? Math.sign(centre.x) * w * 0.34 : Math.round(centre.x / (w * 0.23)) * w * 0.23,
          Math.round(centre.y / (h * 0.55)) * h * 0.55,
          Math.round(centre.z / step) * step,
        )
        .add(this.center);
      if (distance < closest) {
        closest = distance;
        this.blasts[0]?.copy(centre);
      }
      for (let j = 0; j < 9; j += 3) centre.toArray(this.centres, i + j);
    }
    const first = this.blasts[0];
    if (first) this.rupture.copy(first);
    // Start at the breach, then ignite successive spots on the actual mesh.
    // Spread the charges out so thin wings and long cargo bays are represented.
    for (let j = 1; j < this.blasts.length; j++) {
      let widest = -1;
      for (let i = 0; i < this.count * 3; i += 9) {
        point.fromArray(this.centres, i);
        let gap = Infinity;
        for (let k = 0; k < j; k++) {
          const site = this.blasts[k];
          if (site) gap = Math.min(gap, point.distanceToSquared(site));
        }
        if (gap > widest) {
          widest = gap;
          this.blasts[j]?.copy(point);
        }
      }
    }
    this.blasts.sort(
      (a, b) => a.distanceToSquared(this.rupture) - b.distanceToSquared(this.rupture),
    );
    this.dirty = true;
  }
}
export const wreckVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 aCentre,aPaint;
  uniform float uAge,uScale;
  uniform vec3 uRupture;
  varying vec3 vPaint,vPosition;
  varying float vHeat;
  vec3 hash(vec3 p){
    p=fract((p+17.9)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }
  void main(){
    vec3 spin=hash(aCentre/uScale)-.5;
    vec3 axis=normalize(spin+.0001);
    float capital=step(2.,uScale);
    float reach=min(distance(aCentre,uRupture)/uScale,10.);
    float t=max(0.,uAge-reach*mix(.061,.144,capital));
    float inertia=mix(1.,.51,capital);
    float angle=t*inertia*(1.15+spin.y*1.83);
    vec3 p=position-aCentre;
    p=p*cos(angle)+cross(axis,p)*sin(angle)+axis*dot(axis,p)*(1.-cos(angle));
    vec3 velocity=normalize(aCentre/uScale+spin*1.28)*(1.38+spin.x*1.97)*inertia;
    p+=aCentre+velocity*t*uScale;
    vPosition=(modelViewMatrix*vec4(p,1.)).xyz;
    vPaint=aPaint;
    vHeat=(spin.z+.5)*smoothstep(0.,.14,t)*exp(-.51*t);
    gl_Position=projectionMatrix*vec4(vPosition,1.);
    #include <logdepthbuf_vertex>
  }`;

export const wreckFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 vPaint,vPosition;
  varying float vHeat;
  uniform float uAge;
  void main(){
    #include <logdepthbuf_fragment>
    vec3 n=normalize(cross(dFdx(vPosition),dFdy(vPosition)));
    float light=.18+.75*max(0.,dot(n,normalize(vec3(-.6,.8,.2))));
    vec3 ember=vec3(1.,.18,.014)*vHeat*vHeat*2.1;
    gl_FragColor=vec4((vPaint+.045)*light+ember,1.-smoothstep(3.55,5.25,uAge));
    #include <colorspace_fragment>
  }`;
