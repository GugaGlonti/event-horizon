const urls = {
  ironclad: new URL('./assets/ironclad.wav', import.meta.url).href,
  eclipse: new URL('./assets/eclipse.wav', import.meta.url).href,
  caldera: new URL('./assets/caldera.wav', import.meta.url).href,
  simmer: new URL('./assets/simmer.wav', import.meta.url).href,
  // Nearby traffic keeps its separate turbine signature.
  turbine: new URL('./assets/turbine.wav', import.meta.url).href,
  jets: new URL('./assets/jets.wav', import.meta.url).href,
  jetMist: new URL('./assets/jetMist.wav', import.meta.url).href,
  jetHull: new URL('./assets/jetHull.wav', import.meta.url).href,
  jetCinder: new URL('./assets/jetCinder.wav', import.meta.url).href,
  jetFoundry: new URL('./assets/jetFoundry.wav', import.meta.url).href,
  airflow: new URL('./assets/airflow.wav', import.meta.url).href,
};

export type EngineStem = keyof typeof urls;
export type EncodedEngine = Record<EngineStem, ArrayBuffer>;
export type EngineAssetLoader = (signal: AbortSignal) => Promise<EncodedEngine>;

export const loadEngineAssets: EngineAssetLoader = async (signal) => {
  const entries = await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`Unable to load engine ${name}: ${response.status}`);
      return [name, await response.arrayBuffer()] as const;
    }),
  );
  return Object.fromEntries(entries) as EncodedEngine;
};
