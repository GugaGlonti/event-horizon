import {
  chapterKey,
  checkpoints,
  type Save,
  saveSchema,
  trialKey,
} from '@/engine/fleet/story/chapterOne/mission';

export class ChapterSlot {
  private lab: boolean;
  unavailable = false;
  constructor(lab: boolean) {
    this.lab = lab;
  }
  private get storage() {
    return this.lab ? sessionStorage : localStorage;
  }
  private get key() {
    return this.lab ? trialKey : chapterKey;
  }
  read() {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return;
      return saveSchema.safeParse(JSON.parse(raw)).data;
    } catch {
      this.unavailable = true;
      return;
    }
  }
  write = (save: Save) => {
    const prior = this.read();
    if (prior && checkpoints.indexOf(prior.checkpoint) >= checkpoints.indexOf(save.checkpoint))
      return;
    try {
      this.storage.setItem(this.key, JSON.stringify(save));
    } catch {
      this.unavailable = true;
    }
  };
}
