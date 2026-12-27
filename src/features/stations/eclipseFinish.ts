import type { MeshBasicMaterial } from 'three';
import { eclipseAxis, eclipseShield } from '@/engine/stations/eclipse';
import { shieldPattern } from './eclipseParts';
import { collarSlices, trussAxis, trussPitch, trussStart } from './eclipseTruss';

const { sectors, stays, lipOffset, beaconOffset } = shieldPattern;
const { x, y, z, radius } = eclipseShield;
type Finish = MeshBasicMaterial['onBeforeCompile'];

// Stay in the shield's own frame through origin shifts. Both materials inherit
// Three's logarithmic depth path and share the same fixed backlight direction.
function shieldCoordinates(shader: Parameters<Finish>[0]) {
  const varyings = 'varying vec3 vShield, vFacet;\n';
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vShield = position - vec3(${x}., ${y}., ${z}.);
    vFacet = normal;`,
    );
  shader.fragmentShader =
    varyings +
    `
    const float radius = ${radius}.;
    const vec2 sunward = vec2(.8, .6);
  ` +
    shader.fragmentShader;
}

export const shieldFinish: Finish = (shader) => {
  shieldCoordinates(shader);
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    float r = length(vShield.yz);
    vec2 radial = vShield.yz / max(.001, r);
    float sun = dot(radial, sunward);
    float pixel = max(.01, length(fwidth(vShield.yz)));
    if (diffuseColor.r == 0.) {
      // Graphite foil. The joins are specified in metres, with a small glint
      // along the turned edges. Fade the narrowest lines below pixel scale.
      float angle = atan(radial.y, radial.x);
      float sector = angle * (${sectors}. / PI2);
      float spoke = (fract(sector + .5) - .5) * r * (PI2 / ${sectors}.);
      float fold = mod(r + 7., 23.) - 11.5;
      float joint = min(abs(spoke), abs(fold));
      float width = .18 + .52 * pixel;
      float groove = 1. - smoothstep(.0, width, joint);
      float lip = 1. - smoothstep(.0, width, min(abs(spoke-.32), abs(fold-.32)));
      float roll = .5 + .5*cos(angle*8. + .15);
      float sheen = smoothstep(-.4, 1., sun) * (.25 + .75 * r/radius);
      float value = .00235 + .0036*sheen + .0007*roll;
      value *= 1. - .32 * smoothstep(radius-26., radius-8., r);
      value *= 1. - .48 * (1.-smoothstep(41., 49., r));
      value *= 1. + (.29*lip - .63*groove) * min(1., 1.15/pixel);
      diffuseColor.rgb = vec3(1., .94, .94) * value;
    } else {
      vec3 n = normalize(vFacet);
      float key = max(0., dot(n, vec3(-.44, .72, .54)));
      float bounce = .075 + .115 * abs(n.x);
      float reflection = pow(max(0., dot(n, vec3(-.75,.54,.38))), 30.);
      vec3 paint = diffuseColor.rgb;
      diffuseColor.rgb = paint * (bounce + .74*key) + vec3(1.,.72,.45)*.24*reflection;
      if (r > 25. && r < 41.) {
        float seam = abs(fract(atan(radial.y, radial.x) * (32./PI2) + .5)-.5) * r*PI2/32.;
        float joint = smoothstep(.02,.23 + .33*pixel, seam);
        diffuseColor.rgb *= .48 + .52*joint;
      }
      if (r > radius - 14.) {
        float glint = pow(max(0., sun), 6.);
        float arc = atan(radial.y,radial.x);
        float glimmer = pow(.5+.5*cos(arc*11.+2.*sin(arc*5.)), 4.);
        float side = .55 + .45 * dot(n.yz, radial);
        float light = .12 + .45*key + (.35 + .9*glint)*side;
        light *= .82 + .86*glimmer;
        diffuseColor.rgb = paint * vec3(1.,.78,.57) * light;
        diffuseColor.rgb += vec3(1.,.82,.61) * smoothstep(.46,1.,paint.r) * (.21+.49*glint)*glimmer;
      }
    }`,
  );
};

