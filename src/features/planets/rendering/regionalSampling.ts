export const regionalSampling = /* glsl */ `
  uniform sampler2D uRegionTexture,uRegionPrevious;
  uniform vec4 uRegionEast,uRegionOldEast;
  uniform vec3 uRegionNorth,uRegionOldNorth;
  uniform float uRegionBlend;
  float regionalUV(vec4 east,vec3 north,vec3 p,out vec2 uv){
    uv=vec2(.5);
    float hemisphere=dot(p,cross(east.xyz,north));
    if(east.w<=0.||hemisphere<.7)return 0.;
    vec2 offset=vec2(dot(p,east.xyz),dot(p,north))*east.w/hemisphere;
    uv+=offset;
    return 1.-smoothstep(.33,.48,max(abs(offset.x),abs(offset.y)));
  }
`;
