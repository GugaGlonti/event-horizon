// Loaded only on request from the Vite version of the documentation.
import {
  AnimationClip,
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { characterPlayback } from '../../src/features/assets/characterPlayback';
import { illustratedCoat } from '../../src/features/characters/illustratedCoat';
import { portraitFrame } from '../../src/features/characters/portraitFrame';
import { characterMotion } from '../../src/features/characters/studyClip';

export function viewer(
  host: HTMLElement,
  path: string,
  bear: boolean,
  photo: string,
  actor: string,
) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const stage = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.01, 50);
  const controls = new OrbitControls(camera, renderer.domElement);
  const key = new DirectionalLight(0xffeddb, 2.4);
  key.position.set(3, 5, -4);
  stage.add(new HemisphereLight(0xe4ffff, 0xe7ccb9, 1.8), key);
  const bar = document.createElement('div');
  bar.className = 'tools row';
  const toggle = document.createElement('button');
  const compare = document.createElement('button');
  compare.textContent = 'Compare portrait';
  compare.setAttribute('aria-pressed', 'false');
  const viewport = document.createElement('div');
  const reference = new Image();
  reference.alt = `${actor} reference portrait`;
  reference.src = photo;
  reference.hidden = true;
  viewport.append(reference, renderer.domElement);
  const seek = document.createElement('input');
  seek.type = 'range';
  seek.min = '0';
  seek.max = '1';
  seek.step = '0.001';
  seek.setAttribute('aria-label', 'Clip position');
  const label = document.createElement('span');
  bar.append(label, toggle, seek, compare, 'Drag to orbit');
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed = false;
  let playback: ReturnType<typeof characterPlayback> | undefined;
  let clips: AnimationClip[] = [];
  let bind: Object3D | undefined;
  const id = path.match(/crew-[a-z]+/)?.[0] ?? '';
  let name = '';
  let previous = 0;
  let requested: number | undefined;
  let frame = 0;
  let radius = 1;
  let face: ReturnType<typeof portraitFrame>;
  let gaze: Object3D | undefined;
  const center = new Vector3();
  const focus = new Vector3();
  function followHead() {
    if (reference.hidden || !face || !gaze) return;
    gaze.getWorldPosition(focus).add(face.offset);
    focus.y -= face.size.y * 0.1;
    camera.position.sub(controls.target).add(focus);
    controls.target.copy(focus);
  }

  function draw(now: number) {
    frame = 0;
    const source = AnimationClip.findByName(clips, name);
    const clip = source && bind ? characterMotion(id, bind, source) : undefined;
    if (!clip || !playback || disposed) return;
    const dt = Math.min(0.065, (now - previous) / 1000);
    previous = now;
    playback.sample(clip, dt, playing, undefined, (phase) => {
      const t = requested ?? phase;
      seek.value = String(t);
      requested = undefined;
      if (t === 1 && playing) {
        playing = false;
        toggle.textContent = 'Play';
      }
      return t;
    });
    followHead();
    renderer.render(stage, camera);
    if (playing) schedule();
  }
  function schedule() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const canvas = renderer.domElement;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    const distance =
      !reference.hidden && face
        ? Math.max(face.size.y * 2.3, (Math.hypot(face.size.x, face.size.z) * 1.94) / camera.aspect)
        : (radius * 3.35) / Math.min(1, camera.aspect);
    camera.position
      .sub(controls.target)
      .setLength(distance * camera.zoom)
      .add(controls.target);
    controls.update();
    schedule();
  }
  const observer = new ResizeObserver(resize);
  controls.addEventListener('change', schedule);
  compare.onclick = () => {
    const comparing = Boolean(reference.hidden);
    reference.hidden = !comparing;
    viewport.classList.toggle('comparison', comparing);
    compare.setAttribute('aria-pressed', String(comparing));
    compare.textContent = comparing ? 'Full body' : 'Compare portrait';
    controls.target.copy(center);
    camera.zoom = comparing ? 1.8 : 1;
    camera.position.set(comparing ? 0.86 : 1.45, comparing ? 0.04 : 0.2, -1).add(center);
    followHead();
    resize();
  };
  toggle.onclick = () => {
    playing = !playing;
    if (playing && seek.value === '1') requested = 0;
    toggle.textContent = playing ? 'Pause' : 'Play';
    schedule();
  };
  seek.oninput = () => {
    playing = false;
    toggle.textContent = 'Play';
    requested = seek.valueAsNumber;
    schedule();
  };
  function select(next: string) {
    name = next;
    label.textContent = next;
    requested = 0;
    toggle.textContent = playing ? 'Pause' : 'Play';
    schedule();
  }
  function releaseModel() {
    stage.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      if (part instanceof SkinnedMesh) part.skeleton.dispose();
      part.geometry.dispose();
      for (const material of [part.material].flat()) material.dispose();
    });
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader
    .loadAsync(path)
    .then(({ scene, animations }) => {
      stage.add(scene);
      if (disposed) return releaseModel();
      clips = animations;
      bind = scene.getObjectByName('Seat')?.clone();
      playback = characterPlayback(scene, bear);
      scene.traverse((part) => {
        if (part instanceof SkinnedMesh)
          for (const material of [part.material].flat())
            material.onBeforeCompile = illustratedCoat.apply;
      });
      face = portraitFrame(scene);
      gaze = scene.getObjectByName('Gaze');
      compare.hidden = !face || !gaze;
      const box = new Box3().setFromObject(scene, true);
      box.getCenter(center);
      controls.target.copy(center);
      radius = box.getSize(new Vector3()).length() / 2;
      camera.position.set(1.45, 0.2, -1).add(controls.target);
      host.className = 'stage';
      host.replaceChildren(viewport, bar);
      resize();
      observer.observe(renderer.domElement);
      host.scrollIntoView({ block: 'nearest' });
    })
    .catch(() => {
      if (!disposed)
        host.textContent = 'Model unavailable. Check the asset or use Compare artwork.';
    });
  return {
    select,
    dispose() {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      playback?.dispose();
      releaseModel();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