export const coronaFinish: Finish = (shader) => {
  shieldCoordinates(shader);
  shader.fragmentShader =
    `
    // Periodic value noise avoids a seam at the angle wrap. Average fine
    // filaments away when their angular spacing drops below one pixel.
    float rayNoise(float turn, float count, float footprint) {
      float u = turn * count;
      vec2 id = mod(floor(u) + vec2(0.,1.), count);
      vec2 h = fract(sin(id * 17.31) * 3171.7);
      float v = mix(h.x,h.y,smoothstep(0.,1.,fract(u)));
      return mix(v,.5,smoothstep(.35,1.,count*footprint));
    }
  ` +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    float r = length(vShield.yz);
    vec2 radial = vShield.yz / r;
    float t = atan(radial.y, radial.x) / PI2;
    float pixel = max(length(dFdx(radial)),length(dFdy(radial))) / PI2;
    float d = max(0., (r - radius - ${lipOffset}. - .3) / radius);
    float plume = rayNoise(t, 26., pixel);
    float tuft = rayNoise(t, 94., pixel);
    float fine = rayNoise(t, 475., pixel);
    float thread = rayNoise(t, 1021., pixel);
    float facing = dot(radial,sunward);
    float light = .32 + .94*pow(max(0., facing),5.) + .26*pow(max(0.,-facing),9.);
    light += .26 * pow(abs(dot(radial,vec2(.707,-.707))),14.);
    float rays = .38*plume + .17*tuft + .26*fine + .19*thread;
    float spread = .016 + .044*rays*rays + .006*light;
    float haze = exp(-d/spread) * light * (.16 + 1.48*rays*rays);
    float core = exp(-d*99.) * (.43 + .68*light);
    // Two concentrated prominences break up the brighter, sunward arc.
    float flare = pow(max(0.,dot(radial,vec2(.903,.429))), 150.)
                + pow(max(0.,dot(radial,vec2(.578,.816))), 110.);
    haze += flare * (.41 + .83*rays) * exp(-d * 23.);
    vec3 glow = vec3(1.,.69,.40)*core + vec3(1.,.54,.25)*haze;
    // The beacons sit just beyond the truss, in the same depth-tested plane.
    vec2 lamp = vec2(r - radius - ${beaconOffset}., (fract(t*${stays}.+.5)-.5) * r * PI2/${stays}.);
    glow += vec3(1.,.014,.003) * .42 * exp(-length(lamp)*.54);
    diffuseColor.rgb = glow * (1. - smoothstep(.31,.41,d));`,
    );
};

// Long brushed highlights follow the pipes as the viewing angle changes.
// Work in station coordinates to keep the key light aligned with the disc.
export const trussFinish: Finish = (shader) => {
  const varyings = `
    varying vec3 vTrussNormal, vTrussEye;
    varying float vSpan;
    varying vec3 vSection;
  `;
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vec3 axis = vec3(${trussAxis.toArray().join(',')});
    vec3 p = position - vec3(${eclipseAxis(trussStart).join(',')});
    float axial = dot(p, axis);
    vSpan = axial * axis.x;
    vSection = p - axial * axis;
    vTrussNormal = normal;
    vTrussEye = -(vec3(modelViewMatrix*vec4(position,1.)) * mat3(modelViewMatrix));`,
    );
  shader.fragmentShader =
    varyings +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    vec3 eye = normalize(vTrussEye);
    vec3 n = normalize(vTrussNormal) * (gl_FrontFacing ? 1. : -1.);
    vec3 refl = reflect(-eye,n);
    vec3 key = normalize(vec3(-.34,.73,.62));
    vec3 metal = diffuseColor.rgb;
    float facing = max(0.,dot(n,key));
    float edge = pow(1.-clamp(dot(n,eye),0.,1.),4.);
    float shine = pow(max(0.,dot(refl,key)),14.);
    float strip = pow(max(0., dot(n,normalize(vec3(-.18,.49,.86)))),48.);
    float underside = pow(max(0.,dot(n,normalize(vec3(.12,-.76,.64)))),30.);
    float pitch = ${trussPitch}.;
    float ring = abs(mod(vSpan + pitch*.5, pitch) - pitch*.5);
    float clampShade = smoothstep(2.4,8.2,ring);
    float r = length(vSection);
    float outer = smoothstep(9.4,11.3,r);
    float shade = mix(.36+.64*clampShade,1.,outer);
    float finish = .062 + .68*facing*facing + .14*max(0.,-n.z);
    vec3 warm = vec3(1.,.84,.64);
    vec3 spec = mix(metal,warm,.42) * (1.5*shine + .95*strip + .19*underside + .07*edge);
    vec3 color = metal * vec3(1.,.91,.83)*finish + spec;
    float pixel = max(.01, max(fwidth(vSpan),length(fwidth(vSection))));
    float crossbar = abs(mod(vSpan + pitch/6., pitch/3.) - pitch/6.);
    // Recesses under the straps and dark ferrules on either side of the joint.
    if(r < 10.5) {
      shade *= .48 + .52*smoothstep(1.,3.8,crossbar);
      shade *= .38 + .62*smoothstep(3.,7.,r);
    }
    // Bolt heads on the annular faces and around the gasket share the
    // collar pitch. Fade them at distance instead of widening the pattern.
    if(r > 9.45 && ring < 2.8) {
      float angle = atan(vSection.z, vSection.y) / PI2;
      float stud = abs(fract(angle*${collarSlices}.+.5)-.5) * (r*PI2/${collarSlices}.);
      float offset = min(length(vec2(ring, r-11.9)),length(vec2(ring-2.7,r-10.9)));
      float bolt = 1.-smoothstep(.26,.55+.13*pixel,length(vec2(offset,stud)));
      if(r > 11.55) color *= .38 + .62*smoothstep(.82,1.52,ring);
      color += vec3(.65,.39,.18)*bolt*(.23+facing)*min(1.,1.4/pixel);
    }
    diffuseColor.rgb = color * shade;`,
    );
};
