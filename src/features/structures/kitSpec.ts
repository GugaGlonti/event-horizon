import type { Group } from 'three';
import type { KitPlan } from '@/engine/stations/structureKit';
import type { Shop } from './fabrication';

export interface KitSpec {
  id: string;
  name: string;
  parts: readonly string[];
  variants: readonly string[];
  plan: (variant: number) => KitPlan;
  models: (shop: Shop, plan: KitPlan) => Record<string, Group>;
  views?: Record<string, [number, number, number]>;
}
