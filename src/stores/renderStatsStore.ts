import { create } from 'zustand';
import { emptySceneryStats } from '@/features/planets/rendering/visualBudget';
export const useRenderStatsStore = create<{
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  patches: number;
  cache: number;
  generationMs: number;
  visualMiB: number;
  scenery: ReturnType<typeof emptySceneryStats>;
  sceneryCells: number;
  sceneryInstances: number;
  cityBlocks: number;
  workerFailures: number;
  captureRequest: number;
  captureResult: string;
  captureComplete: boolean;
}>(() => ({
  fps: 0,
  frameMs: 0,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  patches: 0,
  cache: 0,
  generationMs: 0,
  visualMiB: 0,
  scenery: emptySceneryStats(),
  sceneryCells: 0,
  sceneryInstances: 0,
  cityBlocks: 0,
  workerFailures: 0,
  captureRequest: 0,
  captureResult: '',
  captureComplete: false,
}));
