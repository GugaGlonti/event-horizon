export const fixtureShader = /*glsl*/ `
uniform int uLampCount;
uniform bool uSharedLampFrame;
uniform vec3 uFieldLow,uFieldHigh;
uniform mat4 uLampFrame[8];
uniform vec4 uLampPosition[8],uLampPower[8],uLampAxis[8],uLampMin[8],uLampMax[8],uLampRooms[8],uLampSize[8];

// Work in room coordinates. A ray crossing a wall can pass only through the
// exposed part of the front door. Test the crossing point, not just the viewer.
bool throughRoom(vec3 p,vec3 q,vec3 front,vec3 extent,float opening){
  p-=front;q-=front;
  vec3 low=vec3(-extent.x,0.,-extent.y),high=vec3(extent.x,4.,0.);
  if(any(lessThan(max(p,q),low))||any(greaterThan(min(p,q),high)))return true;
  vec3 ray=q-p;
  vec3 inv=1./mix(vec3(.00001),ray,greaterThan(abs(ray),vec3(.00001)));
  vec3 a=(low-p)*inv,b=(high-p)*inv;
  vec3 nearHit=min(a,b),farHit=max(a,b);
  float start=max(nearHit.x,max(nearHit.y,nearHit.z));
  float end=min(farHit.x,min(farHit.y,farHit.z));
  if(start>=end||start>=.999||end<=.001||(start<=.001&&end>=.999))return true;
  if(start>.001&&end<.999)return false;
  float t=-p.z*inv.z;
  vec2 hit=p.xy+t*ray.xy;
  return t>=0.&&t<=1.&&abs(hit.x)<extent.z&&hit.y>=0.&&hit.y<opening;
}

vec3 lampResponse(int i,vec3 p,vec3 n){
    if(any(lessThan(p,uLampMin[i].xyz))||any(greaterThan(p,uLampMax[i].xyz)))return vec3(0.);
    vec3 q=uLampPosition[i].xyz;
    vec4 axis=uLampAxis[i];
    if(axis.w<0.) {
      vec2 radial=p.xz-q.xz;
      q.xz+=radial*(-axis.w/max(.001,length(radial)));
    }else q.z+=clamp(p.z-q.z,-axis.w,axis.w);
    vec3 toward=q-p;
    float d2=dot(toward,toward);
    float r2=d2*uLampPosition[i].w;
    if(r2>=1.||dot(n,toward)<=0.)return vec3(0.);

    vec4 room=uLampRooms[i],size=uLampSize[i];
    if(size.y>0. && min(abs(p.x-room.x),abs(p.x-room.y))<size.y+uLampPower[i].w){
      if(!throughRoom(p,q,vec3(room.x,size.x,room.z),size.yzw,room.w)
       ||!throughRoom(p,q,vec3(room.y,size.x,room.z),size.yzw,3.7))return vec3(0.);
    }
    vec3 L=toward*inversesqrt(max(d2,.001));
    float cone=dot(axis.xyz,axis.xyz)<.01?1.:smoothstep(.0,.68,-dot(axis.xyz,L));
    float attenuation=(1.-r2)*(1.-r2)/(1.+6.*r2);
    return uLampPower[i].rgb*(cone*attenuation*dot(n,L));
}

#ifdef GROUP_POINT_LAMPS
uniform bool uPointGroup;
// Four independent point sources in one rigid frame. Sphere falloff is zero
// outside each range. Inactive slots have zero power, even during a tier change.
vec3 pointGroup(int i,vec3 p,vec3 n){
  mat4 positions=mat4(uLampPosition[i],uLampPosition[i+1],uLampPosition[i+2],uLampPosition[i+3]);
  mat4 points=transpose(positions);
  vec4 x=points[0]-p.x,y=points[1]-p.y,z=points[2]-p.z;
  vec4 d2=x*x+y*y+z*z;
  vec4 r2=d2*uLampPosition[0].w;
  vec4 inv=inversesqrt(max(d2,vec4(.001)));
  x*=inv;y*=inv;z*=inv;
  vec3 axis=uLampAxis[0].xyz;
  vec4 cone=dot(axis,axis)<.01?vec4(1.):smoothstep(.0,.68,-(x*axis.x+y*axis.y+z*axis.z));
  vec4 falloff=max(1.-r2,vec4(0.));
  vec4 power=cone*(falloff*falloff/(1.+6.*r2))*max(vec4(0.),x*n.x+y*n.y+z*n.z);
  return uLampPower[i].rgb*power.x+uLampPower[i+1].rgb*power.y
        +uLampPower[i+2].rgb*power.z+uLampPower[i+3].rgb*power.w;
}

#endif
vec3 fixtureLight(vec3 world,vec3 worldNormal){
  vec3 result=vec3(0.);
  vec3 p=(uLampFrame[0]*vec4(world,1.)).xyz;
  if(uSharedLampFrame && (any(lessThan(p,uFieldLow))||any(greaterThan(p,uFieldHigh))))return result;
  vec3 n=mat3(uLampFrame[0])*worldNormal;
  #ifdef GROUP_POINT_LAMPS
    if(uPointGroup)return pointGroup(0,p,n)+pointGroup(4,p,n);
  #endif
  for(int i=0;i<uLampCount;i++){
      if(!uSharedLampFrame){
        p=(uLampFrame[i]*vec4(world,1.)).xyz;
        n=mat3(uLampFrame[i])*worldNormal;
      }
      result+=lampResponse(i,p,n);
  }
  return result;
}
`;
