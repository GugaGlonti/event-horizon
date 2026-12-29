import type { MeshStandardMaterial } from 'three';
import { mantaBay } from '@/engine/stations/mantaHangar';
import { galleryTurn } from '@/engine/stations/mantaPromenade';
import { mantaSpan } from '@/engine/stations/solara';
import { cornerRadius } from './mantaBulkhead';
import { windowEnd } from './mantaHull';

type Finish = MeshStandardMaterial['onBeforeCompile'];
// Local projection keeps ribbon windows and plating continuous across the
// centre seam. Integrate fine lines over a pixel before they become subpixel.
function finish(body: string): Finish {
  return (shader) => {
    shader.vertexShader =
      'varying vec3 localP, localN;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalP=position;localN=normal;',
      );
    shader.fragmentShader =
      `varying vec3 localP, localN;
      float joint(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,d);}
      float hashCell(vec2 p){return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*4375.55);}
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        vec3 p=localP, n=normalize(localN);
        float px=max(.012,length(fwidth(p))*.32);
        #include <color_fragment>
        ${body}`,
      );
  };
}

const shellPaint = finish(`
  float grain=hashCell(vec2(p.x+abs(p.y),p.z-abs(p.y))*3.);
  vec3 color=diffuseColor.rgb*(1.+.025*(grain-.5)*(1.-smoothstep(.10,.48,px)));
  vec3 brass=vec3(.69,.39,.166);
  vec3 bronze=vec3(.40,.191,.064);
  vec3 champagne=vec3(.84,.59,.32);

  // Mirror the same sweep across both axes. The hull supplies the actual
  // section width so the stripe bends with the skin all the way to the tip.
  float x=abs(p.x), z=abs(p.z);
  float u=x/${mantaSpan}.0;
  // Ease both edges level across the spine, clear of the portal trim.
  float shoulder=smoothstep(0.,140.,x);
  float offset=z-vUv.x*mix(.54,.59+.09*u,shoulder);
  float aa=max(.025,.55*fwidth(offset));
  float taper=1.-smoothstep(278.,405.,x);
  float width=mix(15.,18.*(1.-u)*(1.-u)+1.45,shoulder)*taper;
  float skin=step(.01,vUv.x);
  float fade=(1.-smoothstep(335.,400.,x))*skin;
  float edge=abs(offset)-width;
  float border=min(2.85,.68*width);
  color=mix(color,brass,fade*joint(abs(edge-4.4*taper),.8*taper,aa));
  color=mix(color,bronze,fade*joint(edge,0.,aa));
  color=mix(color,champagne,fade*joint(edge,-border,aa));

  // A fine reveal follows each circular mouth and both glass ribbons.
  float r=length(p.xy);
  float margin=joint(abs(r-94.3),1.26,max(.035,.55*fwidth(r)));
  color=mix(color,brass,smoothstep(74.,96.,z)*margin);
  float window=1.-smoothstep(377.,${galleryTurn}.0,x);
  float cap=(${windowEnd.x}-x)*${windowEnd.radius / windowEnd.run};
  float trim=cap>0. ? length(vec2(cap,p.y-${windowEnd.y.toFixed(2)}))-${windowEnd.radius} : vUv.y;
  float gold=joint(trim,2.4*(1.-u)+.90,max(.025,.55*fwidth(trim)));
  diffuseColor.rgb=mix(color,brass,window*gold*skin);
`);

export const mantaPaint: Finish = (shader, renderer) => {
  shader.defines = { ...shader.defines, USE_UV: 1 };
  shellPaint(shader, renderer);
};

export const lipPaint = finish(`
  // A continuous inlaid amber arc in the lower brass reveal.
  float r=length(p.xy);
  float lower=1.-smoothstep(-52.,-42.,p.y);
  float arc=abs(r-84.7);
  totalEmissiveRadiance+=lower*vec3(1.,.51,.13)*(.4*exp(-arc*1.1)+1.2*joint(arc,.175,px));

`);

