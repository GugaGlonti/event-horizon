import { lodDither } from '@/engine/rendering/renderLod';

export const glacierVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
#ifdef RIDGES
attribute vec3 detail;
varying vec3 vDetail;
#endif
varying vec3 vLocal;
void main(){
  #ifdef RIDGES
  vDetail = detail;
  #endif
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}
`;

export const glacierFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${lodDither}
uniform float uFade, uDay, uTwilight, uSunset, uCloud, uStorm, uTime;
uniform vec3 uSun;
varying vec3 vLocal;
#ifdef RIDGES
varying vec3 vDetail;
#endif
float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i = floor(p);
  vec2 w = fract(p);
  w = w*w*(3.-2.*w);
  return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1)),w.x),w.y);
}
float wisps(vec2 p){
  return .54*noise(p) + .27*noise(p*2.15) + .13*noise(p*4.4) + .06*noise(p*9.);
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 dir = normalize(vLocal);
  float h = dir.y;
  vec3 mist = mix(vec3(.135,.21,.365), vec3(.61,.71,.92), uTwilight) + uDay*.105;
  float opacity = uFade;
  vec3 color;
  #if defined(RIDGES)
    vec3 n = normalize(cross(dFdx(vLocal),dFdy(vLocal)));
    // Share depth with the cloud pass so only nearer condensate crosses the ridges.
    if(uFade<1. && lodNoise()>uFade) discard;
    opacity = 1.;
    float kind = vDetail.x;
    vec2 uv = vDetail.yz;
    float light = clamp(.43 + dot(n, normalize(vec3(-.76,.46,.03)+uSun*.37))*.68,0.,1.);
    vec3 frost = mix(vec3(.18,.31,.54),vec3(.72,.85,1.),uTwilight);
    if(kind < 2.5){
      float a = atan(dir.x,-dir.z);
      float crest = 1.-smoothstep(.0,.32,uv.x);
      float shelf = step(1.5,kind);
      float glacier = smoothstep(-.15,.42,dir.z);
      vec2 p = vec2(a-h*mix(.76+.25*cos(a*13.),.14,shelf), h);
      float drift = wisps(p*vec2(47.,21.));
      float veins = wisps(p*vec2(273.,36.) + drift*3.);
      float flutes = wisps(p*vec2(460.,179.)+veins*2.);
      float ice = smoothstep(.41,.72,light*.39 + drift*.32 + veins*.19 + flutes*.15 + crest*.072);
      ice *= .46 + .54*smoothstep(.03,.24,h+.096*(drift-.5));
      vec3 rock = mix(vec3(.053,.133,.295),vec3(.16,.315,.555),uTwilight);
      color = mix(rock,frost,ice*.71 + veins*.17 + .085*drift);
      color += (.12*light + .24*(veins-.5) + .11*(flutes-.5) - .058)*(.45+.55*uTwilight);
      if(kind>1.5){
        float cracks = smoothstep(.56,.82,veins)*smoothstep(.13,.62,uv.x);
        color = mix(color*vec3(.57,.74,.96),vec3(.01,.81,1.),cracks);
        float canyon = smoothstep(.52,.98,cos(29.*a + 1.6*sin(a*7.)));
        color *= 1. - .42*glacier*smoothstep(.15,.43,uv.x);
        color += vec3(-.06,.5,.75)*canyon*glacier*smoothstep(.18,.56,uv.x);
        color = mix(color,frost,1.-smoothstep(.21,.32,uv.x + .12*(veins-.5)));
      }
      float fog = (kind<.5 ? .20 : .024) + (kind>1.5?.15:.61)*smoothstep(.35,1.,uv.x);
      color *= 1.-glacier*(1.-shelf)*(.2+.21*(1.-light));
      color = mix(color,mist,clamp(fog + .28*uStorm,0.,.9));
    } else {
      float lamps;
      if(kind < 3.5){
        vec2 tiles = uv * vec2(49.,.065);
        vec2 f = abs(fract(tiles)-.5);
        lamps = (1.-smoothstep(.22,.35,f.y))*(1.-smoothstep(.29,.48,f.x));
        lamps *= step(.23,hash(floor(tiles)));
      } else {
        vec2 bars = fract(vec2(uv.x*21.+uv.y*3.,uv.y*4.));
        lamps = smoothstep(.02,.17,min(bars.x,bars.y));
      }
      color = mix(vec3(.12,.19,.33),frost,light*.48+.33*step(3.5,kind));
      color = mix(color,vec3(1.,.72,.38),lamps*(1.-.4*uDay));
      color = mix(color,mist,.21+.23*uStorm);
    }
    color += vec3(.051,.031,.023)*uDay;
  #elif defined(HAZE)
    if(abs(h)>=.235) discard;
    color = mist;
    float v = wisps(vec2(atan(dir.x,-dir.z)*13.+uTime*.007,h*32.));
    opacity *= (.41 + .13*uStorm + .24*(v-.5))*(1.-smoothstep(.035,.235,abs(h)));
    color *= .94 + .115*v;
    opacity *= 1.-.49*smoothstep(-.15,.42,dir.z);
  #else
    if(h<=-.015 || h>=.8) discard;
    float a = atan(dir.x,-dir.z);
    float dusk = uSunset * (.35 + .65*max(dot(dir,uSun),0.));
    float glow = max(dusk, uSunset * smoothstep(.85,1.,dot(dir,vec3(-.35,.08,-.93))));
    glow = max(glow,uSunset*smoothstep(.926,1.,dot(dir,vec3(.879,.09,.468))));
    vec3 polar = mix(vec3(.021,.055,.14),vec3(.058,.136,.328),uTwilight);
    polar = mix(polar,vec3(.235,.458,.73),uDay);
    color = mix(polar,mist,exp(-max(0.,h-.015)*9.));
    vec3 peach = mix(vec3(.93,.51,.51),vec3(1.,.82,.598),1.-smoothstep(.035,.13,h));
    color = mix(color,peach,glow*(1.-smoothstep(.084,.202,h)));
    if(h>.025){
      vec2 p = vec2(a,h);
      vec2 pCloud = vec2(a*11. + uTime*.003, (h+.018*sin(a*9.))*62.);
      float vapor = .73*wisps(pCloud+noise(pCloud*.21)*1.9) + .27*wisps(pCloud*6.);
      float clouds = smoothstep(.43,.81,vapor)*(.48 + .51*uCloud);
      vec3 shade = mix(polar*.93,mist*.9,smoothstep(.2,.8,vapor));
      color = mix(color,mix(shade,peach,glow*.33),clouds);
      float night = (1.-uDay)*(1.-.7*uStorm);
      vec2 cell = p*95.;
      float stars = smoothstep(.94,1.,hash(floor(cell))) * (1.-smoothstep(.0,.16,length(fract(cell)-.5)));
      color += stars*.51*night;
      float curve = .159 + .028*sin(15.*a-.91+uTime*.019) + .024*sin(20.*a+uTime*.012);
      float edge = h - curve - .029*noise(vec2(a*54.,uTime*.025));
      float curtain = smoothstep(-.01,.006,edge)*exp(-max(0.,edge)*52.);
      float rays = .35 + .5*noise(vec2(a*277.+h*18.,uTime*.03)) + .15*noise(vec2(a*791.,h*3.));
      float ribbon = .18*exp(-abs(edge)*26.) + curtain*rays;
      color += vec3(.055,.86,.81) * ribbon * night * smoothstep(.35,1.,cos(a*8.-.28));
    }
    opacity *= smoothstep(-.015,.035,h)*(1.-smoothstep(.36,.8,h))*(.845-.51*uStorm);
    opacity *= 1.-smoothstep(.963,.986,dot(dir,uSun));
  #endif
  gl_FragColor = vec4(pow(max(color,vec3(0.)),vec3(2.2)),opacity);
  #include <colorspace_fragment>
}
`;

