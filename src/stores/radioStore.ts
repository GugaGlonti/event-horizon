import { create } from 'zustand';
import type { Directory, Radio } from '@/engine/network/social';

export const useRadio = create<{
  directory: Directory | null;
  messages: (Radio & { receivedAt: number })[];
  error?: string | undefined;
}>(() => ({ directory: null, messages: [] }));
export function squadLabel(ship: string, name: string) {
  const directory = useRadio.getState().directory;
  return directory?.squad && directory.pilots.some((p) => p.ship === ship && p.role)
    ? `[${directory.squad.tag}] ${name}`
    : name;
}
