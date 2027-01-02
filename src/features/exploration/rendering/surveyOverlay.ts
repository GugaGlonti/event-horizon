import { surveyLayers } from '../surveyLayers';

export const surveyOverlay = /* glsl */ `
  uniform int uLayer;
  uniform float uChartWidth, uWindTick;

  vec3 windArrows(vec3 color,vec2 screen,vec2 uv) {
    vec2 flow = (texture2D(uWeather,uv).rg-.5)*80.;
    float kph = length(flow)*3.6;
    vec3 speed = mix(vec3(.1,.32,.55),vec3(.18,.92,.78),smoothstep(0.,50.,kph));
    speed = mix(speed,vec3(1.,.49,.18),smoothstep(50.,100.,kph));
    color = mix(color*.55,speed,.58);
    // Each glyph samples the tangent vector at its centre, projected by the pin frame.
    float spacing = 2./clamp(floor(uChartWidth/34.),6.,16.);
    vec2 center = floor(screen/spacing+.5)*spacing;
    float depth = 1.-dot(center,center);
    if (depth < .07) return color;
    vec3 p = vec3(center,sqrt(depth))*uFrame;
    vec2 at = vec2(atan(p.z,p.x)/(2.*PI),asin(clamp(p.y,-1.,1.))/PI)+.5;
    vec2 wind = (texture2D(uWeather,at).rg-.5)*80.;
    vec3 east = cross(vec3(0.,1.,0.),p);
    if (length(east)<.001) return color;
    east = normalize(east);
    vec2 dir = (uFrame*(east*wind.x+cross(p,east)*wind.y)).xy;
    if (length(dir)<.5) return color;
    dir = normalize(dir);
    vec2 q = (screen-center)/spacing;
    float x = dot(q,dir), y = abs(dot(q,vec2(-dir.y,dir.x)));
    float a = min(max(abs(x)-.27,y-.025),max(abs(x-.17)-.1,abs(.27-x-y)-.035));
    float aa = .9/max(10.,spacing*uChartWidth*.5);
    float pulse = fract(uWindTick*.75+dot(center,vec2(2.,3.)));
    float streak = 1.-smoothstep(.0,.11,abs(x+.25-pulse*.5));
    return mix(color,vec3(.65,.94,1.)+streak*.4,(1.-smoothstep(-aa,aa,a))*(.8+.2*streak));
  }

  vec3 surveyOverlay(vec3 color,vec3 p,vec2 screen,vec2 uv,float latitude) {
    vec4 sampleData = texture2D(uWeather,uv);
    float v = sampleData.r;
    if (uLayer == ${surveyLayers.indexOf('Wind')}) return windArrows(color,screen,uv);
    if (uLayer == ${surveyLayers.indexOf('Temperature')}) {
      vec3 tint = mix(vec3(.19,.36,.95),vec3(.44,.96,1.),smoothstep(0.,.5,v));
      tint = mix(tint,vec3(1.,.78,.26),smoothstep(.5,.65,v));
      return mix(color*.68,mix(tint,vec3(.98,.18,.12),smoothstep(.65,1.,v)),.7);
    }
    if (uLayer == ${surveyLayers.indexOf('Visibility')}) {
      vec3 tint = mix(vec3(1.,.18,.16),vec3(1.,.68,.22),smoothstep(.25,.5,v));
      return mix(color*.6,mix(tint,vec3(.17,.95,.73),smoothstep(.5,.75,v)),.67);
    }
    if (uLayer == ${surveyLayers.indexOf('Day / night')}) {
      float sunlight = smoothstep(.47,.53,v);
      vec3 sky = mix(vec3(.04,.09,.22),vec3(1.,.86,.52),sunlight);
      return color*(.33+.52*sunlight)+sky*.28+vec3(1.,.54,.1)*(.6-smoothstep(0.,.016,abs(v-.5))*.6);
    }
    if (uLayer == ${surveyLayers.indexOf('Seasons')}) {
      return mix(color*.67,sampleData.rgb,.72*smoothstep(.0,.45,sampleData.a));
    }
      // Feather the cell margins over neighbouring samples. Body-fixed texture
      // detail stays in place during rotation, including at the longitude seam.
      vec2 texel = 1. / vec2(textureSize(uWeather, 0));
      vec2 fringe = vec2(fbm(p*12.), fbm(p*12.+17.)) - .5;
      vec2 q = uv + texel * fringe * 2. * cos(latitude);
      vec4 w = texture2D(uWeather, q) * .4 +
        (texture2D(uWeather, q+texel.xy) + texture2D(uWeather, q-texel.xy) +
         texture2D(uWeather, q+texel*vec2(1.,-1.)) +
         texture2D(uWeather, q-texel*vec2(1.,-1.))) * .15;
      float strength = w.a;
      float strong = smoothstep(.65,.97,strength);
      float contour = 1. - smoothstep(.0, max(.006,fwidth(strength)*1.25),abs(strength-.80));
      vec3 tint = mix(w.rgb * (.56 + .48*strength), vec3(1.),strong*.42);
      color = mix(color*.65,tint,smoothstep(.04,.34,strength)*(.35+.52*strength));
      return mix(color,vec3(1.,.98,.86),contour*.9);
  }
`;
