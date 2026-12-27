import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { openings } from '@/engine/stations/destination';
import type { Assembly } from '@/engine/stations/structureKit';
import { canvasMap, type Shop } from './fabrication';

export function wayfinding(assembly: Assembly, shop: Shop) {
  const boards = assembly.sections.map(({ plan }) => [...plan.signs]);
  if (assembly.graph) {
    for (const [i, s] of assembly.sections.entries()) {
      if (s.plan.id !== 'cross') continue;
      for (const o of openings(s.plan)) {
        const link = assembly.graph.links.find(
          (l) =>
            (l.from === s.key && l.fromSocket === o.id) || (l.to === s.key && l.toSocket === o.id),
        );
        const next =
          link &&
          assembly.sections.find((k) => k.key === (link.from === s.key ? link.to : link.from));
        const [x, y, z] = o.at;
        boards[i]?.push({
          text: next ? `${next.plan.id} / ${next.plan.name}` : s.plan.name,
          at: [x - 0.14 * Math.sin(o.turn), y + 3.68, z - 0.14 * Math.cos(o.turn)],
          turn: o.turn + Math.PI,
          width: 4.7,
        });
      }
    }
  }
  if (assembly.districts) {
    for (const [i, s] of assembly.sections.entries()) {
      if (s.plan.id === 'hub') continue;
      const exit = s.z + 2 - s.plan.length;
      const next = assembly.sections.find((k) => k.x === s.x && Math.abs(k.z + 2 - exit) < 0.01);
      if (next)
        boards[i]?.push({
          at: [0, s.plan.rise + 3.46, 2 - s.plan.length + 0.17],
          width: 3.3,
          text: next.plan.name,
        });
      const prior = assembly.sections.find(
        (k) => (s.x === k.x || k.plan.id === 'hub') && Math.abs(k.z - k.plan.length - s.z) < 0.01,
      );
      if (prior)
        boards[i]?.push({
          at: [0, 3.46, 1.83],
          width: 3.3,
          text: prior.plan.id === 'hub' ? 'Grand interchange' : prior.plan.name,
          turn: Math.PI,
        });
    }
  }
  const count = boards.flat().length;
  if (!count) return;
  const rows = Math.ceil(count / 4);
  const accent =
    shop.style === 'Port Helios'
      ? '#ff9b49'
      : shop.style === 'Pelagos Haven'
        ? '#80ffdc'
        : shop.style === 'Solara Orbital'
          ? '#ffce87'
          : '#64f8ec';
  const map = canvasMap(2048, rows * 96, (c) => {
    for (const [i, s] of boards.flat().entries()) {
      const x = (i % 4) * 512,
        y = Math.floor(i / 4) * 96;
      c.fillStyle = '#061d26';
      c.fillRect(x, y, 512, 96);
      c.fillStyle = accent;
      c.fillRect(x + 5, y + 5, 7, 86);
      c.font = 'bold 17px monospace';
      c.fillText(`${shop.style.toUpperCase()}   /   TRANSIT`, x + 28, y + 28);
      c.fillStyle = shop.light === 'Emergency' ? '#ff8b67' : '#ffebc7';
      c.font = 'bold 38px monospace';
      c.fillText(s.text.toUpperCase(), x + 26, y + 74, 464);
    }
  });
  const material = new MeshBasicMaterial({
    map,
    toneMapped: false,
    color: shop.light === 'Blackout' ? 0x999999 : 0xffffff,
  });
  let index = 0;
  const groups = boards.map((list) => {
    const group = new Group();
    for (const sign of list) {
      const w = sign.width ?? 2.3;
      const geometry = new PlaneGeometry(w, (w * 96) / 512);
      const uv = geometry.getAttribute('uv');
      for (let j = 0; j < uv.count; j++)
        uv.setXY(
          j,
          ((index % 4) + 0.005 + uv.getX(j) * 0.99) / 4,
          1 - (Math.floor(index / 4) + 0.99 - uv.getY(j) * 0.98) / rows,
        );
      const mesh = new Mesh(geometry, material);
      mesh.position.set(...sign.at);
      mesh.rotation.y = sign.turn ?? 0;
      group.add(mesh);
      index++;
    }
    return group;
  });
  return {
    groups,
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
