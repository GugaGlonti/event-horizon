import { MAX_RCS_PORTS } from './rcs';

// Each instance is a nozzle-local volume. Skip closed ports before rasterization.
export const jetVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec4 uState[${MAX_RCS_PORTS}];
  varying vec4 state;
  varying vec3 eye, ray;
  varying float seed;
  void main() {
    state = uState[gl_InstanceID];
    seed = float(gl_InstanceID) * 1.72;
    if (state.w > 0.) {
      mat4 mv = modelViewMatrix * instanceMatrix;
      eye = (inverse(mv) * vec4(0.,0.,0.,1.)).xyz;
      ray = position - eye;
      gl_Position = projectionMatrix * mv * vec4(position,1.);
    } else {
      gl_Position = vec4(2.,2.,2.,1.);
    }
    #include <logdepthbuf_vertex>
  }
`;

export const jetFragment = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec4 state;
  varying vec3 eye, ray;
  varying float seed;
  uniform vec3 uStyle;
  uniform vec2 uBalance;

  float hashGas(vec3 p) {
    p = fract(p * vec3(.1031,.11369,.13787));
    p += dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }

  float field(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    vec2 a = vec2(1.,0.);
    return mix(
      mix(mix(hashGas(i),hashGas(i+a.xyy),f.x),mix(hashGas(i+a.yxy),hashGas(i+a.xxy),f.x),f.y),
      mix(mix(hashGas(i+a.yyx),hashGas(i+a.xyx),f.x),mix(hashGas(i+a.yxx),hashGas(i+1.),f.x),f.y),
      f.z);
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 dir = normalize(ray);
    vec3 a = (vec3(-.69,-.69,.041)-eye)/dir, b = (vec3(.69,.69,3.31)-eye)/dir;
    vec3 farP = max(a,b), nearP = min(a,b);
    float exitT = min(farP.x,min(farP.y,farP.z));
    float start = max(0.,max(nearP.x,max(nearP.y,nearP.z)));
    float age = state.x, off = state.y, pressure = state.z, gas = state.w;
    float len = uStyle.x*(.96+.12*sin(24.*age))*(1.-exp(-age*29.))+.18;
    len *= uBalance.x;
    float fade = off*5.7;
    float flash = uStyle.z*exp(-age*31.);
    vec3 rad = vec3(0.);
    // The valve cuts the core immediately. The last packet of gas travels outward.
    const int steps = 16;
    float ds = max(0.,exitT-start)/float(steps);
    for (int j=0;j<steps;j++) {
      vec3 p = eye+dir*(start+(float(j)+.5)*ds);
      float z = max(0.,p.z-.063), t = z/len;
      float d = length(p.xy+.025*z*vec2(sin(z*8.-age*27.),cos(z*5.2-age*19.)));
      vec3 q = vec3(p.xy*6.,z*3.-age*10.+seed);
      float n = field(q);
      float r = .047+z*(.062+.116*n)*uStyle.y+.18*off;
      float density = d*d/(r*r);
      float cloud = exp(-density-1.85*t)*(.32+1.35*n)
        * (1.-smoothstep(.72,1.23,t-fade*.48))*smoothstep(-.06,.1,z-fade);
      float mist = exp(-density/3.1)*.22*(1.-smoothstep(.11,1.2,t-fade*.45))
        * smoothstep(-.1,.22,z-fade)*n;
      float core = exp(-d*d*520.-5.6*t);
      float glow = exp(-48.*d*d-19.*z*z);
      rad += ds*((vec3(.48,.79,1.)*cloud+vec3(.36,.65,.91)*mist)*gas*1.52/(r+.04)
        + vec3(.92,.98,1.)*core*pressure*17.+vec3(.37,.71,1.)*glow*pressure*(1.9+6.*flash));
    }
    gl_FragColor = vec4((1.-exp(-rad))*uBalance.y*exp(-off*9.),1.);
  }
`;
