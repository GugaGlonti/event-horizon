export const blastVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aCentre, aShape;
  varying vec2 vPoint;
  varying vec4 vShape;
  varying float vRadius;
  void main() {
    vec4 centre = modelViewMatrix * vec4(aCentre.xyz, 1.0);
    vec4 point = centre + vec4(position.xy * aCentre.w, 0.0, 0.0);
    vPoint = position.xy;
    vShape = aShape;
    vRadius = aCentre.w;
    vShape.w *= smoothstep(0.35, 1.5, -centre.z);
    gl_Position = projectionMatrix * point;
    #include <logdepthbuf_vertex>
  }
`;

export const blastFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 vPoint;
  varying vec4 vShape;
  varying float vRadius;

  float randomCell(vec2 p) {
    vec3 hash = fract(vec3(p.xyx) * 0.1031);
    hash += dot(hash, hash.yzx + 33.33);
    return fract((hash.x + hash.y) * hash.z);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 blend = fract(p);
    blend = blend * blend * (3.0 - 2.0 * blend);
    return mix(
      mix(randomCell(cell), randomCell(cell + vec2(1.0, 0.0)), blend.x),
      mix(randomCell(cell + vec2(0.0, 1.0)), randomCell(cell + 1.0), blend.x),
      blend.y
    );
  }

  void main() {
    #include <logdepthbuf_fragment>
    float radius = length(vPoint);
    if (radius >= 1.0) discard;
    float depth = sqrt(1.0 - radius * radius);
    float age = vShape.x;
    float style = vShape.z;
    vec3 color;
    float opacity;
    if (style < 0.5) {
      // Sculpt the edge and light the resulting lobes as if they were a rounded cloud.
      vec2 p = vPoint * 3.4 + vec2(vShape.y * 19.0, depth * 1.3 - age * 0.8);
      float cells = noise(p) * 0.58 + noise(p * 2.35 + vec2(age, depth)) * 0.30
        + noise(p * 6.1 - depth) * 0.12;
      float billows = radius + (0.5 - cells) * 0.49;
      float volume = 1.0 - smoothstep(0.34, 0.97, billows);
      float light = clamp(0.45 + vPoint.y * 0.24 - vPoint.x * 0.19 + cells * 0.32, 0.0, 1.0);
      float heat = (1.0 - smoothstep(0.06, 0.52, age)) * smoothstep(0.34, 0.85, cells + depth * 0.32);
      vec3 smoke = mix(vec3(0.017, 0.014, 0.015), vec3(0.19, 0.15, 0.13), light);
      vec3 fire = mix(vec3(0.93, 0.12, 0.009), vec3(1.0, 0.68, 0.19), heat * heat);
      color = mix(smoke, fire, smoothstep(0.06, 0.87, heat));
      opacity = volume * (1.0 - smoothstep(0.34, 1.0, age))
        * (0.54 + cells * 0.46) * smoothstep(0.0, 0.04, age + 0.015);
    } else if (style < 1.5 || style > 3.5) {
      vec3 tint = style > 4.5 ? vec3(0.42, 1.0, 0.56)
        : style > 3.5 ? vec3(0.24, 0.57, 1.0) : vec3(1.0, 0.32, 0.068);
      float core = exp(-24.0 * radius * radius);
      color = mix(tint, vec3(1.0, 0.95, 0.84), core);
      opacity = (core * 0.65 + exp(-5.4 * radius * radius) * 0.35)
        * (1.0 - smoothstep(0.6, 1.0, radius)) * (1.0 - age) * (1.0 - age);
    } else {
      float ripple = radius - 0.77 + (noise(vPoint * 7.0 + vShape.y) - 0.5) * 0.09;
      float front = exp(-700.0 * ripple * ripple);
      float wake = exp(-85.0 * (ripple + 0.075) * (ripple + 0.075));
      color = style > 2.5 ? mix(vec3(0.045, 0.46, 1.0), vec3(0.55, 0.94, 1.0), front)
        : mix(vec3(0.83, 0.14, 0.017), vec3(1.0, 0.59, 0.25), front);
      opacity = (front * 0.68 + wake * 0.32) * sin(age * 3.14159) * (1.0 - age);
    }
    opacity *= vShape.w;
    if (opacity < 0.004) discard;
    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
      // Depth-test the rounded front of the blast where puffs roll over hull and terrain.
      if (vIsPerspective != 0.0) {
        float thickness = vRadius * (style < 0.5 ? 0.7 : 0.36);
        float front = min(thickness * depth, (vFragDepth - 1.0) * 0.8);
        gl_FragDepth = log2(vFragDepth - front) * logDepthBufFC * 0.5;
      }
    #endif
    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`;

export const sparkVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aCentre, aShape;
  varying vec2 vPoint;
  varying float vHeat;
  void main() {
    vec3 centre = (modelViewMatrix * vec4(aCentre.xyz, 1.0)).xyz;
    vec3 trail = mat3(modelViewMatrix) * aShape.xyz;
    vec2 across = vec2(trail.y, -trail.x);
    across = dot(across, across) > 0.00001 ? normalize(across) : vec2(1.0, 0.0);
    vec3 point = centre + trail * (position.y * 0.5 - 0.5);
    point.xy += across * position.x * aCentre.w;
    vPoint = position.xy;
    vHeat = aShape.w * smoothstep(0.4, 1.3, -point.z);
    gl_Position = projectionMatrix * vec4(point, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

export const sparkFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 vPoint;
  varying float vHeat;
  void main() {
    #include <logdepthbuf_fragment>
    float along = vPoint.y * 0.5 + 0.5;
    float width = mix(0.14, 0.95, along);
    float core = (1.0 - smoothstep(0.0, width, abs(vPoint.x))) * along;
    float cap = 1.0 - smoothstep(0.74, 1.0, along);
    float opacity = core * cap * vHeat;
    if (opacity < 0.004) discard;
    vec3 color = mix(vec3(0.75, 0.11, 0.012), vec3(1.0, 0.82, 0.51), core * vHeat);
    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`;