// Blowing snow between the near weather field and the skyline. Keep positions anchored in
// station coordinates as the sampling volume follows the camera, so walking produces parallax.
export const spindriftVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uEye, uDrift, uWind;
uniform float uDensity;
uniform vec3 uShelters[2*SHELTER_COUNT];
varying float vAlpha;
varying vec2 vSlope;
void main(){
  vec3 p = mod(position + uDrift - uEye + 132.,264.)-132.;
  float d = length(p);
  vAlpha = uDensity*smoothstep(42.,63.,d)*(1.-smoothstep(98.,131.,d));
  if(vAlpha>0.){
    for(int k=0;k<2*SHELTER_COUNT;k+=2){
      if(all(lessThan(abs(uEye+p-uShelters[k]),uShelters[k+1]))) vAlpha=0.;
    }
  }
  vec2 slope = (modelViewMatrix*vec4(uWind,0.)).xy;
  vSlope = normalize(vec2(slope.x,-slope.y) + vec2(.001));
  gl_Position = projectionMatrix*modelViewMatrix*vec4(uEye+p,1.);
  gl_PointSize = clamp((302.+146.*fract(position.y))/max(1.,d),2.,9.);
  #include <logdepthbuf_vertex>
}
`;

export const spindriftFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying float vAlpha;
varying vec2 vSlope;
void main(){
  #include <logdepthbuf_fragment>
  vec2 p = gl_PointCoord-.5;
  float r = length(vec2(dot(p,vSlope),3.1*dot(p,vec2(-vSlope.y,vSlope.x))));
  gl_FragColor = vec4(.75,.85,1.,vAlpha*(1.-smoothstep(.085,.50,r))*.78);
  #include <colorspace_fragment>
}
`;
