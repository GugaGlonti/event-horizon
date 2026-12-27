import { sites } from '@/engine/realms/structureSites';
import { inventory } from './architectureInventory';

self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    const site = sites.find((entry) => entry.id === data);
    if (!site) throw Error(`Missing inspection site ${data}`);
    self.postMessage({ rows: await inventory(site) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
