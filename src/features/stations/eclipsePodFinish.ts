import type { MeshBasicMaterial } from 'three';
import { eclipseCupola, eclipseReflector, reflectorRadius } from '@/engine/stations/eclipse';
import { petals, windows } from './eclipsePod';

// The glazing looks into shallow instrument bays. Offset their fittings with
// the eye while the brass surrounds and outer glass remain fixed to the hull.
const cabin = `
float panel(vec2 p, vec2 size) {
  vec2 d = abs(p)-size;
  return 1.-smoothstep(-.012,.012,max(d.x,d.y));
}

vec3 podWindow(vec3 p, vec3 eye, float sector) {
  float id = mod(floor(sector), ${windows}.);
  float seed = fract(id*.618+.07);
  vec2 uv = vec2(fract(sector)-.5,p.y/7.8);
  vec2 outward = normalize(p.xz);
  float facing = max(.01,dot(outward,eye.xz));
  vec2 slide = vec2(dot(eye.xz,vec2(-outward.y,outward.x)),eye.y)/(.4+facing);
  vec2 back = uv-slide*.42;
  vec2 desk = uv-slide*.16;
  vec3 honey = vec3(1.,.43,.105);
  vec3 ambient = vec3(.22,.063,.01);
  float lamp = length((back-vec2(seed*.56-.28,.21))*vec2(.65,1.));
  vec3 room = ambient*(.24+.63*seed) + honey*(.43+1.48*seed)*exp(-5.3*lamp);
  room *= .57+.43*smoothstep(.02,.05,abs(fract(back.x*2.+seed)-.5));
  room += honey*panel(back-vec2(.31-seed*.52,.24),vec2(.15,.024));
  // Recessed racks alternate with benches around the observation gallery.
  float side = seed<.5 ? -1. : 1.;
  vec2 rack = back-vec2(.31*side,-.03);
  room *= 1.-.84*panel(rack,vec2(.105,.32));
  room += honey*.72*panel(vec2(rack.x,fract(rack.y*11.)-.5),vec2(.067,.08));
  room += vec3(.38,.14,.03)*panel(back+vec2(.25*side,-.04),vec2(.105,.115));
  float shelf = panel(desk+vec2(.0,.365),vec2(1.,.146));
  float consoleX = .56*seed-.28;
  vec2 crt = desk-vec2(consoleX,-.16+seed*.11);
  room *= 1.-.86*max(shelf,panel(crt,vec2(.13,.105+seed*.06)));
  room += vec3(1.,.55,.18)*panel(crt-vec2(0.,.01),vec2(.087,.049))*(.28+.61*seed);
  room += honey*panel(vec2(fract(desk.x*8.)-.5,desk.y+.28),vec2(.21,.009))*.73;
  vec2 scope = desk+vec2(side*.21,.19);
  room *= 1.-.85*max(panel(scope,vec2(.017,.14)),panel(scope-vec2(.0,.125),vec2(.066,.03)));
  room *= .42 + .52*smoothstep(.12,.76,facing);
  room += vec3(.09,.047,.015)*exp(-abs(uv.y-.30)*17.);
  room += vec3(.072,.048,.03)*exp(-abs(uv.x+.23*uv.y+.31)*24.);
  float frame = length(max(abs(uv)-vec2(.316,.306),0.));
  vec3 gasket = mix(vec3(.021,.012,.008),vec3(.37,.163,.042),panel(uv,vec2(.42,.46)));
  gasket *= .35+.65*smoothstep(.064,.112,frame);
  return mix(room,gasket,smoothstep(.072,.086,frame));
}
`;

export const podFinish: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  const varyings = 'varying vec3 vPod, vNormalPod, vEyePod;\n';
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vPod = position - vec3(${eclipseCupola.join(',')});
    vNormalPod = normal;
    vEyePod = -(vec3(modelViewMatrix*vec4(position,1.))*mat3(modelViewMatrix));`,
    );
  shader.fragmentShader =
    varyings +
    cabin +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    vec3 eye = normalize(vEyePod);
    vec3 p = vPod;
    vec3 n = normalize(vNormalPod)*(gl_FrontFacing ? 1. : -1.);
    float sector = atan(p.z,p.x)*(${windows}./PI2);
    float pixel = max(.01,length(fwidth(p)));
    vec3 paint = diffuseColor.rgb;
    if(paint.r == 0.) {
      diffuseColor.rgb = podWindow(p,eye,sector);
    } else {
      float joints = 1.;
      if(paint.g == 0.) {
        vec3 dish = p + vec3(${eclipseCupola.join(',')}) - vec3(${eclipseReflector.join(',')});
        float r = length(dish.yz);
        float t = (r - 13.) / (${reflectorRadius}. - 13.);
        float arc = atan(dish.z,dish.y)*(${petals}./PI2) - .28;
        float u = fract(arc+.5)-.5;
        vec2 radial = normalize(dish.yz);
        vec2 tangent = vec2(-radial.y,radial.x);
        vec3 bowl = normalize(vec3(-1., -radial*(.1+1.26*t)-tangent*u*.68));
        n = faceforward(bowl,-eye,bowl);
        float hoop = abs(fract(t*4.+.5)-.5)*7.;
        float rib = abs(fract(u*8.+.5)-.5)*r*.13;
        joints = .37+.63*smoothstep(0.,.14+.24*pixel,min(hoop,rib));
        paint = vec3(.83,.312,.149)*(.86+.14*cos(arc*PI2));
      } else if (p.x>43. && paint.r>.52) {
        float seam = abs(fract((p.x+2.)/5.33+.5)-.5)*5.33;
        float lat = atan(n.y,n.z);
        joints = .37+.63*smoothstep(.02,.14+.28*pixel,seam);
        paint *= vec3(.84,.9,1.)*(.92+.08*cos(12.*lat));
      } else if (paint.r>.62 && abs(p.y)>4.8 && abs(p.y)<13.4) {
        n = normalize(p*vec3(1.,3.55,1.));
        float seam = abs(fract(sector+.5)-.5)*length(p.xz)*PI2/${windows}.;
        float hoop = min(abs(abs(p.y)-9.52),abs(abs(p.y)-5.6))*1.6;
        float line = min(seam,hoop);
        joints = .16+.84*smoothstep(.035,.14+.33*pixel,line);
        float fastener = length(vec2(seam-.32,hoop-.5));
        joints *= .37+.63*smoothstep(.054,.125+.08*pixel,fastener);
        paint *= vec3(.74,.82,.97)*(.87+.07*cos(sector*PI2));
      }
      vec3 key = normalize(vec3(-.56,.84,.12));
      float sun = max(0.,dot(n,key));
      float sky = .114 + .66*sun + .105*max(0.,n.y);
      float rim = pow(1.-clamp(dot(n,eye),0.,1.),4.);
      vec3 reflected = reflect(-eye,n);
      float gleam = pow(max(0.,dot(reflected,key)),28.);
      float stripe = exp(-abs(reflected.y-.36)*18.);
      float glint = pow(max(0.,dot(reflected,normalize(vec3(.48,.86,-.19)))),48.);
      float bounce = exp(-abs(reflected.y+.64)*18.);
      vec3 highlight = mix(paint,vec3(1.,.84,.68),.38);
      diffuseColor.rgb = (paint*vec3(1.,.94,.91)*sky + highlight*(.92*gleam+.31*stripe+.17*rim+.56*glint+.085*bounce))*joints;
    }`,
    );
};
