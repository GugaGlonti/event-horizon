import { haven, havenStation } from './haven';
import { helios, heliosStation } from './helios';

export type PelagosTerminal = typeof helios | typeof haven;
export function terminalAt(stationId: string) {
  if (stationId === havenStation) return haven;
  if (stationId === heliosStation) return helios;
  return null;
}
