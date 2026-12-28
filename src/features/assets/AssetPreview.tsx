import roster from '@/engine/fleet/roster.json';
import type { Usage } from './usage';

const previews = import.meta.glob<string>('../structures/previews/*.webp', {
  eager: true,
  import: 'default',
});
const productionPreviews = import.meta.glob<string>('./previews/*.webp', {
  eager: true,
  import: 'default',
});
export function ProductionPreview({ id }: { id: string }) {
  const key = id.replace(/^crew-/, '');
  const folder = Object.hasOwn(roster, key) ? roster[key as keyof typeof roster].folder : undefined;
  const src = folder
    ? `${import.meta.env.BASE_URL}assets/characters/${folder}/portrait.webp`
    : productionPreviews[`./previews/${id}.webp`];
  return src ? (
    <img
      alt=""
      loading="lazy"
      src={src}
      className={`h-10 shrink-0 border border-[#396264] bg-[#06141c] object-cover ${folder ? 'w-10' : 'w-14'}`}
    />
  ) : null;
}
export function AssetPreview({ row }: { row: Usage }) {
  if (row.production) return <ProductionPreview id={row.production.id} />;
  const stage = row.stage;
  const id = row.kit?.id ?? row.assembly ?? row.placements[0]?.site;
  const src = stage
    ? stage.actor === 'crew-pilot'
      ? '/assets/realms/character-lab.webp'
      : import.meta.env.BASE_URL +
        'assets/characters/' +
        stage.family +
        '/' +
        stage.actor.replace(/^crew-/, '') +
        '/portrait.webp'
    : previews[`../structures/previews/${id}.webp`];
  return src ? (
    <img
      alt=""
      loading="lazy"
      src={src}
      className="h-10 w-14 shrink-0 border border-[#396264] bg-[#06141c] object-cover"
    />
  ) : null;
}
