// Compare the CPU approximation used by local materials with the terrain's
// production GLSL noise and cloud banks. Only the test reads pixels back.
import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { bodyRotation, surfaceDirection } from '../src/engine/planetary/coordinates';
import { weatherPhase } from '../src/engine/planetary/environment';
import { SYSTEMS } from '../src/engine/world/systems';
import { celestialNoise } from '../src/features/planets/rendering/celestialNoise';
import { createCloudNoise } from '../src/features/planets/rendering/cloudNoise';
import { weatherBands } from '../src/features/planets/rendering/cloudPolicy';
import { LocalAtmosphere } from '../src/features/planets/rendering/localAtmosphere';
import { stormField } from '../src/features/planets/rendering/stormField';

export function checkCloudShade() {
  const body = SYSTEMS.find((s) => s.id === 'solara').bodies.find((b) => b.id === 'pelagos');
  const renderer = new WebGLRenderer();
  renderer.setSize(1, 1);
  const noise = createCloudNoise();
  const time = 3447;
  const point = new Vector3(),
    sun = new Vector3(-1, 0, 0);
  const material = new ShaderMaterial({
    uniforms: {
      radial: { value: point },
      sun: { value: sun },
      radius: { value: body.radius },
      seed: { value: (body.surface.seed % 1024) * 0.63 },
      cover: { value: body.climate.cloudCover },
      seconds: { value: time },
      phase: { value: (weatherPhase(body, time) % 1) * 2 * Math.PI },
      uWeatherBands: { value: weatherBands(body, time, new Vector4()) },
      uCloudNoise: { value: noise },
    },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
    ${celestialNoise}
    ${stormField}
    uniform vec3 radial,sun;
    uniform float radius,seed,cover,seconds,phase;
    void main(){
      float storm=stormAt(radial,phase);
      float drift=(2100.+storm*980.)/radius/max(.26,dot(radial,sun));
      vec3 p=normalize(radial+sun*drift);
      gl_FragColor=vec4(bankShadow(p,radius,seed,vec2(seconds,phase),cover),storm,0.,1.);
    }`,
  });
  const plane = new Mesh(new PlaneGeometry(2, 2), material);
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  scene.add(plane);
  const gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    air = new LocalAtmosphere();
  const rotation = bodyRotation(body, time);
  const results = [];
  try {
    for (let i = 0; i < 16; i++) {
      point.copy(surfaceDirection(0.018, 2.1 + i * 0.019));
      air.sample(
        body,
        time,
        point.clone().applyQuaternion(rotation),
        sun.clone().applyQuaternion(rotation),
        0,
        true,
      );
      renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      results.push({
        bank: air.shade / 0.44,
        renderedBank: pixel[0] / 255,
        storm: air.storm,
        renderedStorm: pixel[1] / 255,
      });
    }
    return results;
  } finally {
    plane.geometry.dispose();
    material.dispose();
    noise.dispose();
    renderer.dispose();
  }
}