// The ivory reveal follows both the deck and the circular pressure lining.
// Work in wall metres so the two ends share the same inlay and lighting.
export const thresholdPaint = finish(`
  float x=abs(p.x), y=${mantaBay.deck}.0-p.y;
  float arc=${mantaBay.aperture}.0-length(p.xy);
  float aa=max(.02,px*1.35);
  float fillet=${cornerRadius};
  float cy=fillet-(${mantaBay.deck}.0);
  float cx=sqrt(pow(${mantaBay.aperture}.0-fillet,2.)-cy*cy);
  float edge=min(y,arc);
  if(x>cx && x*cy > -p.y*cx) edge=fillet-length(vec2(x-cx,y-fillet));
  vec3 warm=vec3(1.,.51,.155);
  vec3 brass=vec3(.69,.34,.105);
  vec3 ivory=vec3(1.,.81,.59);
  vec3 shadow=vec3(.026,.013,.012);

  // Satin bronze panels sit behind a moulded ivory surround.
  float seam=min(abs(x-23.),abs(x-42.5));
  float gloss=.13*pow(abs(sin(x*.123)),8.)+.22*exp(-abs(x-28.)*.14);
  vec3 finish=vec3(.17,.072,.036)*(.51+gloss+.47*exp(-y*.16));
  finish+=.05*warm*exp(-abs(edge-6.)*.56);
  finish*=1.-.52*joint(seam,.055,aa)/(1.+px*4.);
  finish=mix(finish,brass,joint(abs(edge-6.),.1,aa));
  // Leave a narrow bronze seam on either side of the raised ivory trim.
  finish=mix(finish,brass*.14,joint(edge,4.78,aa));
  finish+=.055*warm*exp(-abs(edge-4.95)*3.);
  finish=mix(finish,brass*.62,joint(edge,1.61,aa));
  finish*=.3+.7*smoothstep(-6.,2.,arc);

  // A continuous edge light and two recessed groups of approach lamps.
  float strip=length(vec2(max(0.,x-46.),y-1.74));
  vec3 lamps=warm*(1.55*joint(strip,.15,aa)+.14*exp(-strip*1.8));
  float lampX=clamp(floor((x-25.)/5.+.5),0.,3.)*5.+25.;
  float lamp=length(vec2(max(abs(x-lampX)-1.,0.),y-8.6));
  lamps+=.18*warm*exp(-lamp*.74);
  finish=mix(finish,shadow,joint(lamp,.9,aa));
  finish=mix(finish,brass,joint(lamp,.62,aa));
  lamps+=vec3(1.9,.95,.31)*joint(lamp,.39,aa);

  // A brass sun and three tapered pinstripes on each side.
  vec2 q=vec2(x,y-14.);
  float r=length(q);
  float ring=joint(abs(r-6.05),.22,aa);
  float sun=joint(r,4.8,aa);
  float cuts=abs(mod(q.y-.24,1.12)-.56);
  sun*=1.-smoothstep(-.4,.15,q.y)*joint(cuts,.17,aa);
  float wing=0.;
  for(int i=0;i<3;i++){
    float row=float(i);
    float v=q.y+2.35-row*2.08;
    float span=23.-row*4.;
    float d=max(abs(v)-.67+.015*(x-7.),max(7.5-x, x+1.3*v-span));
    wing=max(wing,joint(d,0.,aa));
  }
  finish+=warm*.11*exp(-abs(r-5.)*.6);
  finish=mix(finish,mix(brass,ivory,.27+.22*cos(q.y*1.4)),max(wing,ring));
  finish=mix(finish,vec3(1.45,.64,.13)*(.97-.055*q.y),sun);
  if(diffuseColor.r<=.01){
    diffuseColor.rgb=finish;
    totalEmissiveRadiance+=lamps;
  }
`);

