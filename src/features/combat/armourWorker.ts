import { type ArmourJob, refineArmour } from './armourGeometry';

self.onmessage = ({ data }: MessageEvent<ArmourJob>) => {
  const parts = refineArmour(data);
  const transfers: Transferable[] = [];
  for (const part of parts) {
    if (!part) continue;
    transfers.push(part.index.buffer);
    for (const field of Object.values(part.attributes)) transfers.push(field.buffer);
  }
  self.postMessage(parts, { transfer: transfers });
};
