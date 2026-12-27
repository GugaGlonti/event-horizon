import { useState } from 'react';
import type { formationProfiles } from './formationProfiles';

type Profile = NonNullable<ReturnType<typeof formationProfiles>>;
export function FormationPanel({ profile: p }: { profile: Profile }) {
  const [index, select] = useState(0);
  const section = p.sections[index] ?? p.sections[0];
  if (!section) return null;
  const { min, max, values } = section;
  const colors = { natural: '#9bd8ae', ground: '#ffc367', water: '#65d9ff', deck: '#ff9595' };
  const keys = ['natural', 'ground', 'water', 'deck'] as const;
  const y = (value: number) => 98 - (90 * (value - min)) / (max - min);
  const design = p.design;
  return (
    <details className="border-t border-[#466e71] py-2">
      <summary className="cursor-pointer py-1 text-[#ffc367] focus-visible:outline-2 focus-visible:outline-focus">
        Elevation &amp; profiles · {design.elevation} m
      </summary>
      <div className="space-y-2 py-2">
        <p>
          City datum {design.historic.toFixed(1)} → <strong>{design.elevation} m</strong> above body
          radius. Pad centres {p.pads.map((h) => h.toFixed(2)).join(' / ')} m.
        </p>
        {p.sea !== undefined && (
          <p>
            Ocean {p.sea} m · pad freeboard {(Math.min(...p.pads) - p.sea).toFixed(2)} m
          </p>
        )}
        <p>
          Port centre {p.centre.natural.toFixed(2)} → {p.centre.ground.toFixed(2)} m relative to the
          city plane.
        </p>
        <label className="block">
          Terrain section
          <select
            className="mt-1 block w-full cursor-pointer bg-[#16353a] p-1 text-[#ffe5b4]"
            value={index}
            onChange={(event) => select(Number(event.target.value))}
          >
            {p.sections.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <svg
          viewBox="0 0 300 110"
          className="w-full bg-[#05141c]"
          role="img"
          aria-label={`${section.name} relative to city plane in metres`}
        >
          {[max, 0, min]
            .filter((v, i, a) => v <= max && v >= min && a.indexOf(v) === i)
            .map((v) => (
              <g key={v}>
                <path d={`M36 ${y(v)}H294`} stroke="#37585c" />
                <text x="31" y={y(v) + 4} textAnchor="end" fill="#aac5c5" fontSize="10">
                  {v}
                </text>
              </g>
            ))}
          {keys.map((key) => {
            let path = '',
              move = true;
            for (const [i, v] of values.entries()) {
              const value = v[key];
              if (value === null) {
                move = true;
                continue;
              }
              path += `${(move ? 'M' : 'L') + (36 + (i * 258) / (values.length - 1))} ${y(value)}`;
              move = false;
            }
            return (
              <path
                key={key}
                d={path}
                fill="none"
                stroke={colors[key]}
                strokeWidth="1.65"
                strokeDasharray={key === 'natural' ? '4 2' : undefined}
              />
            );
          })}
        </svg>
        <div className="flex flex-wrap gap-x-3 capitalize">
          {keys.map(
            (k) =>
              values.some((v) => v[k] !== null) && (
                <span key={k} style={{ color: colors[k] }}>
                  {k}
                </span>
              ),
          )}
        </div>
        <p>{Math.round(section.length)} m horizontal · vertical scale varies · 201 samples</p>
        <p>
          Peak grade {(p.grade * 100).toFixed(2)}% · longest shaft {p.shaft.toFixed(1)} m including
          footing
        </p>
        {design.projects.map((work) => (
          <p key={work.name}>
            Phase {work.stage} · {work.name} · {work.width} × {work.depth} m
          </p>
        ))}
        <table className="w-full text-right">
          <caption className="text-left text-[#ffdb94]">Formation alternatives</caption>
          <thead>
            <tr>
              <th>m</th>
              <th>Peak Δ m</th>
              <th>Cost / constraint</th>
            </tr>
          </thead>
          <tbody>
            {design.candidates.map((c) => (
              <tr
                key={c.elevation}
                className={design.elevation === c.elevation ? 'text-[#ffdb94]' : ''}
              >
                <td>{c.elevation.toFixed(1)}</td>
                <td>{c.peak.toFixed(1)}</td>
                <td>{c.rejection ?? c.score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[#96bab6]">
          Relative costs compare port works and access. Lower is better. Project extents can
          overlap. Final volumes below count each sampled point once.
        </p>
      </div>
    </details>
  );
}
