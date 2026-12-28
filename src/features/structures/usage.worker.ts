import { sites } from '@/engine/realms/structureSites';
import { addCrewUsage } from '@/features/assets/crewUsage';
import { addProductionUsage } from '@/features/assets/productionUsage';
import { inventory } from './architectureInventory';
import type { Source } from './architectureMetrics';
import { buildUsage } from './structureUsage';

self.onmessage = async () => {
  try {
    const surveys = new Map<string, Source[]>();
    for (const site of sites) {
      surveys.set(site.id, await inventory(site, true));
    }
    const index = buildUsage(surveys);
    addCrewUsage(index);
    addProductionUsage(index);
    self.postMessage({ index });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
