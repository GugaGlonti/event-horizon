import type { MeshStandardMaterial } from 'three';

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
        '#include <opaque_fragment>',
        `
        vec3 p=localP, n=normalize(localN);
        float px=max(.012,length(fwidth(p))*.32);
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        ${body}
        #include <opaque_fragment>`,
      );
  };
}

export const mantaPaint = finish(`
  
  float sun=max(0.,dot(n,normalize(vec3(-.72,1.,.51))));
  vec3 key=vec3(.27,.30,.39)*(.79+n.y*.46)+vec3(.93,.73,.47)*sun;
  key+=vec3(.295,.137,.063)*max(0.,n.z);
  vec3 color=diffuseColor.rgb*key+outgoingLight*.21+vec3(.14,.20,.27)*rim;
  vec2 panel=vec2(p.x/41.,atan(p.y,p.z)*3.81972);
  vec2 d=abs(fract(panel+.5)-.5)*vec2(41.,max(3.,length(p.yz)*.262));
  float seam=joint(min(d.x,d.y),.15,px);
  float grain=hashCell(vec2(p.x,p.y+p.z)*2.);
  color*=1.+.037*(hashCell(panel)-.5)-.56*seam/(1.+px*.9)+.04*(grain-.5)*(1.-smoothstep(.2,.8,px));
  outgoingLight=color;
`);

export const lipPaint = finish(`
  float sun=max(0.,dot(n,normalize(vec3(-.72,1.,.51))));
  vec3 key=vec3(.51,.46,.41)+vec3(.71,.60,.4)*sun;
  outgoingLight=diffuseColor.rgb*key+outgoingLight*.21+vec3(.10,.12,.17)*rim;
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
  vec3 cool=vec3(.24,.27,.39);
  vec3 metal=base*(cool*.6+warm*(.26+rear*.6+lamp*(.46+pool*2.7)));
  metal+=rim*vec3(.075,.054,.03)+warm*.14*pool*lamp;
  if(side>=48.9 && side<84.7 && p.y> -33. && p.y<5.4){
    vec3 ivory=vec3(1.,.76,.51);
    metal=base*(vec3(.39,.37,.35)+ivory*(.44+.22*abs(n.y)+.19*lamp));
    if(p.y< -8.95)metal*=.48+.32*smoothstep(10.,25.,-p.y)+.09*abs(n.y);
    metal+=warm*.065*exp(-abs(p.y+7.5)*2.);
    if(p.y> -6.1 && p.y< -5.9){
      vec2 grid=p.xz/3.;
      vec2 seams=abs(fract(grid+.5)-.5);
      metal*=1.-.42*joint(min(seams.x,seams.y),.004,px*.17);
      metal*=.65;metal+=ivory*.09*pow(abs(cos(p.x*.62)),9.);
    }
  }
  if(p.y< -47.7 && n.y>.76){
    float stripe=abs(side-14.);
    vec2 grid=p.xz/vec2(4.,6.);
    float variation=hashCell(grid);
    float halo=abs(length(vec2(side-41.,p.z-60.*clamp(floor(p.z/60.+.5),-1.,1.)))-26.);
    float bar=pow(abs(cos(p.x*.44+variation*.3+.12*sin(p.z*4.))),8.);
    float edge=exp(-abs(side-74.)*.088);
    metal=base*(cool*1.12+warm*(.54+lamp*.26+variation*.21));
    metal+=warm*((.11+.44*bar)*(edge*1.14+rear*.94)+.47*exp(-halo*.91)+.17*exp(-halo*.15));
    metal+=vec3(1.,.74,.44)*(.61*exp(-stripe*1.1)+.14*exp(-stripe*.22));
    vec2 d=abs(fract(grid+.5)-.5);
    metal*=1.-.44*joint(min(d.x,d.y),.009,px*.13)/(1.+px*4.);
  }
  outgoingLight=metal+outgoingLight*.11;
`);

export const galleryPaint = finish(`
  vec3 base=diffuseColor.rgb;
  float x=abs(p.x),z=abs(p.z);
  float tile=hashCell(p.xz/2.);
  vec2 edge=abs(fract(p.xz/2.+.5)-.5);
  float seam=joint(min(edge.x,edge.y),.004,.45*px);
  float bands=abs(fract((x-76.)/8.+.5)-.5)*8.;
  float halo=exp(-1.6*bands);
  vec3 warm=vec3(1.,.60,.26);
  vec3 key=vec3(.31,.36,.48)+warm*(.36+.32*halo);
  if(p.y< -1.97 && abs(n.y)>.68){
    key*=1.+.066*(tile-.5)-.35*seam/(1.+8.*px);
    key+=warm*.48*halo*pow(.5+.5*cos(z*.5236),4.);
  }
  if(x>72. && x<85. && p.y<16.) {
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
    float shine=pow(max(0.,dot(normal,normalize(vec3(-.2,.6,.77)))),12.);
    key+=vec3(.5,.4,.29)*shine;
    if(p.y< -4. && bank>7.5)base+=warm*.1*wash;
  }
  if(x>84. && p.y< -1.96){
    float seat=length(vec2(mod(x-108.+16.,32.)-16.,z- max(0.,32.+107.*exp(-x*x/20164.)-32.*pow(x/420.,1.5))));
    key*=1.-.46*exp(-seat*.38);
    key*=1.-.4*exp(-abs(x-84.)*.66);
  }
  outgoingLight=base*key+outgoingLight*.14+rim*vec3(.13,.13,.14);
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
     float key=max(0.,dot(N,normalize(vec3(-.72,.8,.44))));
     float glaze=smoothstep(.22,.85,R.y);
     float strip=pow(max(0.,1.-abs(R.y-.55)*2.1),5.);
     vec3 lighting=mix(vec3(.29,.32,.4),vec3(.57,.53,.49),up)
                  +inBay*pearl*(.21+.12*(1.-up))+key*vec3(.49,.39,.27);
     vec3 color=outgoingLight*.34+enamel*lighting;
     color+=mix(sky,pearl,inBay)*(.038*glaze+.08*rim+.09*strip);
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
       color=vec3(.009,.014,.024)+view*(.025+.24*horizon+.41*rim);
       color+=pearl*inBay*bars*(.032+.13*glaze)+sky*(.085*strip+.08*glaze);
     }
     outgoingLight=color;
     #include <opaque_fragment>`,
      );
  };
}
