import { FpsReadout } from '@/components/ui/FpsReadout';
import { useRenderStatsStore } from '@/stores/renderStatsStore';

export function FpsCounter() {
  const fps = useRenderStatsStore((state) => state.fps);

  return <FpsReadout fps={fps || undefined} />;
}
