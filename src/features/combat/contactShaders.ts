const waveVaryings = /* glsl */ `
  varying vec4 vWave, vStyle;
  varying vec3 sphere;
  varying float rim, inside;
`;

export const shieldVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aWave, aStyle;
  ${waveVaryings}
  void main(){
    sphere=position;
    vWave=aWave;
    vStyle=aStyle;
    float time=abs(aWave.w), d=distance(aWave.xyz,position);
    float wave=d-1.42*sqrt(time);
    float dent=(.14*exp(-5.*d-7.*time)-.058*exp(-abs(wave)*16.-2.6*time))*abs(aStyle.w);
    float sink=aWave.w<0.?smoothstep(.15,.83,time)*.13*(1.-smoothstep(.0,1.5,d)):0.;
    vec4 p=modelViewMatrix*instanceMatrix*vec4(position*(1.-dent-sink),1.);
    mat3 m=mat3(instanceMatrix);
    vec3 lengths=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    vec3 n=normalMatrix*m*(normal/lengths);
    vec3 local=((cameraPosition-instanceMatrix[3].xyz)*m)/lengths;
    inside=dot(local,local)<1.?1.:0.;
    rim=1.-abs(dot(normalize(n),normalize(p.xyz)));
    gl_Position=projectionMatrix*p;
    #include <logdepthbuf_vertex>
  }`;

export const shieldFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  ${waveVaryings}
  float hash(vec2 p){return fract(sin(dot(p,vec2(17.23,63.17)))*4199.61);}
  vec4 honey(vec2 p){
   vec2 a=vec2(1.,1.732),b=mod(p,a)-a*.5,c=mod(p-a*.5,a)-a*.5;
   vec2 k=dot(b,b)<dot(c,c)?b:c;
   return vec4(k,p-k);
  }
  void main(){
   #include <logdepthbuf_fragment>
   float time=abs(vWave.w);
   float breach=vWave.w<0.?1.:0.;
   vec3 strike=vWave.xyz;
   float needle=vStyle.w<0.?1.:0.;
   float strength=abs(vStyle.w);
   vec3 hue=vStyle.rgb;
   if(!gl_FrontFacing&&inside<.5) discard;
   vec3 n=normalize(sphere);
   vec3 ax=normalize(cross(strike,abs(strike.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.)));
   vec2 q=vec2(dot(ax,n),dot(cross(ax,strike),n));
   float d=distance(strike,n);
   float a=atan(q.y,q.x+.00001);
   float wave=1.42*sqrt(time);
   float jitter=sin(a*39.+time*5.)*.009+sin(a*14.-time*2.)*.006;
   float f=d-wave+jitter;
   float ring=exp(-abs(f)*39.);
   float ripples=exp(-abs(f+.14)*20.)*(.44+.34*cos(f*117.));
   float leading=1.-smoothstep(.0,.13,f);
   float core=exp(-d*10.-time*4.)*2.;
   vec4 cell=honey(vec2(atan(n.z,n.x),asin(n.y))*15.);
   float edge=max(abs(cell.x),dot(abs(cell.xy),vec2(.5,.866)));
   float lattice=smoothstep(.443,.501,edge);
   float noise=hash(floor(cell.zw*4.+.5));
   float pulse=exp(-abs(d-.8*wave)*4.);
   float breakline=breach*smoothstep(.02,.20,time);
   float crack=abs(sin(a*6.7+.23*sin(d*30.)+.18*sin(a*79.)+1.2*sin(a*7.)));
   float fork=(1.-smoothstep(.02,.09,crack))*leading*exp(-d*1.72);
   float cut=breakline*smoothstep(.13,.5,1.64*time-.69*d+noise*.31);
   vec3 cold=mix(vec3(.018,.19,.95),vec3(.08,.92,1.),rim*.58+pulse*.29);
   vec3 shade=mix(cold,hue,.7*exp(-d*1.23)+ring*.26);
   shade=mix(shade,vec3(1.,.25,.038),breakline*(.41+.55*noise)*leading);
   shade+=core+ring*.43+fork*.65;
   float grid=lattice*(.25+.71*noise)*(.22+.83*pulse)*leading;
   float opacity=core+ring*1.04+ripples*.51+grid+.11*pulse+.56*rim*rim*leading;
   opacity+=fork*(1.9*breakline+needle*2.)+lattice*cut;
   opacity*=1.-smoothstep(.13,1.04,time);
   opacity*=1.-cut;
   opacity*=mix(.76,.38,inside)*min(1.2,strength);
   gl_FragColor=vec4(shade,opacity);
   #include <colorspace_fragment>
  }`;

export const scorchVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aHeat;
  varying vec4 vHeat;
  varying vec2 v;
  void main(){
    v=uv;
    vHeat=aHeat;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
  }`;

export const scorchFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec4 vHeat;
  varying vec2 v;
  float h(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){
   #include <logdepthbuf_fragment>
   float time=vHeat.w;
   float seed=dot(vHeat.rgb,vec3(4.,1.,3.));
   vec3 hue=vHeat.rgb;
   vec2 uv=2.*v-1.;
   float a=atan(uv.y,uv.x);
   float d=length(uv);
   float grit=n(uv*43.)*.5+n(uv*14.)*.5;
   float t=d+(n(uv*9.+seed)-.5)*.167+.037*sin(a*8.+seed);
   float slit=abs(sin(a*6.6+sin(a*14.)+.26*sin(d*22.)+.053*sin(d*134.)));
   float spoke=(1.-smoothstep(.0,.11,slit))*(1.-smoothstep(.29,.82,d));
   float edge=exp(-abs(t-.37)*19.);
   float glow=exp(-time*1.08);
   vec3 steel=mix(vec3(.002,.003,.004),vec3(.105,.091,.088)*grit,smoothstep(.22,.32,t));
   vec3 hot=mix(vec3(1.,.112,.01),hue,.88*exp(-time*7.));
   vec3 layer=steel+hot*(edge*(.57+grit)*(.29+glow*1.75)+spoke*glow*1.5+exp(-t*4.)*glow);
   layer*=.46+grit;
   float spread=smoothstep(.46,.96,t+.12*sin(39.*a)+.15*grit);
   gl_FragColor=vec4(layer,max(spoke,1.-spread));
   #include <colorspace_fragment>
  }`;
