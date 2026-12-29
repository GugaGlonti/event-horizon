import {
  FrontSide,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  Vector3,
  Vector4,
} from 'three';
import { deckInputs, deckOcclusion } from './indirectShader';

// Only a complete, opaque batch can hide the planet. The lab can isolate
// individual parts, wireframe them or hide an entire ancestor.
function solid(mesh: Mesh, camera: PerspectiveCamera) {
  const m = mesh.material;
  const range = mesh.geometry.drawRange;
  if (
    !mesh.layers.test(camera.layers) ||
    range.start !== 0 ||
    range.count !== Infinity ||
    Array.isArray(m) ||
    !m.visible ||
    m.transparent ||
    m.opacity !== 1 ||
    !m.depthWrite ||
    !m.colorWrite ||
    m.alphaTest ||
    m.clippingPlanes?.length ||
    m.side !== FrontSide ||
    ('wireframe' in m && m.wireframe) ||
    ('alphaMap' in m && m.alphaMap) ||
    ('map' in m && m.map)
  )
    return false;
  let node: Object3D | null = mesh;
  while (node?.visible) node = node.parent;
  return !node;
}

interface Vault {
  mesh: Mesh;
  deck: Vector4;
  // Radius, lower edge, rear and front of the continuous upper lining.
  lining: Vector4;
}

export function planetCoverInputs() {
  return { ...deckInputs(), uVault: { value: new Vector4(0, 0, 0, 0) } };
}

// The eye is inside the cylinder in XY, even when approaching from beyond
// its open end. Solve for the positive exit along the finite camera ray.
// The lower wall, glass, ends and any geometry in front stay on normal depth.
export const planetOcclusion = /*glsl*/ `
${deckOcclusion}
uniform vec4 uVault;
bool behindPlanetCover(vec3 delta){
  if(uVault.x>0.){
    vec3 eye=(uCoverFrame*vec4(cameraPosition,1.)).xyz;
    vec3 ray=mat3(uCoverFrame)*delta;
    float a=dot(ray.xy,ray.xy);
    float b=dot(eye.xy,ray.xy);
    float c=uVault.x*uVault.x-dot(eye.xy,eye.xy);
    float t=(sqrt(b*b+a*c)-b)/max(a,1.e-10);
    vec3 hit=eye+ray*t;
    if(a>1.e-10 && t<1. && hit.y>uVault.y && hit.z>uVault.z && hit.z<uVault.w)return true;
  }
  return behindDeck(delta);
}
`;

// The terrain, water and sky share the deck ray test. Outside an enclosure
// the same test can use a solid landing apron without putting the pilot
// indoors or changing any light, shadow or reflection.
export class PlanetCover {
  readonly uniforms = planetCoverInputs();
  private readonly vaults = new Set<Vault>();
  private readonly aprons = new Set<InstancedMesh>();
  private readonly frame = new Matrix4();
  private readonly size = new Vector3();
  private readonly eye = new Vector3();
  private readonly local = new Vector3();

  private readonly interior: ReturnType<typeof deckInputs>;

  constructor(interior: ReturnType<typeof deckInputs>) {
    this.interior = interior;
  }

  mount(mesh: InstancedMesh) {
    this.aprons.add(mesh);
    return () => {
      this.aprons.delete(mesh);
    };
  }

  mountVault(vault: Vault) {
    this.vaults.add(vault);
    return () => {
      this.vaults.delete(vault);
    };
  }

  update(camera?: PerspectiveCamera) {
    const { uDeck, uCeiling, uDisc, uCoverFrame, uVault } = this.uniforms;
    uVault.value.setScalar(0);
    uDeck.value.copy(this.interior.uDeck.value);
    uCeiling.value.copy(this.interior.uCeiling.value);
    uDisc.value.copy(this.interior.uDisc.value);
    uCoverFrame.value.copy(this.interior.uCoverFrame.value);
    if (!camera || (!this.aprons.size && !this.vaults.size)) return;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const projection = camera.projectionMatrix.elements;
    const nearRadius =
      camera.near *
      Math.hypot(
        (1 + Math.abs(projection[8])) / projection[0],
        (1 + Math.abs(projection[9])) / projection[5],
        1,
      );

    for (const { mesh, deck, lining } of this.vaults) {
      if (!solid(mesh, camera)) continue;
      this.size.setFromMatrixScale(mesh.matrixWorld);
      if (
        Math.max(Math.abs(this.size.x - 1), Math.abs(this.size.y - 1), Math.abs(this.size.z - 1)) >
        1e-6
      )
        continue;
      this.frame.copy(mesh.matrixWorld).invert();
      this.local.copy(this.eye).applyMatrix4(this.frame);
      const { x, y, z } = this.local;
      // Keep at least a tenth of the radius to the wall. The finite approach
      // range also bounds the axial error of the inscribed polygon.
      if (
        nearRadius > 0.4 ||
        x * x + y * y >= (lining.x * 0.9) ** 2 ||
        y <= deck.y + 1 ||
        z < lining.z - 2 * lining.x ||
        z > lining.w + 2 * lining.x
      )
        continue;
      if (uDeck.value.x > 0 && !uCoverFrame.value.equals(this.frame)) continue;
      uCoverFrame.value.copy(this.frame);
      uDeck.value.copy(deck);
      uVault.value.copy(lining);
      return;
    }
    if (uDeck.value.x > 0) return;
    let nearest = 1600 ** 2;
    for (const mesh of this.aprons) {
      if (mesh.count !== 1 || !solid(mesh, camera)) continue;

      // Read the actual single box after propagation of the rotating body
      // and render origin. Keep the shader frame rigid and in metres.
      mesh.getMatrixAt(0, this.frame);
      this.frame.premultiply(mesh.matrixWorld);
      this.size.setFromMatrixScale(this.frame);
      const { x, y, z } = this.size;
      if (x < 2 || y <= 0 || z < 2) continue;
      this.frame.scale(this.size.set(1 / x, 1 / y, 1 / z)).invert();
      this.local.copy(this.eye).applyMatrix4(this.frame);
      const distance = this.local.lengthSq();
      if (distance >= nearest || this.local.y <= y / 2 + 0.4) continue;
      // Even at a wide FOV no near-plane corner may slice the top face.
      if (this.local.y <= y / 2 + nearRadius) continue;
      nearest = distance;
      // On a shallow approach the middle of the slab misses rays through
      // the far edge. Stay just inside the flat top and clear the 1.8%
      // bevel on both axes, plus the ray test's half-metre edge guard.
      uDeck.value.set(x * 0.48, y * 0.46, -z * 0.48, z * 0.48);
      uCoverFrame.value.copy(this.frame);
    }
  }
}
