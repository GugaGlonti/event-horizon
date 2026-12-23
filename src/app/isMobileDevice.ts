interface BrowserDevice extends Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> {
  readonly userAgentData?: {
    readonly mobile?: boolean;
    readonly platform?: string;
  };
}

export function isMobileDevice(device: BrowserDevice): boolean {
  return (
    device.userAgentData?.mobile === true ||
    /^(Android|iOS|iPadOS)$/i.test(device.userAgentData?.platform ?? '') ||
    /Android|iPad|iPhone|iPod|Mobi|Windows Phone|Silk|Kindle/i.test(device.userAgent) ||
    // iPadOS Safari can advertise a desktop Mac user agent.
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1)
  );
}
