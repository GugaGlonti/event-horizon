// Detached WebGL probe. No flight state, test-only controls or geometry enter the game.
import {
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { StarShadowPass } from '../src/engine/rendering/starShadow';
import { createSurfaceLight, lightSurface } from '../src/engine/rendering/surfaceLighting';
import { RenderOrigin } from '../src/engine/world/RenderOrigin';

import { terrainFragment } from '../src/features/planets/rendering/terrainMaterial';

export function runShadowFixture() {
  const renderer = new WebGLRenderer({ logarithmicDepthBuffer: true });
  renderer.setSize(129, 129);
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 2e7);
  const field = createSurfaceLight();
  field.uStarDirection.value.set(0, 1, 0);
  field.uStarIntensity.value = 3;
  field.uLightView.value = 1;
  const pass = new StarShadowPass(field);
  pass.configure(2, () => () => {});
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (shader) => lightSurface(shader, field);
  const terrain = rockySurface(field);
  const deck = new Mesh(new PlaneGeometry(30, 30), material);
  deck.rotation.x = -Math.PI / 2;
  const door = new Mesh(new BoxGeometry(6, 0.5, 6), material);
  door.userData.starCaster = 1;
  scene.add(new DirectionalLight(), deck, door);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const gridFrame = new RenderOrigin();
  const origin = gridFrame.position;
  // Look at the same deck point from both sides with the blocker above the camera.
  function sample(x, z, slide = 0, grid = 0, skip = '', anchor = 0) {
    origin.set(grid, 0, 0);
    deck.position.x = anchor - grid;
    door.position.set(anchor + slide - grid, 10, 0);
    camera.position.set(anchor + x - grid, 3, z);
    camera.lookAt(deck.position);
    scene.updateMatrixWorld();
    pass.render(renderer, scene, camera.position, origin, field.uStarDirection.value, skip, scene);
    renderer.render(scene, camera);
    gl.readPixels(64, 64, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return pixel[0];
  }
  try {
    const closed = sample(0, 7);
    const reverse = sample(7, 0);
    const open = sample(7, 0, 8);
    const rebase = sample(7, 0, 0, 1024);
    const edge = [175, 190, 202, 214, 228, 240].map((z) => sample(0, z));
    const reset = sample(0, 7, 0, 0, 'tunnel');
    const restored = sample(0, 7);
    // Cross a real grid boundary with the receiver 212 m from the eye, within
    // the blend band. At full boost the eye traverses the entire map in a frame.
    const crossing = (speed) =>
      [-1, 0, 1].map((frame) => {
        const x = (frame * speed) / 60;
        gridFrame.update(new Vector3(512 + x, 3, 212));
        return sample(x, 212, 0, origin.x, '', 512);
      });
    const walking = crossing(2);
    const boost = crossing(100000);
    deck.material = terrain;
    deck.rotation.x += 0.18;
    const terrainShade = sample(0, 7);
    const terrainLit = sample(0, 7, 8);
    deck.rotation.x -= 0.18;
    deck.material = material;
    pass.configure(0, () => null);
    door.userData.starShelter = [0, -10, 0, 6, 6, 6];
    const sheltered = sample(0, 7);
    const outside = sample(0, 7, 10);
    return {
      closed,
      reverse,
      open,
      rebase,
      edge,
      reset,
      restored,
      walking,
      boost,
      terrainShade,
      terrainLit,
      sheltered,
      outside,
    };
  } finally {
    pass.dispose();
    deck.geometry.dispose();
    door.geometry.dispose();
    material.dispose();
    terrain.dispose();
    renderer.dispose();
  }
}

// Feed a known sloping rock surface into the production terrain fragment shader.
// Keep relief, clouds, atmosphere and the ship approximation out of this comparison.
function rockySurface(field) {
  return new ShaderMaterial({
    defines: { TERRAIN_TYPE: '4.0' },
    fragmentShader: terrainFragment,
    uniforms: {
      ...field,
      uLight: field.uStarDirection,
      uLocalLight: field.uStarDirection,
      uLightData: { value: new Vector3(1, 0, 0) },
      uTerrainWeight: { value: 1 },
      uRadius: { value: 100000 },
      uStone: { value: new Vector3(0.65, 0.65, 0.65) },
      uStarlight: { value: new Vector3(1, 1, 1) },
      uCloudNoise: { value: null },
      uDetail: { value: null },
      uPackedBrush: { value: null },
      uRegionTexture: { value: null },
      uRegionPrevious: { value: null },
    },
    vertexShader: `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vNormal,vPosition,vBody,vRadial,vBodyNormal;
    varying float vUrban,vElevation,vWetness;
    varying vec4 vCover,vClimate,vSky;
    varying vec3 vTransmission;
    void main(){
      vPosition=(modelMatrix*vec4(position,1.)).xyz;
      vBody=vPosition+vec3(0.,100000.,0.);
      vRadial=vec3(0.,1.,0.);
      vBodyNormal=vNormal=normalize(mat3(modelMatrix)*normal);
      vCover=vec4(0.,1.,0.,0.);
      vClimate=vec4(0.);
      vUrban=vElevation=vWetness=0.;
      vTransmission=vec3(1.);
      vSky=vec4(0.,0.,0.,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(vPosition,1.);
      #include <logdepthbuf_vertex>
    }`,
  });
}
