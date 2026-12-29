import { useLayoutEffect } from 'react';
import { writeTestLink } from '@/features/realms/testLinks';
import type { Side } from './reports';
import { type Flight, type HeatMetric, heatMetrics, type Observation } from './trajectory';

interface Selection {
  report: string;
  flight: Flight;
  side: Side;
  metric: HeatMetric;
  sample: number;
}

interface Snapshot extends Selection {
  files: string[];
  samples: Observation[];
  rankedSamples: number[];
  cuts: number[];
  positionMode: 'interpolated' | 'recorded';
  clock: 'profile' | 'simulation';
}

declare global {
  interface Window {
    eventHorizonPerformance?: { trajectory(): Snapshot };
  }
}

// Keep inspection independent of the flight automation bridge. Nothing on the
// returned object can drive the UI, change a recording, or start a benchmark.
export function exposeTrajectory(snapshot: Snapshot) {
  const bridge = Object.freeze({ trajectory: () => structuredClone(snapshot) });
  window.eventHorizonPerformance = bridge;
  return () => {
    if (window.eventHorizonPerformance === bridge) delete window.eventHorizonPerformance;
  };
}

export function useTrajectoryStatus(
  selection: Selection,
  files: string[],
  samples: Observation[],
  ranked: Observation[],
) {
  const { report, flight, side, metric, sample } = selection;
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return;
    writeTestLink(
      {
        realm: 'performance',
        trajectory: flight,
        perfReport: report,
        perfSide: side,
        perfMetric: metric,
        perfSample: sample,
      },
      true,
    );
    return exposeTrajectory({
      report,
      flight,
      side,
      metric,
      sample,
      files,
      samples,
      cuts: heatMetrics[metric].cuts,
      rankedSamples: ranked.map((s) => s.sample),
      positionMode: flight === 'surface' ? 'interpolated' : 'recorded',
      clock: flight === 'surface' ? 'profile' : 'simulation',
    });
  }, [report, flight, side, metric, sample, files, samples, ranked]);
}
