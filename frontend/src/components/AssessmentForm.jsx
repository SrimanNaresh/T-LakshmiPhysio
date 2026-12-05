import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Eye, Hand, Stethoscope, FlaskConical } from 'lucide-react';
import api, { errMsg } from '../lib/api';
import CreatableSelect from './CreatableSelect';
import { Input, Textarea, useToast } from './ui';

// The structured Assessment Notes of one visit, saved as Visit.AssessmentData (a flat object of these keys).
// Field types: text = text area, list = the clinic's own drop-down (add / rename / delete entries),
// choice = radio buttons, power = Muscle Power per limb.
const NORMAL = ['Normal', 'Abnormal'];
const PRESENT = ['Present', 'Absent'];
const POSITIVE = ['Positive', 'Negative'];
export const LIMBS = [['mpRtUpper', '(Rt) Upper limb'], ['mpLtUpper', '(Lt) Upper limb'], ['mpRtLower', '(Rt) Lower limb'], ['mpLtLower', '(Lt) Lower limb']];

export const ASSESSMENT_SECTIONS = [
  { id: 'history', title: 'History & Complaints', icon: ClipboardList, cols: 'md:grid-cols-3', fields: [
    { key: 'presentHistory', label: 'Present Medical History', type: 'text' },
    { key: 'pastHistory', label: 'Past Medical History', type: 'text' },
    { key: 'chiefComplaints', label: 'Chief Complaints', type: 'text' },
  ] },
  { id: 'observation', title: 'Observation', icon: Eye, cols: 'sm:grid-cols-2 lg:grid-cols-5', fields: [
    { key: 'build', label: 'Build', type: 'list' },
    { key: 'posture', label: 'Posture', type: 'choice', options: NORMAL },
    { key: 'gait', label: 'Gait', type: 'choice', options: NORMAL },
    { key: 'deformity', label: 'Deformity', type: 'list' },
    { key: 'swelling', label: 'Swelling', type: 'choice', options: PRESENT },
  ] },
  { id: 'palpation', title: 'Palpation', icon: Hand, cols: 'sm:grid-cols-2 lg:grid-cols-5', fields: [
    { key: 'muscleTone', label: 'Muscle Tone', type: 'list' },
    { key: 'palpationSwelling', label: 'Swelling', type: 'list' },
    { key: 'tenderness', label: 'Tenderness', type: 'list' },
    { key: 'crepitus', label: 'Crepitus', type: 'list' },
    { key: 'endFeel', label: 'End Feel', type: 'list' },
  ] },
  { id: 'examination', title: 'Examination', icon: Stethoscope, cols: 'md:grid-cols-[200px_minmax(0,1fr)]', fields: [
    { key: 'spasm', label: 'Spasm', type: 'choice', options: NORMAL },
    { key: 'rom', label: 'ROM (Range of Motion)', type: 'text' },
    { key: 'musclePower', label: 'Muscle Power', type: 'power', wide: true },
  ] },
  { id: 'special', title: 'Special Tests', icon: FlaskConical, cols: 'sm:grid-cols-2 lg:grid-cols-5', fields: [
    { key: 'slr', label: 'SLR', type: 'choice', options: POSITIVE },
    { key: 'faber', label: "FABER's Test", type: 'choice', options: PRESENT },
    { key: 'speed', label: 'Speed Test', type: 'choice', options: PRESENT },
    { key: 'apprehension', label: 'Apprehension', type: 'choice', options: PRESENT },
    { key: 'emptyCan', label: 'Empty Can Test', type: 'choice', options: PRESENT },
  ] },
];

const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '';
const fieldFilled = (f, d) => (f.type === 'power' ? LIMBS.some(([k]) => filled(d[k])) : filled(d[f.key]));
export const assessmentCount = (d) => (d ? ASSESSMENT_SECTIONS.reduce((n, s) => n + s.fields.filter((f) => fieldFilled(f, d)).length, 0) : 0);
// Drop empty values so an untouched form saves nothing.
export const cleanAssessment = (d) => Object.fromEntries(Object.entries(d || {}).filter(([, v]) => filled(v)).map(([k, v]) => [k, String(v).trim()]));

