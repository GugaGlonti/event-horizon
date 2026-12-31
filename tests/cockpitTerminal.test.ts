import { describe, expect, it } from 'vitest';
import { radioContacts } from '@/engine/characters/crewDialogue';
import {
  dockingSwitch,
  type TerminalPage,
  terminalKey,
  wrapCaption,
} from '@/features/flight/cockpit/terminal';

describe('Physical cockpit terminals', () => {
  it('only assigns the gear switch to the displayed station action', () => {
    const engage = {
      kind: 'engage-autopilot',
      label: 'Engage autopilot',
      detail: 'Solara Orbital',
      target: { kind: 'contact', id: 'solara-orbital' },
    } as const;
    expect(dockingSwitch(engage, 'solara-orbital', false)).toBe('Auto land');
    expect(dockingSwitch(engage, 'other', false)).toBeNull();
    expect(
      dockingSwitch(
        { ...engage, target: { kind: 'departure', id: 'solara-orbital' } },
        'solara-orbital',
        false,
      ),
    ).toBeNull();
    const abort = { kind: 'release-autopilot', label: 'Abort landing' } as const;
    expect(dockingSwitch(abort, null, true)).toBe('Abort landing');
    expect(dockingSwitch(abort, null, false)).toBeNull();
    expect(
      dockingSwitch(
        { kind: 'ship', action: { kind: 'takeoff' }, label: 'Take off' },
        'dock',
        false,
      ),
    ).toBeNull();
  });
  it('keeps disabled controls and the gap between adjacent commands inert', () => {
    const page: TerminalPage = {
      id: 'berth',
      title: 'Port',
      status: '',
      lines: [],
      keys: [
        { label: 'Exit', box: [9, 154, 168, 41], run: () => {} },
        { label: 'Take off', box: [183, 154, 168, 41], disabled: true, run: () => {} },
      ],
    };
    expect(terminalKey(page, 9, 154)?.label).toBe('Exit');
    expect(terminalKey(page, 177, 170)).toBeUndefined();
    expect(terminalKey(page, 200, 170)).toBeUndefined();
    expect(terminalKey(page, 11, 195)).toBeUndefined();
  });
  it('fits each complete crew transmission without truncating the transcript', () => {
    for (const { greeting, replies } of radioContacts) {
      for (const line of [greeting, ...replies]) {
        const rows = wrapCaption(line.text);
        expect(rows.join(' ')).toBe(line.text);
        expect(rows.length).toBeLessThanOrEqual(5);
        for (const row of rows) expect(row.length).toBeLessThanOrEqual(32);
      }
    }
  });
});
