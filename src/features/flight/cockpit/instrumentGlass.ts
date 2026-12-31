import { CanvasTexture, type Color, MeshStandardMaterial, type Vector4 } from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';
import type { FlightLighting } from '@/engine/rendering/flightLighting';
import { lightSurface } from '@/engine/rendering/surfaceLighting';

// A separate linear mask keeps the scuffs fixed to the glass while the
// telemetry changes beneath it. Mipmaps filter the hairlines at small sizes.
function wearMask(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Cockpit glass requires a canvas context');
  const random = seededRandom(90317);
  c.fillStyle = '#000';
  c.fillRect(0, 0, width, height);
  c.fillStyle = c.strokeStyle = '#fff';
  for (let i = 0; i < 110; i++) {
    const x = random() * width,
      y = random() * height;
    const angle = random() * Math.PI * 2;
    const radius = 65 + random() * 170;
    const length = 0.04 + random() * 0.31;
    for (let j = 0; j < 5; j++) {
      c.beginPath();
      c.arc(x, y, radius + random() * 6, angle, angle + length * random());
      c.lineWidth = j === 0 ? 0.85 : 0.55;
      c.globalAlpha = j === 0 ? 0.38 : 0.11;
      c.stroke();
    }
  }
  for (let i = 0; i < 1800; i++) {
    c.globalAlpha = random() * 0.47;
    c.fillRect(random() * width, random() * height, 1.2, 1);
  }
  return new CanvasTexture(canvas);
}

export function instrumentGlass(
  atlas: CanvasTexture,
  field: FlightLighting,
  cabin: { lamps: Vector4; ink: Color; warning: { value: number } },
) {
  const wear = wearMask(atlas.image.width, atlas.image.height);
  const material = new MeshStandardMaterial({
    color: 0x11212a,
    emissive: 0xffffff,
    emissiveMap: atlas,
    roughness: 0.24,
    toneMapped: false,
  });
  material.customProgramCacheKey = () => 'flight-deck-glass';
  material.onBeforeCompile = (shader) => {
    lightSurface(shader, field);
    shader.uniforms.uWear = { value: wear };
    shader.uniforms.uCabinLamp = { value: cabin.lamps };
    shader.uniforms.uCabinTint = { value: cabin.ink };
    shader.uniforms.uCabinAlert = cabin.warning;
    shader.vertexShader = `attribute vec3 lens;
      varying vec3 vLens;
      ${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLens = lens;',
    );
    shader.fragmentShader = `
      varying vec3 vLens;
      uniform sampler2D uWear;
      uniform vec4 uCabinLamp, uTunnelKey;
      uniform vec3 uCabinTint;
      uniform float uCabinAlert;
      ${shader.fragmentShader}`
      .replace('#include <normal_fragment_maps>', glassNormal)
      .replace('#include <opaque_fragment>', glassFinish);
  };
  return {
    material,
    dispose() {
      material.dispose();
      wear.dispose();
    },
  };
}

const glassNormal = /* glsl */ `
  #include <normal_fragment_maps>
  vec2 p = vLens.xy;
  bool dial = vLens.z > 0.;
  vec2 border = (1.-abs(p))*vec2(abs(vLens.z),1.);
  float inset = dial ? 1.-length(p) : min(border.x,border.y);
  vec2 bevel = dial ? p : sign(p)*step(border,border.yx);
  float lip = 1.-smoothstep(.0,.038,inset);
  // A mildly crowned watch crystal and a much flatter bonded cover.
  vec2 slope = p*(dial ? .19 : .024) + .21*lip*bevel;
  normal = normalize(normal + vec3(slope,0.));
  float wear = texture2D(uWear,vEmissiveMapUv).r*(.32+.94*(1.-smoothstep(.0,.48,inset)));
  roughnessFactor += .45*wear;
`;

const glassFinish = /* glsl */ `
  vec3 ray = reflect(-normalize(vViewPosition),normal);
  vec3 sky = environmentFill(ray*mat3(viewMatrix))*uFillUp.w;
  vec3 sun = mat3(viewMatrix)*uStarDirection;
  float day = min(1.,uStarIntensity*.47)*starMask.x;
  float reach = .5+.5*dot(ray,sun);
  vec3 light = sky*.46 + uStarColor*day*(.024+.11*reach*reach);
  vec3 key = normalize(vec3(uTunnelKey.xy,1.));
  vec3 tunnel = vec3(.09,.54,1.)*(.04+.26*uTunnelKey.z*smoothstep(.35,1.,dot(ray,key)));
  light = mix(light,tunnel,uTunnelKey.w);
  // The overhead opening falls across the crystal. The coaming and its
  // illuminated edge reflect in the lower half. Both follow the reflected ray.
  float arch = ray.y + .44*sqrt(.003+ray.x*ray.x) + .1*ray.x*ray.x;
  if (dial) arch = ray.y + .21 - .42*ray.x*ray.x - .14*ray.x;
  float opening = smoothstep(.015,.064,arch);
  float rail = 1.-smoothstep(.0,dial ? .042 : .016,abs(arch-.095));
  float rim = 1.-smoothstep(.0,.013,abs(inset-.018));
  float shade = smoothstep(.0,.14,inset);
  float sweep = uCabinLamp.w < 0. ? .35 : max(0.,cos(uCabinLamp.w-1.25+vViewPosition.x*.73));
  float glint = smoothstep(.56,.98,dot(ray,normalize(vec3(-.72,.47,-.39)+vViewPosition)));
  vec3 lamps = vec3(1.,.04,.012)*(uCabinLamp.x*sweep*(.009+.075*glint)+.018*uCabinAlert)
             + vec3(.61,.8,1.)*uCabinLamp.y*.022*abs(ray.x);
  vec3 reflected = outgoingLight-totalEmissiveRadiance;
  reflected += (light+lamps+uCabinTint*.012)*(.04+.34*opening+.35*rail+.68*rim);
  reflected += (.055+light+lamps)*wear;
  // Printed switch legends share the atlas but sit on matte recessed plates.
  if (vLens.z < -7.) {
    outgoingLight = totalEmissiveRadiance*(.45+.22*day) + reflected*.16;
  } else {
  // Limit even a direct solar glint so alarms retain contrast.
  reflected = reflected/(1.+6.*reflected);
  outgoingLight = totalEmissiveRadiance*(.54+.34*shade-.14*wear)
                + reflected*(.48+.52*shade);
  }
  #include <opaque_fragment>
`;
