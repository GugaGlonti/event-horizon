import { z } from 'zod';
import { DEFAULT_SNAPSHOT_RATE, NETWORK_TICK_RATE } from '@/engine/network/config';

const integer = (fallback: number, min: number, max: number) =>
  z.coerce.number().int().min(min).max(max).default(fallback);
const schema = z.object({
  SERVER_FLEET_DB: z.string().min(1).optional(),
  SERVER_HOST: z.string().min(1).default('127.0.0.1'),
  SERVER_DEBUG: z.enum(['true', 'false']).default('false'),
  SERVER_TEST_REALMS: z.enum(['true', 'false']).default('false'),
  SERVER_PORT: integer(43172, 1, 65535),
  SERVER_TICK_RATE: integer(
    NETWORK_TICK_RATE.default,
    NETWORK_TICK_RATE.min,
    NETWORK_TICK_RATE.max,
  ),
  SERVER_SNAPSHOT_RATE: integer(DEFAULT_SNAPSHOT_RATE, 1, NETWORK_TICK_RATE.max),
  SERVER_CAPACITY: integer(16, 2, 32),
  SERVER_RECONNECT_SECONDS: integer(15, 1, 60),
  SERVER_RELEVANCE_METRES: integer(6000, 4000, 100000),
});
export function serverConfig(env: Record<string, string | undefined> = process.env) {
  const value = schema.parse(env);
  const testRealms = value.SERVER_TEST_REALMS === 'true';
  if (testRealms && !['127.0.0.1', '::1'].includes(value.SERVER_HOST))
    throw new Error('Test realm multiplayer requires a loopback listener.');
  return {
    testRealms,
    fleetDatabase: value.SERVER_FLEET_DB,
    host: value.SERVER_HOST,
    debug: value.SERVER_DEBUG === 'true',
    port: value.SERVER_PORT,
    tickRate: value.SERVER_TICK_RATE,
    snapshotRate: Math.min(value.SERVER_TICK_RATE, value.SERVER_SNAPSHOT_RATE),
    capacity: value.SERVER_CAPACITY,
    grace: value.SERVER_RECONNECT_SECONDS,
    relevance: value.SERVER_RELEVANCE_METRES,
  };
}
export type ServerConfig = ReturnType<typeof serverConfig>;

/** Shift each guest's send schedule without changing the authoritative tick or snapshot time. */
export function snapshotScope(
  tick: number,
  offset: number,
  { tickRate, snapshotRate }: ServerConfig,
) {
  const phase = (tick + offset) % tickRate;
  if (phase === 0) return 'all';
  // The fractional accumulator wraps exactly snapshotRate times per second.
  return (phase * snapshotRate) % tickRate < snapshotRate ? 'nearby' : null;
}