// Radio buttons drawn as a small segmented control. Clicking the chosen one again clears it.
function Choice({ label, value, options, onChange }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div role="radiogroup" aria-label={label} className="input flex items-stretch gap-0.5 !p-0.5">
        {options.map((o) => {
          const on = value === o;
          return (
            <button key={o} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? '' : o)}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0 font-medium transition-colors ${on ? 'bg-brand-600 text-white' : 'text-ink-600 hover:bg-ink-50'}`}>
              <span className={`grid h-3.5 w-3.5 place-items-center rounded-full border ${on ? 'border-white' : 'border-ink-300'}`}>
                {on && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// The clinic's drop-down lists, shared by everyone: { field: [{ OptionId, Label }] }.
function useAssessmentOptions() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get('/assessment-options').then((r) => setRows(r.data)).catch((e) => toast(errMsg(e), 'error')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const byField = useMemo(() => rows.reduce((m, o) => { (m[o.Field] ||= []).push(o); return m; }, {}), [rows]);
  const add = async (field, label) => {
    try {
      const { data } = await api.post('/assessment-options', { Field: field, Label: label });
      setRows((cur) => (cur.some((o) => o.OptionId === data.OptionId) ? cur : [...cur, data]));
      return data;
    } catch (e) { throw new Error(errMsg(e)); }
  };
  const rename = async (id, label) => {
    try {
      const { data } = await api.put(`/assessment-options/${id}`, { Label: label });
      setRows((cur) => cur.map((o) => (o.OptionId === id ? data : o)));
      return data;
    } catch (e) { throw new Error(errMsg(e)); }
  };
  const remove = async (id) => {
    await api.delete(`/assessment-options/${id}`);
    setRows((cur) => cur.filter((o) => o.OptionId !== id));
  };
  return { byField, add, rename, remove };
}

export default function AssessmentForm({ data, setData }) {
  const toast = useToast();
  const opts = useAssessmentOptions();
  const set = (k, v) => setData((cur) => ({ ...cur, [k]: v }));

  const renderField = (f) => {
    if (f.type === 'text') {
      return (
        <label key={f.key} className="block">
          <span className="label">{f.label}</span>
          <Textarea rows={3} value={data[f.key] || ''} onChange={(e) => set(f.key, e.target.value)} />
        </label>
      );
    }
    if (f.type === 'choice') return <Choice key={f.key} label={f.label} value={data[f.key] || ''} options={f.options} onChange={(v) => set(f.key, v)} />;
    if (f.type === 'power') {
      return (
        <div key={f.key} className={f.wide ? 'md:col-span-2' : ''}>
          <span className="label">{f.label}</span>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {LIMBS.map(([k, l]) => (
              <label key={k} className="block">
                <span className="mb-0.5 block text-11 text-ink-500">{l}</span>
                <Input value={data[k] || ''} onChange={(e) => set(k, e.target.value)} placeholder="e.g. 4/5" />
              </label>
            ))}
          </div>
        </div>
      );
    }
    // list: the stored value is the chosen text, so a later rename / delete leaves saved visits as they were.
    const list = opts.byField[f.key] || [];
    const cur = data[f.key] || '';
    const options = list.map((o) => ({ value: o.Label, label: o.Label, custom: true, id: o.OptionId }));
    if (cur && !options.some((o) => o.value === cur)) options.unshift({ value: cur, label: cur });
    return (
      <div key={f.key}>
        <span className="label">{f.label}</span>
        <CreatableSelect aria-label={f.label} value={cur} options={options} placeholder="Type or pick…" allowClear
          onChange={(v) => set(f.key, v)}
          onAdd={async (t) => { const o = await opts.add(f.key, t); set(f.key, o.Label); toast(`Added "${o.Label}" to ${f.label}`); }}
          onEdit={async (o, t) => { const n = await opts.rename(o.id, t); if (cur === o.label) set(f.key, n.Label); }}
          onDelete={async (o) => {
            if (!window.confirm(`Remove "${o.label}" from the ${f.label} list?`)) return;
            try { await opts.remove(o.id); if (cur === o.label) set(f.key, ''); } catch (e) { toast(errMsg(e), 'error'); }
          }} />
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {ASSESSMENT_SECTIONS.map((s) => {
        const n = s.fields.filter((f) => fieldFilled(f, data)).length;
        return (
          <section key={s.id} className="rounded-lg border border-ink-200">
            <h4 className="flex items-center gap-1.5 rounded-t-lg border-b border-ink-200 bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-800">
              <s.icon size={15} /> {s.title}
              {n > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] leading-4 text-white">{n}</span>}
            </h4>
            <div className={`grid items-start gap-x-4 gap-y-3 p-3 ${s.cols}`}>{s.fields.map(renderField)}</div>
          </section>
        );
      })}
    </div>
  );
}

// Read-only view for Patient History: only what was filled in, under the same headings.
export function AssessmentSummary({ data }) {
  if (!data || assessmentCount(data) === 0) return null;
  return (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {ASSESSMENT_SECTIONS.map((s) => {
        const rows = s.fields.filter((f) => fieldFilled(f, data));
        if (!rows.length) return null;
        return (
          <div key={s.id} className="min-w-0">
            <div className="mb-0.5 text-11 font-bold uppercase tracking-wide text-brand-700">{s.title}</div>
            <dl className="space-y-0.5 text-13 text-ink-700">
              {rows.map((f) => (
                <div key={f.key} className="flex gap-1.5">
                  <dt className="shrink-0 font-semibold text-ink-800">{f.label}:</dt>
                  <dd className="min-w-0 whitespace-pre-wrap">
                    {f.type === 'power'
                      ? LIMBS.filter(([k]) => filled(data[k])).map(([k, l]) => `${l} ${data[k]}`).join(' · ')
                      : data[f.key]}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}