export const bayPaint = finish(`
  vec3 base=diffuseColor.rgb;
  float ring=length(p.xy);
  float side=abs(p.x);
  float cells=abs(mod(p.z+2.,20.)-10.);
  float rear=exp(-abs(abs(p.z)-98.)*.057);
  float lamp=exp(-cells*.26);
  float angle=atan(p.x,p.y);
  float pool=exp(-abs(sin(angle*3.9))*4.)*smoothstep(68.,87.,ring);
  vec3 warm=vec3(1.,.46,.145);

  vec3 metal=base*warm*(rear*.26+lamp*(.18+pool*1.35));
  metal+=warm*.14*pool*lamp;
  if(abs(p.z)<${mantaBay.throat}.0 && side>=48.9 && side<84.7 && p.y> -33. && p.y<5.4){
    vec3 ivory=vec3(1.,.76,.51);
    metal=base*ivory*(.16*lamp);
    if(p.y< -8.95)metal*=.48+.32*smoothstep(10.,25.,-p.y)+.09*abs(n.y);
    metal+=warm*.065*exp(-abs(p.y+7.5)*2.);
    if(p.y> -6.1 && p.y< -5.9){
      vec2 grid=p.xz/3.;
      vec2 seams=abs(fract(grid+.5)-.5);
      metal*=1.-.42*joint(min(seams.x,seams.y),.004,px*.17);
      metal*=.65;metal+=ivory*.09*pow(abs(cos(p.x*.62)),9.);
    }
  }
  if(abs(p.z)<=${mantaBay.throat}.0 && p.y< -47.7 && n.y>.76){
    float stripe=abs(side-14.);
    vec2 grid=p.xz/vec2(4.,6.);
    float variation=hashCell(grid);
    float bar=pow(abs(cos(p.x*.44+variation*.3+.12*sin(p.z*4.))),8.)*(1.-smoothstep(78.,97.,abs(p.z)));
    float edge=exp(-abs(side-74.)*.088);
    metal=base*warm*lamp*(.16+variation*.08);
    metal+=warm*((.11+.44*bar)*(edge*1.14+rear*.94));
    totalEmissiveRadiance+=vec3(1.,.74,.44)*(.61*exp(-stripe*1.1)+.14*exp(-stripe*.22));
    vec2 d=abs(fract(grid+.5)-.5);
    diffuseColor.rgb*=1.-.44*joint(min(d.x,d.y),.009,px*.13)/(1.+px*4.);
  }
  surfaceSpill+=metal;
`);

// Only the boxes are closed. The surrounding panels need both sides.
// The depth bound includes a metre for the flight camera's 0.1 m near
// plane. Preserve both faces while crossing a box or fading the batch.
export const galleryPaint: Finish = (shader, renderer) => {
  gallerySurface(shader, renderer);
  shader.vertexShader =
    'attribute float boxDepth; varying float vBoxDepth;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvBoxDepth=boxDepth;',
    );
  shader.fragmentShader =
    'varying float vBoxDepth;\n' +
    shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
      #include <clipping_planes_fragment>
      if (!gl_FrontFacing && vBoxDepth>0. && vViewPosition.z>vBoxDepth && opacity==1.) discard;
    `,
    );
};

const gallerySurface = finish(`
  vec3 base=diffuseColor.rgb;
  float x=abs(p.x),z=abs(p.z);
  float tile=hashCell(p.xz/2.);
  vec2 edge=abs(fract(p.xz/2.+.5)-.5);
  float seam=joint(min(edge.x,edge.y),.004,.45*px);
  float bands=abs(fract((x-76.)/8.+.5)-.5)*8.;
  float halo=exp(-1.6*bands);
  vec3 warm=vec3(1.,.60,.26);
  vec3 key=warm*.24*halo;
  if(p.y< -1.97 && abs(n.y)>.68){
    key*=1.+.066*(tile-.5)-.35*seam/(1.+8.*px);
    key+=warm*.48*halo*pow(.5+.5*cos(z*.5236),4.);
  }
  // The curved end returns run behind the window line into the collar.
  bool endWall=z>=${mantaBay.throat}.0 && x<${mantaBay.radius}.0;
  if(endWall){
    key*=.92-.46*smoothstep(82.,91.,length(p.xy));
  }else if(x>72. && x<85. && p.y<16.) {
    // Brush the ribs across the curve, with warm bounce under each wall lamp.
    float bank=abs(mod(p.z+30.,60.)-30.);
    float panel=abs(mod(bank-8.,8.8)-4.4);
    float h=abs(mod(p.y+48.,11.5)-5.75);
    float trench=smoothstep(7.5,10.,bank);
    float wash=exp(-length(vec2(panel,max(0.,h-1.6)))*.95);
    key*=.46+.47*abs(n.x)+.31*max(0.,n.y);
    key+=warm*(.62*wash*trench+.43*exp(-abs(p.y+43.)*.8));
    key*=1.-.33*exp(-abs(p.y+48.));
    key*=1.-.28*exp(-abs(p.y+2.)*.8);
    key*=1.-.32*exp(-abs(bank-6.5)*2.);
    if(p.y< -4. && bank>7.5)base+=warm*.1*wash;
  }
  if(!endWall && x>84. && p.y< -1.96){
    float seat=length(vec2(mod(x-108.+16.,32.)-16.,z- max(0.,32.+107.*exp(-x*x/20164.)-32.*pow(x/420.,1.5))));
    key*=1.-.46*exp(-seat*.38);
    key*=1.-.4*exp(-abs(x-84.)*.66);
  }
  surfaceSpill+=base*key;
