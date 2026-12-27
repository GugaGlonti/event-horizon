import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import type { OrbitalBoardRow } from '@/engine/stations/orbitalTraffic';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

export function boardStatus(row: OrbitalBoardRow) {
  if (row.held) return 'HOLD';
  if (row.phase === 'turnaround')
    return row.eta > -6 ? 'DOCKED' : row.departure < 7 ? 'CLOSING' : 'AT GATE';
  return {
    scheduled: 'EXPECTED',
    inbound: 'INBOUND',
    alignment: 'APPROACH',
    docking: 'DOCKING',
    undock: 'RELEASE',
    reverse: 'PUSHBACK',
    pivot: 'TAXI',
    outbound: 'DEPARTED',
  }[row.phase];
}
export function departureDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 560;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const ctx = canvas.getContext('2d');
  function draw(rows: OrbitalBoardRow[]) {
    if (!ctx) return;
    ctx.fillStyle = '#140f0b';
    ctx.fillRect(0, 0, 1024, 560);
    const text = (
      s: string,
      x: number,
      y: number,
      size: number,
      width: number,
      fill = '#ffb044',
    ) => {
      ctx.fillStyle = fill;
      ctx.font = `bold ${size}px monospace`;
      ctx.fillText(s, x, y, width);
    };
    text('✦  SOLARA    /    FLIGHT INFORMATION', 36, 72, 48, 945, '#ffcb71');
    text('FLIGHT', 38, 143, 32, 144);
    text('ROUTE', 208, 143, 32, 260);
    text('GATE', 534, 143, 32, 105);
    text('STATUS', 665, 143, 32, 180);
    text('T−', 904, 143, 32, 100);
    for (const [i, row] of rows.entries()) {
      const top = 167 + 84 * i,
        y = top + 54;
      ctx.fillStyle = '#352216';
      ctx.fillRect(20, top, 984, 75);
      for (let x = 28; x < 997; x += 23) {
        ctx.fillStyle = '#201811';
        ctx.fillRect(x, top + 2, 21, 71);
      }
      const arriving = row.eta > 0,
        left = Math.ceil(arriving ? row.eta : row.departure);
      text(row.flight, 38, y, 39, 144);
      text((arriving ? `← ${row.origin}` : `→ ${row.destination}`).toUpperCase(), 208, y, 36, 305);
      text(row.gate, 547, y, 39, 94);
      text(boardStatus(row), 665, y, 37, 190, row.held ? '#ff643a' : '#ffe19b');
      text(
        left <= 0 ? '—' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`,
        894,
        y,
        37,
        97,
      );
    }
    for (let j = 0; j < 560; j += 5) {
      ctx.fillStyle = 'rgba(12,4,0,.27)';
      ctx.fillRect(0, j, 1024, 1);
    }
    texture.needsUpdate = true;
  }
  return { texture, draw };
}

// Inside the pressure boundary only. The session owns unlock, ducking and gain.
// Stop the whole short envelope immediately on menu, focus loss or room change.
export class TerminalSound {
  private voices = new Set<OscillatorNode>();
  private last = -Infinity;
  private tone(
    session: FlightSession,
    hz: number,
    delay: number,
    duration: number,
    level: number,
    metal = false,
  ) {
    const { context, traffic } = session.audioMix;
    if (!traffic || context?.state !== 'running' || this.voices.size >= 6) return;
    const source = context.createOscillator(),
      gain = context.createGain(),
      start = context.currentTime + delay;
    source.type = metal ? 'triangle' : 'sine';
    source.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.00001, start + duration);
    source.connect(gain).connect(traffic);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.voices.delete(source);
    };
    source.start(start);
    source.stop(start + duration);
    this.voices.add(source);
  }
  update(
    session: FlightSession,
    id: string,
    time: number,
    distance: number,
    docked: number,
    working: boolean,
  ) {
    const { comms } = session;
    if (!comms.enabled || comms.busy || distance > 42 || comms.chime || comms.danger) {
      this.stop();
      return;
    }
    const chime = docked >= 0 && comms.gateArrival(docked);
    if (!useFlightStore.getState().engineSound) {
      this.stop();
      return;
    }
    const level = Math.min(1, (42 - distance) / 24);
    if (chime) {
      this.tone(session, 659.26, 0, 0.64, 0.058 * level);
      this.tone(session, 987.77, 0.16, 0.74, 0.042 * level);
    }
    if (comms.activity || time - this.last < 3) return;
    if (id === 'kharon-orbital' && working) {
      this.tone(session, 78, 0, 2.4, 0.046 * level, true);
      this.tone(session, 151, 0.14, 0.8, 0.024 * level, true);
      this.tone(session, 284, 0.29, 0.45, 0.008 * level);
      this.last = time;
    } else if (id === 'nivalis-orbital' && time - this.last > 14) {
      this.tone(session, 1070, 0, 0.34, 0.014 * level);
      this.tone(session, 784, 0.25, 0.3, 0.008 * level);
      this.last = time;
    }
  }
  stop() {
    for (const node of this.voices) {
      node.disconnect();
      node.stop();
    }
    this.voices.clear();
  }
}
