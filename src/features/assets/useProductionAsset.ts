import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { type CompressedTexture, LoadingManager, type WebGLRenderer } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import basisJS from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import basisWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import type { AssetEntry } from '@/engine/assets/assetManifest';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { retainSceneResources } from '@/engine/rendering/sceneResources';

export interface LoadedProductionAsset {
  entry: AssetEntry;
  gltf: GLTF;
  networkMs: number;
  decodeMs: number;
  transferBytes: number;
}

type State =
  | { status: 'loading' }
  | { status: 'ready'; asset: LoadedProductionAsset }
  | { status: 'error'; error: string };

interface Lease {
  users: number;
  controller: AbortController;
  promise: Promise<LoadedProductionAsset>;
  release?: () => void;
}

const cache = new WeakMap<WebGLRenderer, Map<string, Lease>>();
const decoders = new WeakMap<WebGLRenderer, { loader: KTX2Loader; jobs: number }>();
const pending: State = { status: 'loading' };

function acquireDecoder(gl: WebGLRenderer) {
  let pool = decoders.get(gl);
  if (!pool) {
    const manager = new LoadingManager().setURLModifier((name) => {
      if (name === 'basis_transcoder.js') return basisJS;
      if (name === 'basis_transcoder.wasm') return basisWasm;
      return name;
    });
    pool = { loader: new KTX2Loader(manager).setWorkerLimit(2).detectSupport(gl), jobs: 0 };
    decoders.set(gl, pool);
  }
  const current = pool;
  current.jobs++;
  return {
    loader: current.loader,
    release: () => {
      if (--current.jobs) return;
      decoders.delete(gl);
      if (current.loader.transcoderPending) current.loader.dispose();
    },
  };
}

export async function decodeProductionTexture(gl: WebGLRenderer, data: ArrayBuffer) {
  const decoder = acquireDecoder(gl);
  try {
    return await new Promise<CompressedTexture>((resolve, reject) => {
      decoder.loader.parse(data, resolve, reject);
    });
  } finally {
    decoder.release();
  }
}

async function decode(
  gl: WebGLRenderer,
  entry: AssetEntry,
  url: string,
  controller: AbortController,
  raw: boolean,
) {
  const start = performance.now();
  const response = await fetch(url, { signal: controller.signal });
  if (!response.ok) throw new Error(`${entry.name} returned HTTP ${response.status}.`);
  const data = await response.arrayBuffer();
  controller.signal.throwIfAborted();
  const downloaded = performance.now();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const decoder =
    !raw && entry.extensions.includes('KHR_texture_basisu') ? acquireDecoder(gl) : undefined;
  if (decoder) loader.setKTX2Loader(decoder.loader);
  try {
    const gltf = await loader.parseAsync(data, '');
    return {
      entry,
      gltf,
      networkMs: downloaded - start,
      decodeMs: performance.now() - downloaded,
      transferBytes: data.byteLength,
    };
  } finally {
    decoder?.release();
  }
}

function productionUrl(entry: AssetEntry, raw: boolean) {
  return raw
    ? `${import.meta.env.BASE_URL}test-results/asset-pipeline/raw/${entry.id}.glb`
    : `${import.meta.env.BASE_URL}assets/${entry.file}`;
}

export function acquireProductionAsset(gl: WebGLRenderer, entry: AssetEntry, raw = false) {
  const url = productionUrl(entry, raw);
  let records = cache.get(gl);
  if (!records) {
    records = new Map();
    cache.set(gl, records);
  }
  const store = records;
  let lease = store.get(url);
  if (!lease) {
    const controller = new AbortController();
    const next: Lease = {
      users: 0,
      controller,
      promise: decode(gl, entry, url, controller, raw).then(
        (asset) => {
          next.release = retainSceneResources(asset.gltf.scene, () => undefined);
          if (controller.signal.aborted) {
            next.release();
            controller.signal.throwIfAborted();
          }
          return asset;
        },
        (error: unknown) => {
          // A retry can acquire a new lease before the old consumer unmounts.
          if (store.get(url) === next) store.delete(url);
          throw error;
        },
      ),
    };
    store.set(url, next);
    lease = next;
  }
  const current = lease;
  current.users++;
  let retained = true;
  return {
    result: current.promise,
    release: () => {
      if (!retained) return;
      retained = false;
      current.users--;
      queueMicrotask(() => {
        if (current.users || store.get(url) !== current) return;
        store.delete(url);
        current.controller.abort();
        current.release?.();
      });
    },
  };
}

/** A renderer-local lease shares textures and geometry. Only committed consumers start requests. */
export function useProductionAsset(entry: AssetEntry | undefined, raw = false, attempt = 0): State {
  const gl = useThree((state) => state.gl);
  const url = entry && productionUrl(entry, raw);
  const [result, setResult] = useState<{ url: string; attempt: number; state: State }>();
  useEffect(() => {
    if (!entry || !url) return;
    const lease = acquireProductionAsset(gl, entry, raw);
    let active = true;
    lease.result.then(
      (asset) => {
        if (active) {
          if (import.meta.env.DEV) renderDiagnostics.profile?.event(`asset:${url}`);
          setResult({ url, attempt, state: { status: 'ready', asset } });
        }
      },
      (error: unknown) => {
        if (active)
          setResult({
            url,
            attempt,
            state: {
              status: 'error',
              error: error instanceof Error ? error.message : String(error),
            },
          });
      },
    );
    return () => {
      active = false;
      lease.release();
    };
  }, [entry, gl, url, raw, attempt]);
  return result && result.url === url && result.attempt === attempt ? result.state : pending;
}
