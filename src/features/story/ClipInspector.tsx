import { type Scene, sceneLine } from '@/engine/fleet/story/cinematic';
import { type Clip, clips, type StudioTransport } from './studioTransport';
export const btn =
  'shrink-0 border border-line px-2 py-1 text-[12px] text-phosphor hover:bg-phosphor/15 focus-visible:outline-2 focus-visible:outline-instrument aria-pressed:border-instrument aria-pressed:text-instrument disabled:opacity-40';
export const field =
  'min-w-0 w-full border border-line bg-black/40 px-1.5 py-1 text-white focus:border-instrument';
export function track(c: Clip) {
  if ('lens' in c) return 0;
  if (!('kind' in c)) return 7;
  switch (c.kind) {
    case 'pose':
      return c.role === 'socket' ? 1 : 2;
    case 'attach':
    case 'release':
      return 3;
    case 'line':
      return 4;
    case 'sound':
      return 5;
    case 'light':
      return 6;
    case 'title':
      return 7;
  }
}
export function number(n: number) {
  return Number(n.toFixed(4));
}
function Numeric({
  name,
  value,
  onChange,
  step = 0.01,
}: {
  name: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
}) {
  return (
    <label className="block min-w-0">
      {name}
      <input
        key={value}
        type="number"
        step={step}
        defaultValue={value}
        className={field}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const el = e.currentTarget;
          const n = el.valueAsNumber;
          el.value = String(value);
          if (Number.isFinite(n) && n !== value) onChange(n);
        }}
      />
    </label>
  );
}
type Triple = [number, number, number];
function Vector({
  name,
  value,
  write,
  names = ['X', 'Y', 'Z'],
}: {
  name: string;
  value: Triple;
  write: (p: Triple) => void;
  names?: string[];
}) {
  return (
    <fieldset>
      <legend className="text-phosphor">{name}</legend>
      <div className="grid grid-cols-3 gap-1">
        {value.map((n, i) => (
          <Numeric
            key={names[i]}
            name={names[i] ?? ''}
            value={n}
            onChange={(v) => {
              const copy: Triple = [...value];
              copy[i] = v;
              write(copy);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
export function Inspector({
  clip,
  update,
  studio,
  change,
}: {
  clip: Clip;
  update: (patch: Partial<Clip>) => void;
  studio: StudioTransport;
  change: (fn: (draft: Scene) => void) => void;
}) {
  const { scene, session } = studio;
  const lens = ['FOV', 'Focus m', 'Gain'];
  const following = clips(scene).find((c) => track(c) === track(clip) && c.at > clip.at);
  const extended =
    'lens' in clip ||
    ('kind' in clip && ['pose', 'light', 'attach', 'release'].includes(clip.kind));
  return (
    <div className="space-y-2 pb-4">
      <div className="grid grid-cols-2 gap-2">
        <Numeric name="Start tick" value={clip.at} step={1} onChange={(at) => update({ at })} />
        {'duration' in clip && (
          <Numeric
            name="Length"
            value={clip.duration}
            step={1}
            onChange={(duration) => update({ duration })}
          />
        )}
        {'window' in clip && (
          <Numeric
            name="Input window"
            value={clip.window}
            step={1}
            onChange={(window) => update({ window })}
          />
        )}
        {'lens' in clip && (
          <Numeric
            name="Blend ticks"
            value={clip.blend}
            step={1}
            onChange={(blend) => update({ blend })}
          />
        )}
        {extended && following && (
          <Numeric
            name="End tick"
            value={following.at}
            step={1}
            onChange={(at) =>
              change((d) => {
                if (at <= clip.at) throw Error('End must follow start');
                const next = clips(d).find((c) => c.id === following.id);
                if (next) next.at = at;
              })
            }
          />
        )}
      </div>
      {'lens' in clip && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label>
              Anchor
              <select
                className={field}
                value={clip.anchor}
                onChange={(e) => update({ anchor: e.target.value as typeof clip.anchor })}
              >
                {['mark', 'Head', 'ForePawL'].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <Numeric
              name="Shake m"
              value={clip.shake}
              step={0.001}
              onChange={(shake) => update({ shake })}
            />
          </div>
          <Vector name="Camera in" value={clip.eye} write={(eye) => update({ eye })} />
          <Vector name="Camera out" value={clip.end} write={(end) => update({ end })} />
          <Vector name="Target" value={clip.target} write={(target) => update({ target })} />
          <Vector
            name="Lens in"
            value={clip.lens}
            names={lens}
            write={(lens) => update({ lens })}
          />
          <Vector
            name="Lens out"
            value={clip.endLens}
            names={lens}
            write={(endLens) => update({ endLens })}
          />
          <button
            className={btn}
            type="button"
            disabled={studio.playing || session.view.shot !== clip.id}
            onClick={() => {
              const v = session.view;
              const eye = v.eye.clone().sub(v.mark).toArray().map(number) as Triple;
              const target = v.target.clone().sub(v.mark).toArray().map(number) as Triple;
              const lens: Triple = [v.fov, v.focus, v.exposure];
              update({
                eye,
                end: eye,
                target,
                lens,
                endLens: lens,
                anchor: 'mark',
                blend: 0,
                shake: 0,
              });
            }}
          >
            Capture current view as static
          </button>
        </>
      )}
      {'kind' in clip && clip.kind === 'pose' && (
        <>
          <label>
            Performance
            <select
              className={field}
              value={clip.clip}
              onChange={(e) => update({ clip: e.target.value as typeof clip.clip })}
            >
              {(clip.role === 'socket' ? ['Listen', 'Talk', 'Happy', 'Stressed'] : ['Idle']).map(
                (n) => (
                  <option key={n}>{n}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Gaze
            <select
              className={field}
              value={clip.look}
              onChange={(e) => update({ look: e.target.value as typeof clip.look })}
            >
              <option>partner</option>
              <option>relay</option>
            </select>
          </label>
          <Numeric name="Pitch rad" value={clip.pitch} onChange={(pitch) => update({ pitch })} />
        </>
      )}
      {'bone' in clip && (
        <>
          <label>
            Grip
            <select
              className={field}
              value={clip.bone}
              onChange={(e) => update({ bone: e.target.value as typeof clip.bone })}
            >
              {['Jaw', 'Head', 'ForePawL'].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Vector name="Offset" value={clip.offset} write={(offset) => update({ offset })} />
        </>
      )}
      {'velocity' in clip && (
        <>
          <Vector name="Release" value={clip.position} write={(position) => update({ position })} />
          <Vector
            name="Velocity m/s"
            value={clip.velocity}
            write={(velocity) => update({ velocity })}
          />
          <button
            type="button"
            className={btn}
            aria-pressed={clip.damaged}
            onClick={() => update({ damaged: !clip.damaged })}
          >
            Damaged
          </button>
        </>
      )}
      {'power' in clip && (
        <>
          <Numeric name="Lamp" value={clip.power} onChange={(power) => update({ power })} />
          <button
            type="button"
            className={btn}
            aria-pressed={clip.dust}
            onClick={() => update({ dust: !clip.dust })}
          >
            Dust
          </button>
        </>
      )}
      {'text' in clip && (
        <label>
          Text
          <input
            key={clip.text}
            className={field}
            defaultValue={clip.text}
            onBlur={(e) => {
              const text = e.target.value;
              e.target.value = clip.text;
              if (text !== clip.text) update({ text });
            }}
          />
        </label>
      )}
      {'line' in clip && (
        <p className="border-l border-line pl-2 text-white">
          {sceneLine(clip).text}
          <br />
          <span className="text-phosphor">
            {clip.line} · {studio.peaks.get(clip.line)?.length === 0 ? 'Captions only' : clip.space}
          </span>
        </p>
      )}
      {'sound' in clip && (
        <Numeric
          name={`${clip.sound} gain`}
          value={clip.gain}
          onChange={(gain) => update({ gain })}
        />
      )}
      {('sound' in clip || 'line' in clip) && (
        <button
          type="button"
          className={btn}
          disabled={studio.muted}
          onClick={() => {
            studio.stop();
            studio.audition(clip);
            void studio.waveforms();
          }}
        >
          Audition
        </button>
      )}
      <Numeric
        name="Revision"
        value={scene.revision}
        step={1}
        onChange={(revision) =>
          change((d) => {
            d.revision = revision;
          })
        }
      />
      <h3 className="mt-4 border-t border-line pt-3 tracking-wider text-instrument">
        CAST MARKS · METRES
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {(['socket', 'pilot'] as const).map((role) => (
          <Numeric
            key={role}
            name={`${role} X`}
            value={scene.blocking?.[role] ?? 0}
            onChange={(n) =>
              change((d) => {
                d.blocking = { pilot: 0, socket: 0, ...d.blocking, [role]: n };
              })
            }
          />
        ))}
      </div>
    </div>
  );
}
