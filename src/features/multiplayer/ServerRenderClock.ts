import { MAX_SUPPORT_GAP } from '@/engine/network/SnapshotBuffer';

// Estimate the current server time between snapshots. A late packet must not
// rewind a rotating world. Correct small receipt jitter by changing the rate,
// and stop extrapolating during a stall. Rejoins reset at the first snapshot.
export class ServerRenderClock {
  time = 0;

  reset(time: number) {
    this.time = time;
  }

  advance(dt: number, latest: number, age: number) {
    const limit = latest + MAX_SUPPORT_GAP;
    const target = Math.min(limit, latest + Math.max(0, age));
    const next = this.time + dt;
    const error = target - next;
    // Recover ordinary retransmission gaps by slewing, even when several
    // delayed snapshots reach the client in a single frame.
    if (error > MAX_SUPPORT_GAP) this.time = target;
    else {
      const correction = Math.max(-0.1, Math.min(0.1, error * 3)) * dt;
      this.time = Math.max(this.time, Math.min(limit, next + correction));
    }
  }
}
