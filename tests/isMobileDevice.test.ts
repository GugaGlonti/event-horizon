import { describe, expect, it } from 'vitest';
import { isMobileDevice } from '@/app/isMobileDevice';

const mac = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 0,
};

describe('mobile device detection', () => {
  it.each([
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/141.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 15; Pixel Tablet) Chrome/141.0.0.0 Safari/537.36',
  ])('detects mobile user agent %s', (userAgent) => {
    expect(isMobileDevice({ userAgent, platform: '', maxTouchPoints: 0 })).toBe(true);
  });

  it('detects iPadOS when Safari reports a desktop Mac', () => {
    expect(isMobileDevice({ ...mac, maxTouchPoints: 5 })).toBe(true);
  });

  it('detects mobile client hints with a desktop user agent', () => {
    expect(isMobileDevice({ ...mac, userAgentData: { mobile: true } })).toBe(true);
    expect(isMobileDevice({ ...mac, userAgentData: { mobile: false, platform: 'Android' } })).toBe(
      true,
    );
  });

  it('allows desktop Macs and Windows PCs with touchscreens', () => {
    expect(isMobileDevice(mac)).toBe(false);
    expect(
      isMobileDevice({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 10,
        userAgentData: { mobile: false, platform: 'Windows' },
      }),
    ).toBe(false);
  });
});
