import type { Site } from '@/engine/realms/structureSites';
import { inventory } from './architectureInventory';

self.onmessage = async ({ data }: MessageEvent<Site>) => {
  try {
    self.postMessage({ rows: await inventory(data) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
