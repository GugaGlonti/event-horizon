import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  DepthTexture,
  type Group,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  type PointLight,
  type Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { HangarPanels } from '@/features/characters/HangarPanels';
import { portPart } from '@/features/characters/portParts';
import type { CinematicSession } from './CinematicSession';

type Props = { direction: CinematicSession };
// The one live world draw feeds a bounded, single-frame lens pass. No history
// survives a cut. Match the main logarithmic depth buffer when recovering metres.
function lens() {
  const depth = new DepthTexture(1, 1);
  const buffer = new WebGLRenderTarget(1, 1, { depthTexture: depth, type: HalfFloatType });
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(2, 2);
  const uniforms = {
    image: { value: buffer.texture },
    distanceMap: { value: depth },
    pixel: { value: new Vector2() },
    focus: { value: 1 },
    range: { value: 1 },
    gain: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;
 uniform sampler2D image,distanceMap;
 uniform vec2 pixel;
 uniform float focus, range, gain;
 void main(){
 float z=exp2(texture2D(distanceMap,v).r*range)-1.;
 float coc=clamp(abs(z-focus)/max(z,.01)-.17,0.,1.);
 vec2 r=pixel*coc*2.7;
 vec3 c=texture2D(image,v).rgb*2.;
 for(int i=0;i<8;i++){
 float a=float(i)*.785398;
 c+=texture2D(image,v+r*vec2(cos(a),sin(a))).rgb;
 }
 c=c*.1*gain;
 float l=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(l),c,.87)*mix(vec3(.84,.98,1.12),vec3(1.09,1.025,.94),smoothstep(.0,.6,l));
 c*=1.-.39*dot(v-.5,v-.5);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  scene.add(new Mesh(geometry, material));
  return {
    buffer,
    scene,
    camera,
    uniforms,
    dispose() {
      buffer.dispose();
      depth.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
function Stage({ direction }: Props) {
  const pass = useMemo(lens, []);
  const size = useMemo(() => new Vector2(), []);
  const viewport = useMemo(() => new Vector4(), []);
  const prop = useRef<Group>(null),
    shadow = useRef<Group>(null),
    fill = useRef<PointLight>(null),
    lamp = useRef<PointLight>(null),
    motes = useRef<Points>(null);
  const parts = useMemo(() => portPart(direction.scene.prop, 'helios'), [direction]);
  const dust = useMemo(
    () =>
      Float32Array.from({ length: 3 * 128 }, (_, i) =>
        i % 3 === 1 ? ((i * 37) % 199) / 110 : Math.sin(i * 31.21) * 2.8,
      ),
    [],
  );
  useLayoutEffect(() => {
    direction.view.targetBuffer = pass.buffer;
    return () => {
      direction.view.targetBuffer = undefined;
      pass.dispose();
    };
  }, [direction, pass]);
  useFrame(({ gl, camera, scene }) => {
    const view = direction.view;
    if (!direction.directing) {
      if (prop.current) prop.current.visible = false;
      if (lamp.current) lamp.current.intensity = 0;
      if (fill.current) fill.current.intensity = 0;
      if (shadow.current) shadow.current.visible = false;
      if (motes.current) motes.current.visible = false;
      gl.render(scene, camera);
      return;
    }
    if (prop.current) {
      prop.current.visible = !!view.grip;
      prop.current.position.copy(view.prop);
      prop.current.rotation.y =
        view.grip?.kind === 'release' ? Math.min(1.8, (direction.time - view.grip.at) * 0.03) : 0;
      prop.current.rotation.z = view.grip?.kind === 'release' && view.grip.damaged ? 0.31 : 0;
    }
    if (shadow.current) {
      shadow.current.visible = !!view.grip;
      shadow.current.position.set(view.prop.x, view.mark.y + 0.006, view.prop.z);
    }
    if (fill.current) {
      fill.current.position.copy(view.mark);
      fill.current.position.y += 1.2;
      fill.current.position.z += 1;
      fill.current.intensity = 0.76;
    }
    if (lamp.current) {
      lamp.current.position.copy(view.prop);
      lamp.current.position.y += 0.12;
      lamp.current.intensity = view.power;
    }
    if (motes.current) {
      motes.current.visible = view.dust && !view.reduced;
      motes.current.position.copy(view.mark);
      motes.current.rotation.y = direction.time * 0.0007;
    }
    gl.getDrawingBufferSize(size);
    const scale = Math.min(1, 1920 / size.x, 1080 / size.y) * (direction.preview?.low ? 0.5 : 1);
    const { buffer, uniforms } = pass;
    buffer.setSize(
      Math.max(1, Math.floor(size.x * scale)),
      Math.max(1, Math.floor(size.y * scale)),
    );
    uniforms.pixel.value.set(1 / buffer.width, 1 / buffer.height);
    uniforms.range.value = Math.log2(camera.far + 1);
    uniforms.focus.value = view.focus;
    uniforms.gain.value = view.exposure;
    const previous = gl.getRenderTarget();
    try {
      gl.setRenderTarget(buffer);
      gl.render(scene, camera);
    } finally {
      gl.setRenderTarget(previous);
    }
    const preview = direction.preview;
    if (preview) {
      preview.measure(
        gl.info.render.calls,
        gl.info.render.triangles,
        gl.info.memory.textures,
        gl.info.memory.geometries,
      );
      gl.getViewport(viewport);
      // Fit the unmodified game aspect between the toolbar, rail and timeline.
      const w = viewport.z - 302,
        h = viewport.w - 268;
      const fit = Math.max(0.1, Math.min(w / viewport.z, h / viewport.w));
      gl.setViewport(
        (w - viewport.z * fit) / 2,
        218 + (h - viewport.w * fit) / 2,
        viewport.z * fit,
        viewport.w * fit,
      );
      try {
        gl.render(pass.scene, pass.camera);
      } finally {
        gl.setViewport(viewport);
      }
    } else gl.render(pass.scene, pass.camera);
    direction.presented();
  }, 1);
  return (
    <>
      <group ref={prop} visible={false} scale={0.125}>
        <group position-y={-0.39}>
          <HangarPanels items={parts} deck />
        </group>
      </group>
      <group ref={shadow} visible={false}>
        <mesh rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.095, 20]} />
          <meshBasicMaterial transparent opacity={0.45} color="#141620" depthWrite={false} />
        </mesh>
      </group>
      <pointLight ref={fill} intensity={0} color="#e5ebff" distance={3} />
      <pointLight ref={lamp} intensity={0} color="#ff6a30" distance={2.2} />
      <points ref={motes} visible={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#ffe0ae"
          transparent
          opacity={0.42}
          size={0.004}
          depthWrite={false}
        />
      </points>
    </>
  );
}
export function SceneEffects({ direction }: Props) {
  // Draw ordinary walking under the opening card first. Its shader variants
  // are then ready when the stage lights and lens pass leave the scene.
  useSyncExternalStore(direction.subscribe, direction.snapshot);
  return direction.directing || (direction.studio && direction.snapshot().phase === 'ready') ? (
    <Stage direction={direction} />
  ) : null;
}
