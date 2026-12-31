import type { CaptionOutput } from '@/features/characters/SpokenCaption';
import type { ContextAction } from '../contextAction';

// Only move the station command to the gear panel. Jump, combat and other routes
// retain their normal prompts even when there is a station in range.
export function dockingSwitch(
  action: ContextAction | null,
  stationId: string | null,
  followingStation: boolean,
) {
  if (action?.kind === 'ship' && action.action.kind === 'cancel-landing') return 'Cancel landing';
  if (
    action?.kind === 'engage-autopilot' &&
    action.target.kind === 'contact' &&
    action.target.id === stationId
  )
    return 'Auto land';
  if (
    followingStation &&
    (action?.kind === 'release-autopilot' || action?.kind === 'resume-autopilot')
  )
    return action.label;
  return null;
}

export interface TerminalKey {
  box: readonly [x: number, y: number, width: number, height: number];
  label: string;
  shortcut?: string;
  disabled?: boolean;
  selected?: boolean;
  detail?: string;
  portrait?: HTMLImageElement | null;
  run: () => void;
}

export interface TerminalPage {
  id: string;
  title: string;
  status: string;
  lines: string[];
  keys: TerminalKey[];
  caption?: CaptionOutput;
  focus?: string;
}

export function terminalKey(page: TerminalPage, x: number, y: number) {
  return page.keys.find(
    ({ box: [left, top, w, h], disabled }) =>
      !disabled && x >= left && x < left + w && y >= top && y < top + h,
  );
}

// Keep the entire transmission readable, including the end of long mission lines.
export function wrapCaption(text: string, columns = 32) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const row = lines.at(-1);
    if (!row || row.length + word.length >= columns) lines.push(word);
    else lines[lines.length - 1] = `${row} ${word}`;
  }
  return lines;
}

export function drawTerminal(
  c: CanvasRenderingContext2D,
  ink: string,
  page: TerminalPage,
  hover: string | null,
) {
  const dark = '#04100f',
    white = '#edfff4',
    amber = '#ffcb75';
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function print(value: string, x: number, y: number, size: number, width: number, color = white) {
    c.fillStyle = color;
    c.font = `bold ${size}px "Share Tech Mono", monospace`;
    c.textAlign = 'left';
    c.fillText(value, x, y, width);
  }
  function portrait(image: HTMLImageElement | null, x: number, y: number, size: number) {
    rect(x, y, size, size, `${ink}23`);
    if (image?.naturalWidth) c.drawImage(image, x, y, size, size);
    for (let i = 0; i < size; i += 4) rect(x, y + i, size, 1, '#0003');
  }
  rect(4, 4, 352, 196, dark);
  rect(9, 8, 4, 22, ink);
  rect(9, 33, 342, 1, `${ink}88`);
  const header = page.keys.find((k) => k.box[1] < 32);
  const end = header?.box[0] ?? 353;
  const split = page.status ? end - 132 : end;
  print(page.title.toUpperCase(), 19, 20, 20, split - 24, ink);
  if (page.status) print(page.status.toUpperCase(), split, 20, 18, 125, amber);
  if (page.caption) {
    const replies = page.keys.length > 0;
    const space = replies ? 77 : 151;
    const lines = wrapCaption(page.caption.text);
    const step = Math.min(21, space / lines.length);
    portrait(page.caption.portrait, 10, 39, 73);
    for (const [i, line] of lines.entries())
      print(line, 90, 40 + step * (i + 0.5), Math.min(18, step + 1), 259);
  } else {
    for (const [i, line] of page.lines.entries())
      print(line.toUpperCase(), 13, 50 + i * 24, 19, 335, i ? amber : white);
  }
  for (const key of page.keys) {
    const [x, y, w, h] = key.box;
    const hot = !key.disabled && (hover === key.label || page.focus === key.label || key.selected);
    const color = key.disabled ? '#758582' : hot ? dark : white;
    rect(x, y, w, h, hot ? ink : `${ink}32`);
    if (!hot) rect(x, y + h - 2, w, 2, `${ink}70`);
    let left = x + 6;
    if (key.portrait !== undefined) {
      portrait(key.portrait, left, y + 5, h - 10);
      left += h - 4;
    }
    const mid = y + h / 2;
    const details = key.detail ? wrapCaption(key.detail, 11) : [];
    const baseline = mid - details.length * 8;
    if (key.shortcut) {
      const size = key.shortcut.length * 10 + 5;
      print(key.shortcut.toUpperCase(), left, baseline, 18, size, hot ? dark : amber);
      left += size;
    }
    print(key.label.toUpperCase(), left, baseline, key.detail ? 20 : 18, x + w - left - 5, color);
    for (const [i, line] of details.entries())
      print(
        line.toUpperCase(),
        left - 12,
        baseline + 18 + i * 15,
        15,
        x + w - left + 7,
        hot ? dark : ink,
      );
  }
}
