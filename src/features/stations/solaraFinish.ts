import type { MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { habitat } from '@/engine/stations/solara';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
function local(shader: Shader) {
  shader.vertexShader =
    'varying vec3 vSolara;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vSolara=position;',
    );
  shader.fragmentShader = `varying vec3 vSolara;\n${shader.fragmentShader}`;
}

// Band lighting is evaluated in station space. The tiny partitions fade out
// once a window is smaller than a pixel, leaving continuous inhabited decks.
export const orbitalWindows: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  local(shader);
  shader.uniforms.uRingZ = { value: habitat.z };
  shader.fragmentShader =
    'uniform float uRingZ;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    vec2 delta=vSolara.xz-vec2(0.,uRingZ);
    float r=length(delta);
    float arc=atan(delta.y,delta.x)*(r>200.?272.:r>83.?105.:64.)/6.283185;
    float aa=smoothstep(.15,.83,fwidth(arc));
    if(diffuseColor.g>.19 && vSolara.y>85.){
      float room=fract(sin(floor(arc)*55.753)*1303.);
      float stripe=step(.92,fract(arc));
      float t=vSolara.y>106.?clamp((vSolara.y-107.)/8.,0.,1.):clamp((vSolara.y-96.)/7.,0.,1.);
      if(r<185.)t=fract(vSolara.y*.05+.25);
      float detail=fract(sin(floor(arc*4.1)*12.318)*1207.);
      float silhouette=1.-smoothstep(.05,.13,t-.12*room-.27*detail);
      float lamp=exp(-abs(t-.81)*31.)*step(.28,fract(arc));
      float shade=(1.-.94*stripe)*(1.-.84*silhouette)*(.09+room*.93+lamp*.68);
      diffuseColor.rgb=vec3(1.,.45,.114)*mix(shade,.46,aa)+vec3(.02,.015,.011);
    }`,
    );
};
export const orbitalPaint: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  local(shader);
  shader.vertexShader =
    'varying vec3 vShipNormal;\n' +
    shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\n vShipNormal=normal;',
    );
  shader.fragmentShader =
    'varying vec3 vShipNormal;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec3 p=vSolara, n=vShipNormal;
    vec3 an=abs(n);
    vec2 face=an.y>.7?p.xz:(an.z>an.x?p.xy:p.zy);
    vec2 grid=face/vec2(7.,4.);
    vec2 edges=abs(fract(grid+.5)-.5)*vec2(7.,4.);
    float pixel=max(.01,length(fwidth(face))*.42);
    float seam=1.-smoothstep(.032,.068+pixel,min(edges.x,edges.y));
    float id=fract(sin(dot(floor(grid),vec2(31.87,74.9)))*1423.68);
    float clear=1.-smoothstep(.14,1.7,pixel);
    float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    vec3 paint=diffuseColor.rgb;
    float sun=max(0.,dot(n,normalize(vec3(-.84,.93,.34))));
    vec3 key=vec3(.85,.65,.42)*sun+vec3(.235,.29,.4)*(.82+.28*n.y);
    vec3 surface=outgoingLight*.25+paint*key+vec3(.10,.16,.27)*rim;
    if(abs(p.x)<85. && p.y<52. && p.z<240. && p.z > -22.){
      float depth=exp(-abs(p.z-16.)*.037);
      float edge=exp(-(85.-abs(p.x))*.09);
      float amber=depth*1.1 + edge*(.7+.35*cos((p.z-24.)*.185));
      float cool=.35+.44*max(0.,-n.y)+.5*max(n.y,0.);
      surface=paint*(vec3(.46,.59,.79)*cool+vec3(1.67,.67,.16)*amber)
        + outgoingLight*.14 + rim*vec3(.15,.18,.21);
      if(p.z<16.5){
        float light=exp(-abs(p.y+19.)*.22)+exp(-abs(p.y-2.)*.26);
        surface=paint*(vec3(.59,.41,.27)+vec3(2.4,1.3,.47)*light+vec3(.44,.16,.03)*depth)
              +vec3(.09,.036,.006)*light;
        if(paint.g>paint.r*1.1) surface+=paint*.51;
      }
      if(p.y< -39.95 && n.y>.8){
        // Broad reflections of overhead work lights, windows and guide strips.
        float wave=.16*sin(p.z*8.2+p.x*.2)+.18*sin(p.z*2.35)+id*.55;
        float strip=abs(abs(p.x)-32.);
        float halo=abs(length(p.xz-vec2(0.,70.))-26.);
        float bar=pow(abs(cos((p.x+wave)*.39)),8.);
        float apron=exp(-abs(p.z-16.)*.032);
        float pool=exp(-abs(abs(p.x)-49.)*.063);
        float cells=.5+.5*cos((p.z-26.)*.185);
        surface=paint*vec3(.51,.62,.84)*(.45+.4*cells);
        surface+=vec3(.53,.67,.95)*(.12+.34*bar)*pool*cells;
        surface+=vec3(1.,.44,.095)*((.16+0.84*bar)*apron+(.26+.58*cells)*edge
          +.68*exp(-halo*.83)+.18*exp(-halo*.18));
        surface+=vec3(.05,.69,1.)*(.52*exp(-strip*.93)+.14*exp(-strip*.25));
      }
    }
    float fittings=step(.24,id)*step(id,.32)*step(.3,edges.x)*step(edges.x,2.6)
      *step(.45,edges.y)*step(edges.y,1.45);
    float vents=step(.54,fract(face.y*3.));
    float trim=1.-.33*clear*(1.-smoothstep(.1,.28,pixel))*fittings*(1.+vents);
    outgoingLight=surface*trim*(1.+clear*(.13*(id-.5)-.34*seam));
    #include <opaque_fragment>`,
    );
};
