import { useEffect, useState } from 'react';
import { inspectorResults } from './inspectorResults';
import { buildCatalogue, catalogueMetadata } from './searchCatalogue';
import type { UsageIndex } from './usage';

function survey(metadata = catalogueMetadata(), index?: UsageIndex) {
  const catalogue = buildCatalogue(metadata, index);
  return { metadata, index, catalogue, results: inspectorResults(catalogue.records) };
}

export type UsageSurvey = ReturnType<typeof survey>;

// A return from flight can reuse the completed survey. Only data crosses the
// unmount boundary. A pending worker belongs to the mounted library alone.
export function useUsageSurvey(previous?: UsageSurvey) {
  const [data, setData] = useState(() => previous ?? survey());
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (data.index || error) return;
    let active = true;
    let worker: Worker | undefined;
    function dispose() {
      active = false;
      if (!worker) return;
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
      worker = undefined;
    }
    function fail(message?: string) {
      if (!active) return;
      dispose();
      setError(message || 'Usage worker unavailable');
    }
    // Strict Mode can discard the initial effect before this microtask runs.
    queueMicrotask(() => {
      if (!active) return;
      try {
        worker = new Worker(new URL('../structures/usage.worker.ts', import.meta.url), {
          type: 'module',
        });
        worker.onmessage = ({ data: reply }) => {
          if (!active) return;
          if (!(reply?.index instanceof Map)) return fail(reply?.error);
          try {
            const complete = survey(data.metadata, reply.index);
            dispose();
            setData(complete);
          } catch (reason) {
            fail(String(reason));
          }
        };
        worker.onerror = (event) => {
          event.preventDefault();
          fail(event.message);
        };
        worker.onmessageerror = () => fail();
        worker.postMessage(null);
      } catch (reason) {
        fail(String(reason));
      }
    });
    return dispose;
  }, [data, error]);
  return { data, error, retry: () => setError(undefined) };
}
