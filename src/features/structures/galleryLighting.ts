import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MeshStandardMaterial,
  PMREMGenerator,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Lighting, Shop, Style } from './fabrication';
import { floorReflection } from './floorReflection';
import { surfaceInputs, surfaceLight } from './gallerySurfaces';
import { pilotShadow } from './pilotShadow';

export function rigLights(light: Lighting, style: Style) {
  const rig = new Group();
  const day = light === 'Daylight';
  const dark = light === 'Blackout';
  const alarm = light === 'Emergency';
  const orbit = style === 'Solara Orbital',
    haven = style === 'Pelagos Haven';
  const sky = new HemisphereLight(
    day && !orbit ? '#e4f0ff' : '#8cb9fe',
    day ? '#cf916a' : '#5f4756',
    dark ? 0.07 : day ? 0.54 : 0.27,
  );
  const key = new DirectionalLight(
    alarm ? '#ff3e21' : orbit ? '#ffc588' : haven ? '#fff0cf' : '#ffce99',
    dark ? 0.025 : day ? (orbit ? 1.23 : 2.24) : 0.84,
  );
  key.position.set(-6, 4.6, 2.4);
  const edge = new DirectionalLight(
    day && !orbit ? '#ffe9d5' : '#699eff',
    dark ? 0.088 : alarm ? 0.31 : orbit ? 0.82 : day ? 1.49 : 0.81,
  );
  edge.position.set(-4, 2, -5);
  rig.add(sky, key, edge);
  return rig;
}

export function studio(gl: WebGLRenderer, scene: Scene) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(gl);
  const env = pmrem.fromScene(room, 0.014);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  return () => {
    scene.environment = null;
    env.dispose();
  };
}

export function galleryFinish(shop: Shop, walk: boolean, grain: Texture) {
  const reflection = walk ? floorReflection() : null;

  const { light, style, materials } = shop;
  const shadow = walk && style !== 'Solara Orbital' && light === 'Daylight' ? pilotShadow() : null;
  const emergency = light === 'Emergency';
  const dark = light === 'Blackout';
  const warm = new Color(emergency ? '#ff2010' : '#ff922c').multiplyScalar(dark ? 0.018 : 1);
  const sun = new Color(style === 'Pelagos Haven' ? '#ffedc2' : '#ffbb7d');
  const rail = new Color(emergency ? '#ff3416' : '#2adcf5');
  for (const mat of Object.values(materials)) {
    if (!(mat instanceof MeshStandardMaterial)) continue;
    const deck = mat === materials.deck;
    const flags = [
      deck && 'DECK',
      deck && walk && 'REFLECT_DECK',
      mat === materials.steel && 'METAL_SHEET',
      mat === materials.enamel && 'ENAMEL',
      mat === materials.glass && 'PANES',
      mat === materials.matte && 'UPHOLSTERY',
      walk && 'GALLERY',
      walk && light === 'Daylight' && style !== 'Solara Orbital' && 'SUNLIT',
      style === 'Solara Orbital' && 'ORBITAL',
      style === 'Pelagos Haven' && 'SKYLIGHT',
    ]
      .filter(Boolean)
      .map((key) => `#define ${key}\n`)
      .join('');
    mat.customProgramCacheKey = () => flags;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWarm = { value: warm };
      shader.uniforms.uSun = { value: sun };
      shader.uniforms.uRail = { value: rail };
      shader.uniforms.uBrush = { value: grain };
      if (deck && shadow) {
        shader.uniforms.uPilotMatrix = { value: shadow.matrix };
        shader.uniforms.uPilotMap = { value: shadow.texture };
        shader.uniforms.uPilotWeight = shadow.strength;
      }
      if (deck && reflection) {
        shader.uniforms.uFloorLevel = reflection.height;
        shader.uniforms.uFloorMatrix = { value: reflection.matrix };
        shader.uniforms.uFloor = { value: reflection.texture };
      }
      shader.vertexShader =
        `
       attribute float profile;
       varying vec3 galleryPos;
       varying vec4 part;
     ` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
       #include <project_vertex>
       galleryPos=(modelMatrix*vec4(transformed,1.)).xyz;
       part=vec4(position,profile);
     `,
        );
      shader.fragmentShader =
        flags +
        surfaceInputs +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `${surfaceLight}\n#include <opaque_fragment>`,
        );
    };
  }
  return {
    reflection,
    shadow,
    dispose() {
      shadow?.dispose();
      reflection?.dispose();
    },
  };
}
