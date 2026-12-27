import type { MeshBasicMaterial, MeshStandardMaterial } from 'three';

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

// Gridded bronze frames with varied occupancy and lights, evaluated on the
// continuous surface. Fade fine detail before partitions become subpixel.
export const orbitalWindows: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'attribute vec2 pane; varying vec2 vPane;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPane=pane;');
  shader.fragmentShader =
    'varying vec2 vPane;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 fw=fwidth(vPane);
      if(vPane.y>0.){
        vec2 st=fract(vPane);
        vec2 edge=min(st,1.-st);
        float room=fract(sin(dot(floor(vPane),vec2(17.39,55.753)))*1303.);
        float detail=fract(sin(dot(floor(vPane*vec2(5.,1.)),vec2(12.318,33.456)))*1207.);
        float silhouette=smoothstep(.04,.19,st.y-.14*room-.24*detail);
        float lamp=exp(-abs(st.y-.74)*15.)*step(.14,st.x)*step(st.x,.86);
        float frame=smoothstep(.021,.071,edge.x)*smoothstep(.043,.091,edge.y);
        float shade=(.013+.66*room*room*room+lamp*1.78*detail*step(.24,room))*(.12+silhouette*.88);
        float lit=frame*shade;
        float aa=smoothstep(.24,1.1,max(fw.x,fw.y));
        diffuseColor.rgb=vec3(1.,.39,.082)*mix(lit,.155,aa)+vec3(.024,.017,.013);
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
    key+=vec3(.21,.08,.019)*smoothstep(.0,.9,n.z);
    vec3 surface=outgoingLight*.25+paint*key+vec3(.10,.16,.27)*rim;
    // Broad pressure plates over the curved shoulders. Keep distant seams
    // narrower than their pixel footprint and break up the ivory paint near
    // nacelles, the central skylight spine and the radio cab fairing.
    if(n.y>.55 && p.y>74. && paint.r>.46){
      float a=abs(p.x);
      float sweep=a*a*.00145;
      vec2 uv=vec2(p.x,p.z+sweep);
      vec2 plates=uv/vec2(38.,26.);
      vec2 d=abs(fract(plates+.5)-.5)*vec2(38.,26.);
      float join=1.-smoothstep(.06,.12+pixel,min(d.x,d.y));
      float wash=fract(sin(dot(floor(plates),vec2(12.23,31.61)))*1312.);
      float grain=fract(sin(dot(floor(uv*1.35),vec2(25.15,112.32)))*154.92);
      float spine=1.-smoothstep(.13,.21+pixel,abs(a-(5.+.14*(241.-p.z))));
      float shade=exp(-abs(length(p.xz-vec2(0.,30.))-35.)*.027);
      float arc=1.-smoothstep(.09,.2+pixel,abs(uv.y-204.));
      float inset=step(.24,wash)*step(wash,.53)*step(d.x,4.2)*step(d.y,1.3);
      float patina=1.+.065*(wash-.5)+.047*(grain-.5)*clear;
      float breaks=.22*join+.11*inset+.48*spine*step(54.,p.z)+.44*arc;
      surface*=patina*(1.-breaks/(1.+pixel*2.7))*(1.-.4*shade);
    }
    if(abs(p.x)<85. && p.y<52. && p.z<240. && p.z > 12.){
      float depth=exp(-abs(p.z-16.)*.037);
      float edge=exp(-(85.-abs(p.x))*.09);
      float amber=depth*1.1 + edge*(.7+.35*cos((p.z-24.)*.185));
      float cool=.35+.44*max(0.,-n.y)+.5*max(n.y,0.);
      surface=paint*(vec3(.39,.31,.22)*cool+vec3(1.52,.62,.135)*amber)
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
        surface=paint*vec3(.65,.39,.2)*(.45+.4*cells);
        surface+=vec3(.96,.54,.22)*(.12+.34*bar)*pool*cells;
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