`);

// A soft approximation of the parallel light strips in the barrel vault.
// The reflection travels over the visor with the eye. Fade the warm bounce
// at the portal so open space picks up a cooler horizon.
export function shuttleFinish(inside: { value: number }): Finish {
  return (shader) => {
    shader.uniforms.inBay = inside;
    shader.vertexShader =
      'varying vec3 shellPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n shellPoint=position;',
      );
    shader.fragmentShader =
      'varying vec3 shellPoint; uniform float inBay;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     vec3 V=normalize(vViewPosition);
     vec3 N=inverseTransformDirection(normal,viewMatrix);
     vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
     vec3 enamel=diffuseColor.rgb;
     vec3 pearl=vec3(1.,.73,.46);
     vec3 sky=vec3(.39,.61,.8);
     float up=N.y*.5+.5;
     float rim=pow(1.-clamp(dot(normal,V),0.,1.),3.);

     float glaze=smoothstep(.22,.85,R.y);
     float strip=pow(max(0.,1.-abs(R.y-.55)*2.1),5.);
     vec3 color=outgoingLight+inBay*pearl*(enamel*(.21+.12*(1.-up))+.038*glaze+.08*rim+.09*strip);
     vec3 p=shellPoint;
     vec2 grid=vec2(p.z*8.,p.y*2.+.05);
     vec2 edge=abs(fract(grid+.5)-.5);
     vec2 aa=max(fwidth(grid),vec2(.004));
     vec2 seams=(1.-smoothstep(.004-aa*.55,.004+aa*.55,edge))/(1.+38.*aa);
     if(enamel.r>.64 && abs(p.z)<.49){
       color*=1.-.39*max(seams.x,seams.y);
       color*=1.-.145*exp(-abs(abs(p.z)-.306)*90.);
     }
     if(p.z<-.295 && p.y>0. && enamel.b>enamel.g*1.25){
       float bars=pow(.5+.5*cos(24.*R.z+6.*p.x),16.);
       float horizon=smoothstep(-.19,.67,R.y);
       vec3 view=mix(sky*vec3(.25,.5,.68),vec3(.30,.25,.24),inBay);
       color=outgoingLight+inBay*view*(.025+.24*horizon+.41*rim);
       color+=pearl*inBay*bars*(.032+.13*glaze)+inBay*sky*(.085*strip+.08*glaze);
     }
     outgoingLight=color;
     #include <opaque_fragment>`,
      );
  };
}
