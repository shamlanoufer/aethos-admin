// Shipping & Fulfilment Operations screen — one of the Dashboard nav screens.
// Sections: carrier integrations, regional dispatch zones + live rate calculator, routing rules, the dispatch queue and tracking webhooks.
// Pure UI mock: every list seeds from shippingData (CARRIERS/ZONES or the initial* factories) and lives in local component state; there is no backend.
// The five Dialog-based modals (carrier config, rule editor, waybill preview, customs manifest, webhook test/inspect) are declared above the main component.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Boxes,
  Check,
  Download,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Package,
  Pencil,
  Play,
  Plug,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Timer,
  Truck,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import {
  BulkBar,
  BulkButton,
  CancelButton,
  Chip,
  CopyButton,
  DIALOG,
  EmptyRow,
  Modal,
  ModalFoot,
  PageHeader,
  Pager,
  PerPage,
  Select,
  T,
  Toggle,
  fmtInt,
} from './ui';
import {
  API_META,
  CARRIERS,
  CARRIER_COLUMNS,
  DISPATCH_COLUMNS,
  HOOK_META,
  HOOK_PAYLOAD,
  HS_CODES,
  MANIFEST_COLUMNS,
  OPERATOR,
  PRIORITY_META,
  SHIPPING_KPI,
  SHIPPING_NOW,
  SHIP_KEYS,
  SHIP_META,
  SHIP_PILLS,
  VOLUMETRIC_DIVISOR,
  ZONES,
  auditCsv,
  carrierOf,
  chargeableKg,
  fmtLkr,
  initialDispatch,
  initialHooks,
  initialRules,
  manifestLines,
  matchesDispatch,
  pingLabel,
  quote,
  zoneOf,
} from './shippingData';
import type { ApiStatus, Carrier, DispatchRow, DispatchRule, HookResult, ManifestLine, RulePriority, ShipState, WebhookEvent } from './shippingData';

// ------------------------------------------------------------------ local tokens

const plate = 'bg-[#F5F5F4] rounded-xl';
// Near-black brand ink; applied via inline style on toggles/pills where a Tailwind class cannot toggle.
const ink = '#121B2F';
const microLabel = 'text-[9px] font-bold text-slate-400 uppercase tracking-wider';
const rowBtn =
  'px-3 py-2 rounded-lg text-[11px] font-bold text-slate-700 bg-[#F5F5F4] hover:bg-[#E9EDF2] cursor-pointer transition-colors flex items-center gap-1.5';
const darkBtn = 'px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer transition-colors bg-[#121B2F] hover:bg-[#0a1220] flex items-center gap-2';
const fieldCls = 'w-full px-3 py-2.5 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15';

// ------------------------------------------------------------------ primitives

// KPI card: big centred value with an optional unit, two foot notes and a progress bar.
function StatCard({
  label,
  value,
  unit,
  left,
  right,
  bar,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  left: React.ReactNode;
  right: React.ReactNode;
  bar?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4">
      <p className={`${T.label} text-center`}>{label}</p>
      <div className="mt-2.5 flex items-baseline justify-center gap-2 flex-wrap">
        <span className={`text-[30px] font-extrabold leading-none tracking-tight ${tone ?? 'text-[#101828]'}`}>{value}</span>
        {unit && <span className="text-[12px] font-bold text-slate-400">{unit}</span>}
      </div>
      <div className="mt-3.5 flex items-start justify-between gap-3 text-[11px]">
        <span className="text-slate-500">{left}</span>
        <span className="font-semibold text-slate-700 text-right">{right}</span>
      </div>
      {bar && <div className="mt-3">{bar}</div>}
    </div>
  );
}

// Thin progress bar; the percentage is clamped to 0-100 so seeded stats never overflow the track.
function Bar({ pct, tone = 'bg-[#094777]' }: { pct: number; tone?: string }) {
  return (
    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

// Filter pill; "rose" tone is reserved for the Exceptions pill so it reads as a warning when inactive.
function Pill({ label, count, on, onClick, tone }: { label: string; count?: number; on: boolean; onClick: () => void; tone?: 'rose' }) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-2 rounded-lg text-[11.5px] whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 ${
        on
          ? 'font-bold text-white'
          : tone === 'rose'
          ? 'font-bold bg-[#FFF0EF] text-[#BA1A1A] hover:bg-[#FFDAD6]'
          : 'font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
      style={on ? { background: ink } : undefined}
    >
      {tone === 'rose' && !on && <span className="w-1.5 h-1.5 rounded-full bg-[#BA1A1A]" />}
      {label}
      {count !== undefined && <span className={on ? 'text-white/75' : 'text-slate-400'}>&nbsp;({fmtInt(count)})</span>}
    </button>
  );
}

/** Modal shell with the rich header used across the operations screens. */
function Dialog({
  title,
  badge,
  sub,
  onClose,
  children,
  width = 'max-w-4xl',
}: {
  title: React.ReactNode;
  badge?: React.ReactNode;
  sub: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <div className={DIALOG.overlay}>
      <div className={`${DIALOG.panel} ${width}`}>
        <div className={DIALOG.head}>
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#094777] shrink-0" />
                {title}
              </h3>
              {badge}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 max-w-2xl">{sub}</p>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={DIALOG.body}>{children}</div>
      </div>
    </div>
  );
}

function Section({ icon, title, aside, children, className = '' }: { icon: React.ReactNode; title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`${T.card} ${className}`}>
      <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-[13px] font-bold text-slate-900 flex items-center gap-2">
          <span className="text-[#094777]">{icon}</span>
          {title}
        </h3>
        {aside && <div className="flex items-center gap-2 flex-wrap">{aside}</div>}
      </div>
      <div className="px-4 sm:px-5 py-4 sm:py-5">{children}</div>
    </section>
  );
}

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <p className={microLabel}>
        {label} {required && <span className="text-slate-400">*</span>}
      </p>
      <div className="mt-2">{children}</div>
      {hint && <p className="text-[11px] text-slate-500 mt-2 max-w-md">{hint}</p>}
    </div>
  );
}

function Switch({ on, onClick, label, hint }: { on: boolean; onClick: () => void; label: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-3 py-2.5">
      <span className="text-[12px] text-slate-600 flex items-center gap-2 min-w-0">
        {label}
        {hint && <span className="text-[10px] text-slate-400">{hint}</span>}
      </span>
      <button
        onClick={onClick}
        title="Toggle"
        className="relative w-9 h-5 rounded-full transition-colors shrink-0 cursor-pointer"
        style={{ background: on ? ink : '#CBD2DA' }}
      >
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

function MetaChip({ meta }: { meta: { label: string; chip: string; dot: string } }) {
  return (
    <Chip chip={meta.chip} dot={meta.dot}>
      {meta.label}
    </Chip>
  );
}

// Customer initials monogram (first + last word, max 2 letters) for the queue rows.
function Avatar({ name }: { name: string }) {
  const text = name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return <span className="w-8 h-8 shrink-0 rounded-full bg-[#EFF1F4] text-[#465261] grid place-items-center text-[10px] font-extrabold">{text}</span>;
}

/** Striped barcode for the waybill preview — widths come from the order reference so it is stable. */
function Barcode({ value }: { value: string }) {
  const bars = useMemo(() => {
    let h = 7;
    for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) % 9973;
    return Array.from({ length: 46 }, (_, i) => {
      h = (h * 1103515245 + 12345) % 2147483647;
      return 1 + (h % 3);
    });
  }, [value]);
  return (
    <div className="flex items-end gap-[2px] h-10">
      {bars.map((w, i) => (
        <span key={i} className="bg-[#121B2F] h-full rounded-[1px]" style={{ width: `${w}px` }} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ download helper

// Client-side CSV download; the toast fires even when the browser blocks the blob, so the mock always acknowledges the click.
function downloadCsv(body: string, filename: string, showToast: (m: string) => void, note: string) {
  try {
    const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    /* download blocked in this browser context */
  }
  showToast(note);
}

// ------------------------------------------------------------------ carrier configure

function CarrierModal({
  carrier,
  onClose,
  onSave,
  showToast,
}: {
  carrier: Carrier;
  onClose: () => void;
  onSave: (next: Carrier) => void;
  showToast: (m: string) => void;
}) {
  // Working copy of the carrier; services/events arrays are cloned so edits never mutate the seeded CARRIERS module data.
  const [draft, setDraft] = useState<Carrier>({ ...carrier, services: [...carrier.services], events: [...carrier.events] });
  const [newService, setNewService] = useState('');
  const set = <K extends keyof Carrier>(key: K, value: Carrier[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // Save gate: rates and SLA must be positive and the fuel surcharge is capped at 40%.
  const numbersOk = draft.baseRate > 0 && draft.perKg > 0 && draft.slaDays > 0 && draft.fuelPct >= 0 && draft.fuelPct <= 40;

  return (
    <Dialog
      title={`${carrier.name} configuration`}
      badge={<MetaChip meta={API_META[draft.api]} />}
      sub={`Service level agreement, tariff and webhook scope for the ${draft.hub} node. Changes publish to the checkout rate engine on save.`}
      onClose={onClose}
      width="max-w-5xl"
    >
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className={plate}>
            <div className="px-4 py-3.5">
              <div className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-4">
                  <Field label="API status">
                    <select className={fieldCls} value={draft.api} onChange={(e) => set('api', e.target.value as ApiStatus)}>
                      {(Object.keys(API_META) as ApiStatus[]).map((k) => (
                        <option key={k} value={k}>
                          {API_META[k].label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Home hub">
                    <select className={fieldCls} value={draft.hub} onChange={(e) => set('hub', e.target.value)}>
                      {CARRIERS.map((c) => c.hub)
                        .filter((h, i, arr) => arr.indexOf(h) === i)
                        .concat(draft.hub)
                        .filter((h, i, arr) => arr.indexOf(h) === i)
                        .map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Scope">
                    <select className={fieldCls} value={draft.scope} onChange={(e) => set('scope', e.target.value as Carrier['scope'])}>
                      {['Domestic', 'Regional', 'International'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label="Live API credential" hint="Stored read-only — rotate from the carrier portal, then paste the new key here.">
                  <div className="flex items-center gap-2">
                    <input className={`${fieldCls} font-mono`} value={draft.keyMask} onChange={(e) => set('keyMask', e.target.value)} />
                    <CopyButton text={draft.keyMask} showToast={showToast} what="Credential" />
                  </div>
                </Field>

                <div className="grid sm:grid-cols-4 gap-4">
                  <Field label="Base rate (LKR)">
                    <input type="number" className={fieldCls} value={draft.baseRate} onChange={(e) => set('baseRate', Number(e.target.value))} />
                  </Field>
                  <Field label="Per kg (LKR)">
                    <input type="number" step="0.1" className={fieldCls} value={draft.perKg} onChange={(e) => set('perKg', Number(e.target.value))} />
                  </Field>
                  <Field label="Fuel & handling %">
                    <input type="number" className={fieldCls} value={draft.fuelPct} onChange={(e) => set('fuelPct', Number(e.target.value))} />
                  </Field>
                  <Field label="SLA days">
                    <input type="number" className={fieldCls} value={draft.slaDays} onChange={(e) => set('slaDays', Number(e.target.value))} />
                  </Field>
                </div>
                {!numbersOk && (
                  <p className="text-[11px] font-semibold text-[#BA1A1A] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Rates must be positive and the fuel surcharge cannot exceed 40%.
                  </p>
                )}

                <div>
                  <p className={microLabel}>Booked services</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {draft.services.map((s) => (
                      <button
                        key={s}
                        onClick={() => set('services', draft.services.filter((x) => x !== s))}
                        className="px-2.5 py-1 rounded-full bg-[#E1EAF6] text-[#094777] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#d3e0f2]"
                        title="Remove service"
                      >
                        {s}
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      className={`${fieldCls} flex-1`}
                      value={newService}
                      onChange={(e) => setNewService(e.target.value)}
                      placeholder="Same Day Metro"
                    />
                    <button
                      onClick={() => {
                        const name = newService.trim();
                        if (!name || draft.services.includes(name)) return;
                        set('services', [...draft.services, name]);
                        setNewService('');
                      }}
                      className={rowBtn}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add service
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className={plate}>
            <div className="px-4 py-3.5 space-y-3">
              <p className={microLabel}>Webhook events posted by this carrier</p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {ALL_EVENTS.map((e) => (
                  <Toggle
                    key={e}
                    label={e}
                    on={draft.events.includes(e)}
                    onChange={() => set('events', draft.events.includes(e) ? draft.events.filter((x) => x !== e) : [...draft.events, e])}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className={plate}>
            <div className="px-4 py-3.5 space-y-3">
              <p className={microLabel}>Dispatch capability</p>
              <Switch on={draft.cod} onClick={() => set('cod', !draft.cod)} label="Cash on delivery supported" />
              <Switch on={draft.enabled} onClick={() => set('enabled', !draft.enabled)} label="Available at checkout" />
              <div className="pt-1">
                <KV label="On-time last 30d" value={`${draft.onTime}%`} />
                <div className="mt-2">
                  <Bar pct={draft.onTime} tone={draft.onTime >= 96 ? 'bg-emerald-500' : draft.onTime >= 93 ? 'bg-amber-400' : 'bg-[#BA1A1A]'} />
                </div>
              </div>
              <div className="pt-1">
                <KV label="Shipments 30d" value={fmtInt(draft.shipments30)} />
              </div>
              <div className="pt-1">
                <KV label="Last handshake" value={pingLabel(draft.lastPing)} />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 px-1">
            Operator <b className="text-slate-700">{OPERATOR}</b> · effective immediately for new carts. Existing labels are never repriced.
          </p>
        </div>
      </div>

      <div className="pt-4">
        <ModalFoot note={numbersOk ? 'Validated against the checkout rate engine.' : 'Fix the highlighted rates before saving.'}>
          <CancelButton onClick={onClose} />
          <button
            disabled={!numbersOk}
            onClick={() => onSave(draft)}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Check className="w-4 h-4" /> Save configuration
          </button>
        </ModalFoot>
      </div>
    </Dialog>
  );
}

const KV = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between gap-3 text-[11.5px]">
    <span className="text-slate-500">{label}</span>
    <span className="font-bold text-slate-800">{value}</span>
  </div>
);

const ALL_EVENTS = ['label.created', 'in_transit', 'out_for_delivery', 'cod.collected', 'customs.cleared', 'delivered', 'exception', 'dispatch.scheduled'];

// ------------------------------------------------------------------ dispatch rule modal

// Draft template for a brand-new rule; the RULE- id steps by 3 from 12, matching the seeded ids and leaving gaps for duplicates.
function blankRule(existing: number): DispatchRule {
  return {
    id: `RULE-${String(12 + existing * 3).padStart(2, '0')}`,
    name: '',
    zone: 'western',
    carriers: ['aramex'],
    priority: 'standard',
    slaHours: 36,
    codAllowed: true,
    minWeight: 0,
    maxWeight: 20,
    active: true,
    note: '',
    hit30: 0,
  };
}

function RuleModal({ rule, onClose, onSave }: { rule: DispatchRule; onClose: () => void; onSave: (r: DispatchRule) => void }) {
  const [draft, setDraft] = useState<DispatchRule>({ ...rule, carriers: [...rule.carriers] });
  const set = <K extends keyof DispatchRule>(key: K, value: DispatchRule[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const zone = zoneOf(draft.zone);
  // Valid when the name, at least one carrier, a positive SLA and an ascending weight band are all present.
  const valid = draft.name.trim().length > 2 && draft.carriers.length > 0 && draft.slaHours > 0 && draft.maxWeight > draft.minWeight;

  return (
    <Modal
      title={rule.name ? `Edit ${rule.id}` : 'New dispatch rule'}
      sub="Rules are evaluated top-down over the zone tariff. The first active match assigns the carrier, service and SLA clock at checkout."
      onClose={onClose}
      width="max-w-3xl"
    >
      <div className="space-y-4">
        <Field label="Rule name" required hint="Shown in the audit trail and on the dispatch sheet header.">
          <input className={fieldCls} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Kandy stoneware pallet run" />
        </Field>

        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Dispatch zone">
            <select className={fieldCls} value={draft.zone} onChange={(e) => set('zone', e.target.value)}>
              {ZONES.map((z) => (
                <option key={z.key} value={z.key}>
                  {z.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Priority tier">
            <select className={fieldCls} value={draft.priority} onChange={(e) => set('priority', e.target.value as RulePriority)}>
              {(Object.keys(PRIORITY_META) as RulePriority[]).map((k) => (
                <option key={k} value={k}>
                  {PRIORITY_META[k].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="SLA window (hours)">
            <input type="number" className={fieldCls} value={draft.slaHours} onChange={(e) => set('slaHours', Number(e.target.value))} />
          </Field>
        </div>

        <div>
          <p className={microLabel}>Eligible carriers</p>
          <div className="mt-2 grid sm:grid-cols-2 gap-2">
            {CARRIERS.map((c) => (
              <button
                key={c.key}
                onClick={() => set('carriers', draft.carriers.includes(c.key) ? draft.carriers.filter((x) => x !== c.key) : [...draft.carriers, c.key])}
                className={`px-3 py-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                  draft.carriers.includes(c.key) ? 'border-[#094777] bg-[#094777]/[0.05]' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-slate-800">{c.name}</span>
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center ${
                      draft.carriers.includes(c.key) ? 'bg-[#094777] border-[#094777] text-white' : 'border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                </span>
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  {c.scope} · SLA {c.slaDays}d {!c.enabled && '· disabled'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Min weight (kg)">
            <input type="number" step="0.1" className={fieldCls} value={draft.minWeight} onChange={(e) => set('minWeight', Number(e.target.value))} />
          </Field>
          <Field label="Max weight (kg)">
            <input type="number" step="0.1" className={fieldCls} value={draft.maxWeight} onChange={(e) => set('maxWeight', Number(e.target.value))} />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Switch on={draft.codAllowed} onClick={() => set('codAllowed', !draft.codAllowed)} label="Allow cash on delivery" />
          <Switch on={draft.active} onClick={() => set('active', !draft.active)} label="Rule active" />
        </div>

        <Field label="Internal note">
          <textarea className={fieldCls} rows={3} value={draft.note} onChange={(e) => set('note', e.target.value)} placeholder="Handling constraints, cut-offs, packaging spec…" />
        </Field>

        <div className={`${plate} px-4 py-3 text-[11px] text-slate-600 flex items-start gap-2`}>
          <MapPin className="w-3.5 h-3.5 text-[#094777] mt-0.5 shrink-0" />
          <span>
            Resolves to <b className="text-slate-800">{zone.name}</b> — {zone.districts}. Zone tariff {fmtLkr(zone.base)} base + {fmtLkr(zone.perKg)}/kg, target{' '}
            {zone.etaHours}h.
            {!zone.cod && draft.codAllowed && ' Zone contract does not support COD — the toggle will be ignored at dispatch.'}
          </span>
        </div>

        <ModalFoot note={valid ? 'Ready to publish.' : 'Name, at least one carrier, and a valid weight band are required.'}>
          <CancelButton onClick={onClose} />
          <button disabled={!valid} onClick={() => onSave(draft)} className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}>
            <Check className="w-4 h-4" /> {rule.name ? 'Save rule' : 'Create rule'}
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ waybill modal

function WaybillModal({
  row,
  onClose,
  onPrint,
  showToast,
}: {
  row: DispatchRow;
  onClose: () => void;
  onPrint: (waybill: string) => void;
  showToast: (m: string) => void;
}) {
  const z = zoneOf(row.zone);
  const c = carrierOf(row.carrier);
  // The label prints chargeable kg, which can exceed actual kg for bulky parcels.
  const chargeable = chargeableKg(row.kg, row.dims.l, row.dims.w, row.dims.h);
  // Re-run the rate engine; COD is inferred from a non-zero collection amount.
  const q = quote(row.zone, row.carrier, row.kg, row.dims, row.codAmount > 0, row.declared);
  // Unlabelled rows have no waybill, so mint one: carrier's first 3 letters + an orderRef-derived number matching initialDispatch.
  const waybill = row.waybill === '—' ? `${c.key.slice(0, 3).toUpperCase()}-${881000 + (Number(row.orderRef.slice(4)) % 9000)}` : row.waybill;

  return (
    <Dialog
      title={`Waybill preview — ${row.orderRef}`}
      badge={<MetaChip meta={SHIP_META[row.state]} />}
      sub={`4×6 thermal label for ${row.customer}, routed through ${row.hub} on ${c.name}. Print marks the parcel labelled and posts label.created to the webhook.`}
      onClose={onClose}
      width="max-w-4xl"
    >
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4">
        <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 bg-white">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <p className={microLabel}>Ship from</p>
              <p className="text-[12px] font-bold text-slate-900 mt-1">Aethos Living (Pvt) Ltd</p>
              <p className="text-[11px] text-slate-500">{row.hub}</p>
              <p className="text-[11px] text-slate-500">Colombo, Sri Lanka</p>
            </div>
            <div className="text-right">
              <p className="text-[15px] font-extrabold tracking-tight text-[#121B2F]">{c.name}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.services[0]}</p>
              <span className="inline-flex mt-1.5 px-2 py-0.5 rounded bg-[#121B2F] text-white text-[9px] font-extrabold uppercase tracking-wider">
                {z.name}
              </span>
            </div>
          </div>

          <div className="py-3 border-b border-slate-200">
            <p className={microLabel}>Ship to</p>
            <p className="text-[13px] font-extrabold text-slate-900 mt-1">{row.customer}</p>
            <p className="text-[11px] text-slate-600">{row.city}, Sri Lanka</p>
            <p className="text-[11px] text-slate-400">Ref {row.orderRef} · ETA {row.etaHours}h</p>
          </div>

          <div className="py-3 grid grid-cols-3 gap-3 border-b border-slate-200 text-[11px]">
            <div>
              <p className={microLabel}>Weight</p>
              <p className="font-bold text-slate-800 mt-1">{chargeable} kg</p>
              <p className="text-slate-400">{row.kg} kg actual</p>
            </div>
            <div>
              <p className={microLabel}>Dimensions</p>
              <p className="font-bold text-slate-800 mt-1">
                {row.dims.l}×{row.dims.w}×{row.dims.h} cm
              </p>
              <p className="text-slate-400">÷ {fmtInt(VOLUMETRIC_DIVISOR)}</p>
            </div>
            <div>
              <p className={microLabel}>Payment</p>
              <p className="font-bold text-slate-800 mt-1">{row.codAmount > 0 ? 'COD' : 'Prepaid'}</p>
              <p className="text-slate-400">{row.codAmount > 0 ? fmtLkr(row.codAmount) : fmtLkr(row.declared)}</p>
            </div>
          </div>

          <div className="pt-3 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[13px] font-bold text-[#121B2F] tracking-wider">{waybill}</p>
              <div className="mt-2">
                <Barcode value={waybill} />
              </div>
            </div>
            <div className="text-right">
              <p className={microLabel}>Postage</p>
              <p className="text-[17px] font-extrabold text-[#121B2F] leading-none mt-1">{fmtLkr(q.total)}</p>
              {q.volumetric && <p className="text-[10px] font-bold text-[#B54708] mt-1">Volumetric rate applies</p>}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className={plate}>
            <div className="px-4 py-3.5 space-y-2">
              <p className={microLabel}>Charge breakdown</p>
              {q.lines.map((l) => (
                <div key={l.label}>
                  <KV label={l.label} value={fmtLkr(l.amount)} />
                  {l.note && <p className="text-[10px] text-slate-400">{l.note}</p>}
                </div>
              ))}
              <div className="pt-2 mt-1 border-t border-slate-200/70">
                <KV label="Total" value={fmtLkr(q.total)} />
              </div>
            </div>
          </div>
          {row.manifest && (
            <p className="text-[11px] text-slate-600 flex items-start gap-2">
              <FileText className="w-3.5 h-3.5 text-[#094777] mt-0.5 shrink-0" />
              Export parcel — attach it to a customs manifest before hub handover.
            </p>
          )}
          <div className="space-y-2">
            <button onClick={() => onPrint(waybill)} className={`${T.solidBtn} w-full justify-center`}>
              <Printer className="w-4 h-4" /> Print label
            </button>
            <CopyButton text={waybill} label="Copy waybill number" showToast={showToast} what="Waybill" />
          </div>
        </div>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ customs manifest modal

function ManifestModal({
  rows,
  onClose,
  onFile,
  onExport,
}: {
  rows: DispatchRow[];
  onClose: () => void;
  onFile: (n: number) => void;
  onExport: () => void;
}) {
  const base = manifestLines(rows);
  // Per-order edits keyed by orderRef; only changed fields are stored and merged over the generated line.
  const [overrides, setOverrides] = useState<Record<string, Partial<ManifestLine>>>({});
  const lines = base.map((l) => ({ ...l, ...overrides[l.orderRef] }));
  const totalValue = lines.reduce((n, l) => n + l.value, 0);
  // Gross weight sums chargeable kg, rounded to one decimal.
  const totalWeight = Math.round(lines.reduce((n, l) => n + l.weight, 0) * 10) / 10;

  return (
    <Dialog
      title="Customs clearance manifest"
      badge={<span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#E1EAF6] text-[#094777]">{fmtInt(lines.length)} parcels</span>}
      sub="Declaration filed at the freight hub before handover. HS codes default from the catalogue and can be corrected per line."
      onClose={onClose}
      width="max-w-5xl"
    >
      {/* Empty state when the caller's selection contains no export-zone parcels. */}
      {lines.length === 0 ? (
        <div className={`${T.card} px-4 py-12 text-center`}>
          <p className="text-xs font-semibold text-slate-600">No export parcels in the current selection.</p>
          <p className="text-[11px] text-slate-400 mt-1">Select the International Export rows in the dispatch queue, then rebuild the manifest.</p>
        </div>
      ) : (
        <>
          <div className={`${T.card} ${T.scroll}`}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.th}>Order</th>
                  <th className={T.th}>HS code</th>
                  <th className={T.th}>Description</th>
                  <th className={T.th}>Origin</th>
                  <th className={T.th}>Qty</th>
                  <th className={T.th}>Declared</th>
                  <th className={`${T.th} text-right`}>Gross kg</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {lines.map((l) => (
                  <tr key={l.orderRef} className={T.row}>
                    <td className={`${T.tdLead} text-xs font-bold text-slate-800 whitespace-nowrap`}>{l.orderRef}</td>
                    <td className={T.td}>
                      <select
                        className="px-2 py-1.5 text-[11px] border border-slate-200 rounded-lg bg-white cursor-pointer focus:outline-none"
                        value={l.hsCode}
                        onChange={(e) => {
                          const hs = HS_CODES.find((h) => h.code === e.target.value);
                          setOverrides((o) => ({ ...o, [l.orderRef]: { hsCode: e.target.value, description: hs?.desc ?? l.description } }));
                        }}
                      >
                        {HS_CODES.map((h) => (
                          <option key={h.code} value={h.code}>
                            {h.code}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={`${T.td} min-w-[220px]`}>{l.description}</td>
                    <td className={T.td}>{l.origin}</td>
                    <td className={T.td}>
                      <input
                        type="number"
                        min="1"
                        className="w-16 px-2 py-1.5 text-[11px] border border-slate-200 rounded-lg focus:outline-none"
                        value={l.qty}
                        onChange={(e) => setOverrides((o) => ({ ...o, [l.orderRef]: { qty: Math.max(1, Number(e.target.value)) } }))}
                      />
                    </td>
                    <td className={`${T.td} whitespace-nowrap`}>{fmtLkr(l.value)}</td>
                    <td className={`${T.tdTrail} font-bold text-slate-800`}>{l.weight}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid sm:grid-cols-3 gap-3">
            <div className={plate}>
              <div className="px-4 py-3">
                <KV label="Gross weight" value={`${totalWeight} kg`} />
              </div>
            </div>
            <div className={plate}>
              <div className="px-4 py-3">
                <KV label="Declared value" value={fmtLkr(totalValue)} />
              </div>
            </div>
            <div className={plate}>
              <div className="px-4 py-3">
                <KV label="Est. duty (12%)" value={fmtLkr(totalValue * 0.12)} />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            Filed from {carrierOf(rows[0]?.carrier ?? 'fedex').hub} · exporter of record Aethos Living (Pvt) Ltd, TIN 2174••••.
          </p>
        </>
      )}

      <div className="pt-4">
        <ModalFoot note={`Manifest AES-${new Date(SHIPPING_NOW).getFullYear()}-${fmtInt(lines.length * 7 + 4010)}`}>
          <CancelButton onClick={onClose} />
          <button onClick={onExport} disabled={lines.length === 0} className={`${T.ghostBtn} disabled:opacity-40`}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button onClick={() => onFile(lines.length)} disabled={lines.length === 0} className={`${T.solidBtn} disabled:opacity-40`}>
            <ShieldCheck className="w-4 h-4" /> File with carrier
          </button>
        </ModalFoot>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ webhook test modal

function WebhookModal({
  hooks,
  url,
  events,
  onClose,
  onSend,
}: {
  hooks: WebhookEvent[];
  url: string;
  events: string[];
  onClose: () => void;
  onSend: (event: string, orderRef: string) => void;
}) {
  // Form defaults off the newest log entry (index 0) with hard fallbacks for the empty-log case.
  const [event, setEvent] = useState(events[0] ?? 'label.created');
  const [orderRef, setOrderRef] = useState(hooks[0]?.orderRef ?? 'ORD-9842');
  const [carrier, setCarrier] = useState(hooks[0]?.carrier ?? 'koombiya');
  // Payload is rebuilt on every render so the preview tracks the current selections.
  const payload = HOOK_PAYLOAD(orderRef, event, carrier);

  return (
    <Dialog
      title="Deliver a test event"
      sub={`Signs a sample payload with the live secret and POSTs it to ${url}. Nothing is written to the order history.`}
      onClose={onClose}
      width="max-w-4xl"
    >
      <div className="grid lg:grid-cols-[300px_minmax(0,1fr)] gap-4">
        <div className="space-y-3">
          <Field label="Event type">
            <select className={fieldCls} value={event} onChange={(e) => setEvent(e.target.value)}>
              {events.map((e) => (
                <option key={e} value={e}>
                  shipment.{e}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Order reference">
            <input className={fieldCls} value={orderRef} onChange={(e) => setOrderRef(e.target.value)} />
          </Field>
          <Field label="Carrier">
            <select className={fieldCls} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
              {CARRIERS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <div className={plate}>
            <div className="px-4 py-3 space-y-2">
              <p className={microLabel}>Delivery window</p>
              <KV label="24h events" value={fmtInt(hooks.length * 18)} />
              <KV label="Success" value={`${((hooks.filter((h) => h.result === 'ok').length / Math.max(1, hooks.length)) * 100).toFixed(1)}%`} />
              <KV label="Slowest attempt" value={`${fmtInt(Math.max(...hooks.map((h) => h.latencyMs)))} ms`} />
            </div>
          </div>
        </div>

        <div>
          <p className={microLabel}>Request body</p>
          <pre className="mt-2 bg-[#121B2F] text-[#E4E9F2] rounded-xl p-4 text-[11px] leading-relaxed overflow-x-auto max-h-[320px]">
            {payload}
          </pre>
          <p className="text-[11px] text-slate-500 mt-3">
            Signature header <span className="font-mono text-slate-700">X-Aethos-Signature: sha256=••••</span> is generated per attempt; retries back off 30s, 2m, 10m.
          </p>
        </div>
      </div>

      <div className="pt-4">
        <ModalFoot note="The endpoint must answer 2xx within 4 seconds or the event is requeued.">
          <CancelButton onClick={onClose} />
          <button onClick={() => onSend(event, orderRef)} className={T.solidBtn}>
            <Send className="w-4 h-4" /> Send test event
          </button>
        </ModalFoot>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ main screen

export default function Shipping({
  showToast,
  onOpenOrders,
}: {
  showToast: (m: string) => void;
  onOpenOrders?: () => void;
}) {
  // ------------------------------------------------------------------ screen state, seeded from shippingData
  // carriers
  const [carriers, setCarriers] = useState<Carrier[]>(CARRIERS);
  const [configuring, setConfiguring] = useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<{ key: string; next: boolean } | null>(null);

  // rules
  const [rules, setRules] = useState<DispatchRule[]>(initialRules());
  const [ruleDraft, setRuleDraft] = useState<DispatchRule | null>(null);

  // dispatch queue
  const [rows, setRows] = useState<DispatchRow[]>(initialDispatch());
  const [q, setQ] = useState('');
  const [pill, setPill] = useState('all');
  const [fCarrier, setFCarrier] = useState('all');
  const [fZone, setFZone] = useState('all');
  // Selection is keyed by orderRef so it survives filtering and paging; labelFor/manifestOpen gate their modals.
  const [sel, setSel] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(7);
  const [labelFor, setLabelFor] = useState<DispatchRow | null>(null);
  const [manifestOpen, setManifestOpen] = useState(false);

  // webhooks
  const [hooks, setHooks] = useState<WebhookEvent[]>(initialHooks());
  const [subscribed, setSubscribed] = useState<string[]>(['label.created', 'in_transit', 'out_for_delivery', 'delivered', 'exception']);
  // Editable copy of the endpoint; initialised from a literal, not the WEBHOOK_URL constant.
  const [url, setUrl] = useState('https://api.aethos.lk/v1/hooks/carrier-events');
  const [testing, setTesting] = useState(false);
  const [inspect, setInspect] = useState<WebhookEvent | null>(null);

  // rate calculator
  // Rate calculator inputs: actual kg, box dims in cm, declared value in LKR.
  const [calc, setCalc] = useState({ zone: 'colombo', carrier: 'koombiya', kg: 2.4, l: 30, w: 22, h: 14, cod: true, declared: 24000 });

  // ------------------------------------------------------------------ derived queue views
  // Live checkout preview through the same quote engine, recomputed only when an input changes.
  const quoteForCalc = useMemo(
    () => quote(calc.zone, calc.carrier, calc.kg, { l: calc.l, w: calc.w, h: calc.h }, calc.cod, calc.declared),
    [calc]
  );

  // Free-text search + carrier + zone filters, applied before the status pill.
  const base = useMemo(
    () =>
      rows.filter(
        (r) => matchesDispatch(r, q) && (fCarrier === 'all' || r.carrier === fCarrier) && (fZone === 'all' || r.zone === fZone)
      ),
    [rows, q, fCarrier, fZone]
  );

  // Pill counts are computed over base (ignoring the pill) so every pill's tally stays visible while switching.
  const pillCounts = useMemo(() => {
    const map: Record<string, number> = {};
    SHIP_PILLS.forEach((p) => {
      map[p.key] = base.filter((r) => p.states.includes(r.state)).length;
    });
    return map;
  }, [base]);

  // Active pill selects which states to keep; an unknown pill key falls back to all SHIP_KEYS.
  const filtered = useMemo(() => {
    const states = SHIP_PILLS.find((p) => p.key === pill)?.states ?? SHIP_KEYS;
    return base.filter((r) => states.includes(r.state));
  }, [base, pill]);

  // Clamp the page so a narrowed filter never lands on an empty page beyond the last.
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const visible = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  // ------------------------------------------------------------------ derived counts
  // Queue-wide tallies that ignore the active filters: the alerts KPI card and the manifest button badge read these.
  const exceptions = rows.filter((r) => r.state === 'exception').length;
  const awaiting = rows.filter((r) => !r.printed && r.state === 'pending').length;
  const exportRows = rows.filter((r) => r.zone === 'export');
  const selectedRows = rows.filter((r) => sel.includes(r.orderRef));

  // -------------------------------------------------- carrier actions

  const saveCarrier = (next: Carrier) => {
    setCarriers((cs) => cs.map((c) => (c.key === next.key ? next : c)));
    setConfiguring(null);
    showToast(`${next.name} configuration published to the checkout rate engine.`);
  };

  const testCarrier = (c: Carrier) => {
    // A disconnected carrier cannot answer the handshake, so the mock short-circuits with a warning toast.
    if (c.api === 'disconnected') {
      showToast(`${c.name} handshake failed — rotate the credential, then re-enable.`);
      return;
    }
    // Simulated latency is fabricated from the key length; a success resets lastPing to "just now".
    const ms = 80 + (c.key.length * 37) % 320;
    setCarriers((cs) => cs.map((x) => (x.key === c.key ? { ...x, lastPing: 0 } : x)));
    showToast(`${c.name} responded in ${fmtInt(ms)} ms · ${fmtInt(c.services.length)} services priced.`);
  };

  const applyToggle = () => {
    if (!confirmToggle) return;
    const { key, next } = confirmToggle;
    // Enabling a disconnected carrier marks it 'degraded' rather than claiming a full connected handshake.
    setCarriers((cs) => cs.map((c) => (c.key === key ? { ...c, enabled: next, api: next ? (c.api === 'disconnected' ? 'degraded' : c.api) : c.api } : c)));
    const c = carrierOf(key);
    showToast(next ? `${c.name} is now selectable at checkout.` : `${c.name} hidden from checkout. ${fmtInt(rows.filter((r) => r.carrier === key && !['delivered'].includes(r.state)).length)} live parcels unaffected.`);
    setConfirmToggle(null);
  };

  // -------------------------------------------------- rule actions

  const saveRule = (r: DispatchRule) => {
    // Upsert by id: new rules prepend (list order = evaluation priority), edits replace in place.
    setRules((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [r, ...rs]));
    setRuleDraft(null);
    showToast(`${r.id} — ${r.name} ${rules.some((x) => x.id === r.id) ? 'updated' : 'created'} for ${zoneOf(r.zone).name}.`);
  };

  const toggleRule = (r: DispatchRule) => {
    setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, active: !x.active } : x)));
    showToast(r.active ? `${r.id} paused. New carts fall through to the next rule.` : `${r.id} is live again.`);
  };

  const duplicateRule = (r: DispatchRule) => {
    // Cloned inactive with a zeroed hit count and a fresh RULE- id that steps by 3 from 20.
    const copy: DispatchRule = { ...r, id: `RULE-${String(20 + rules.length * 3).padStart(2, '0')}`, name: `${r.name} (copy)`, hit30: 0, active: false };
    setRules((rs) => [copy, ...rs]);
    showToast(`${copy.id} drafted from ${r.id}. Review the SLA window before activating.`);
  };

  // -------------------------------------------------- dispatch actions

  // Prepend a webhook-log entry; the fixed '15:03' stamp matches the shared clock and the list is capped at 14 rows.
  const post = (event: string, orderRef: string, carrier: string, result: HookResult, latencyMs: number, attempts: number) =>
    setHooks((hs) => [{ at: '15:03', event, orderRef, carrier, result, latencyMs, attempts }, ...hs].slice(0, 14));

  const printLabel = (row: DispatchRow, waybill: string) => {
    // Marking printed only promotes a 'pending' parcel to 'labelled'; later states keep their status.
    setRows((rs) =>
      rs.map((r) =>
        r.orderRef === row.orderRef
          ? { ...r, printed: true, waybill, state: r.state === 'pending' ? ('labelled' as ShipState) : r.state }
          : r
      )
    );
    setLabelFor(null);
    post('label.created', row.orderRef, row.carrier, 'ok', 128, 1);
    showToast(`Label printed for ${row.orderRef} — waybill ${waybill}.`);
  };

  const advance = (row: DispatchRow) => {
    // Exceptions fall back to in-transit; otherwise step one forward along the ordered SHIP_KEYS.
    const idx = SHIP_KEYS.indexOf(row.state);
    const next = row.state === 'exception' ? 'in-transit' : SHIP_KEYS[Math.min(SHIP_KEYS.length - 1, idx + 1)];
    // Map the new state back to the carrier webhook event name that gets posted.
    const event = next === 'delivered' ? 'delivered' : next === 'out-for-delivery' ? 'out_for_delivery' : next === 'in-transit' ? 'in_transit' : 'label.created';
    setRows((rs) => rs.map((r) => (r.orderRef === row.orderRef ? { ...r, state: next, printed: r.printed || next !== 'pending' } : r)));
    post(event, row.orderRef, row.carrier, 'ok', 96, 1);
    showToast(`${row.orderRef} moved to ${SHIP_META[next].label}. ${event} posted to the webhook.`);
  };

  const raiseException = (row: DispatchRow) => {
    setRows((rs) => rs.map((r) => (r.orderRef === row.orderRef ? { ...r, state: 'exception' } : r)));
    post('exception', row.orderRef, row.carrier, 'retry', 412, 2);
    showToast(`Exception raised on ${row.orderRef}. ${carrierOf(row.carrier).name} has 4 hours to respond before the SLA breaches.`);
  };

  const bulkPrint = () => {
    // Print selected pending parcels; if none are selected, fall back to the first pending rows on the current page size.
    const targets = selectedRows.filter((r) => r.state === 'pending');
    const list = targets.length ? targets : rows.filter((r) => r.state === 'pending').slice(0, perPage);
    // Mint each waybill the same way the single-label flow does; mark printed and promote pending to labelled.
    setRows((rs) =>
      rs.map((r) =>
        r.state === 'pending' && list.some((x) => x.orderRef === r.orderRef)
          ? { ...r, state: 'labelled' as ShipState, printed: true, waybill: `${carrierOf(r.carrier).key.slice(0, 3).toUpperCase()}-${881000 + (Number(r.orderRef.slice(4)) % 9000)}` }
          : r
      )
    );
    setSel([]);
    showToast(`${fmtInt(list.length)} waybills sent to the ${carrierOf(list[0]?.carrier ?? 'koombiya').hub} printer.`);
  };

  const bulkAdvance = () => {
    // Same step as advance() but applied to every selected parcel that is not already delivered.
    const ids = selectedRows.filter((r) => r.state !== 'delivered').map((r) => r.orderRef);
    setRows((rs) =>
      rs.map((r) => {
        if (!ids.includes(r.orderRef)) return r;
        const idx = SHIP_KEYS.indexOf(r.state);
        return { ...r, state: r.state === 'exception' ? 'in-transit' : SHIP_KEYS[Math.min(SHIP_KEYS.length - 1, idx + 1)] };
      })
    );
    setSel([]);
    showToast(`${fmtInt(ids.length)} parcels advanced and posted to the webhook.`);
  };

  const fileManifest = (n: number) => {
    // Mark export-zone parcels manifested; when nothing is selected the whole export zone is stamped.
    setRows((rs) => rs.map((r) => (r.zone === 'export' && (sel.length === 0 || sel.includes(r.orderRef)) ? { ...r, manifest: true } : r)));
    setManifestOpen(false);
    setSel([]);
    showToast(`Customs manifest filed with FedEx for ${fmtInt(n)} export parcels.`);
  };

  const exportManifest = () => {
    // Manifests export-zone rows, scoped to the selection when one exists.
    const lines = manifestLines(sel.length ? selectedRows : exportRows);
    downloadCsv(auditCsv(lines, MANIFEST_COLUMNS), 'aethos-customs-manifest.csv', showToast, `Customs manifest exported with ${fmtInt(lines.length)} declaration lines.`);
  };

  const exportQueue = () => downloadCsv(auditCsv(filtered, DISPATCH_COLUMNS), 'aethos-dispatch-queue.csv', showToast, `Dispatch queue exported with ${fmtInt(filtered.length)} parcels.`);

  const exportRateCard = () => {
    // Rate card CSV = carrier columns followed by an inline zone-tariff block, separated by a blank line.
    const zoneRows = ZONES.map((z) => ({ zone: z.name, districts: z.districts, base: z.base, perKg: z.perKg, eta: z.etaHours, cod: z.cod ? 'yes' : 'no' }));
    const cols = [
      { label: 'Zone', cell: (r: typeof zoneRows[number]) => r.zone },
      { label: 'Districts', cell: (r: typeof zoneRows[number]) => r.districts },
      { label: 'Base LKR', cell: (r: typeof zoneRows[number]) => r.base },
      { label: 'Per Kg LKR', cell: (r: typeof zoneRows[number]) => r.perKg },
      { label: 'ETA Hours', cell: (r: typeof zoneRows[number]) => r.eta },
      { label: 'COD', cell: (r: typeof zoneRows[number]) => r.cod },
    ];
    const body = `${auditCsv(carriers, CARRIER_COLUMNS)}\n\n${auditCsv(zoneRows, cols)}`;
    downloadCsv(body, 'aethos-rate-card.csv', showToast, `Rate card exported — ${fmtInt(carriers.length)} carriers and ${fmtInt(ZONES.length)} zones.`);
  };

  // -------------------------------------------------- webhook actions

  const sendTest = (event: string, orderRef: string) => {
    // Mock delivery: a test event always returns 200 OK at the fixed 15:03 clock stamp, routed through FedEx for the log line.
    const entry: WebhookEvent = { at: '15:03', event, orderRef, carrier: 'fedex', result: 'ok', latencyMs: 142, attempts: 1 };
    setHooks((hs) => [entry, ...hs].slice(0, 14));
    setTesting(false);
    showToast(`Test event shipment.${event} delivered — 200 OK in 142 ms.`);
  };

  const replay = (h: WebhookEvent) => {
    // Retry bumps the attempt count and forces a success; the inspect drawer is kept in sync when it is showing this same row.
    const updated: WebhookEvent = { ...h, attempts: h.attempts + 1, result: 'ok', latencyMs: 118 };
    setHooks((hs) => hs.map((x) => (x === h ? updated : x)));
    setInspect((cur) => (cur === h ? updated : cur));
    showToast(`Replayed ${h.event} for ${h.orderRef} — attempt ${fmtInt(h.attempts + 1)} returned 200 OK.`);
  };

  // -------------------------------------------------- render

  const k = SHIPPING_KPI;
  // Resolve the carrier being configured by key against live state so edits stay visible while the modal is open.
  const configuringCarrier = configuring ? carriers.find((c) => c.key === configuring) ?? null : null;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Shipping & Fulfillment Operations"
        sub="Carrier service level agreements, automated rate calculations, regional dispatch routing, and live tracking webhooks for this store."
        actions={
          <>
            <button onClick={exportRateCard} className={T.ghostBtn}>
              <Download className="w-3.5 h-3.5" /> Export Rate Card CSV
            </button>
            <button onClick={() => setTesting(true)} className={T.ghostBtn}>
              <Webhook className="w-3.5 h-3.5" /> Test Webhook
            </button>
            <button onClick={() => setRuleDraft(blankRule(rules.length))} className={T.solidBtn}>
              <Plus className="w-3.5 h-3.5" /> New Dispatch Rule
            </button>
          </>
        }
      />

      {/* ------------------------------------------------ KPI cards: live carrier/queue tallies blended with SHIPPING_KPI copy */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active integrations"
          value={fmtInt(carriers.filter((c) => c.enabled).length)}
          unit={k.carrierNote}
          left="FedEx · DHL · Koombiya · Aramex"
          right={`${fmtInt(carriers.filter((c) => c.api === 'degraded').length)} degraded`}
          bar={<Bar pct={(carriers.filter((c) => c.enabled).length / carriers.length) * 100} />}
        />
        <StatCard
          label="On-time delivery"
          value={k.onTime}
          left="Rolling 30 days"
          right={k.onTimeDelta}
          bar={<Bar pct={96.4} tone="bg-emerald-500" />}
        />
        <StatCard
          label="Blended cost / shipment"
          value="486"
          unit="LKR"
          left={k.avgCostNote}
          right={`${fmtInt(k.labelsToday)} labels today`}
          bar={<Bar pct={62} tone="bg-[#094777]" />}
        />
        <StatCard
          label="Open delivery alerts"
          value={fmtInt(exceptions + awaiting)}
          left={k.alertNote}
          right={`${fmtInt(exceptions)} need dispatch`}
          tone={exceptions + awaiting > 0 ? 'text-[#BA1A1A]' : 'text-[#101828]'}
          bar={<Bar pct={((exceptions + awaiting) / Math.max(1, rows.length)) * 100} tone="bg-[#BA1A1A]" />}
        />
      </div>

      {/* ------------------------------------------------ carriers */}
      <Section
        icon={<Truck className="w-4 h-4" />}
        title="Carrier & dispatch integrations"
        aside={
          <>
            <span className={`${microLabel} text-slate-400`}>Rate engine v3 · live</span>
            <button onClick={exportRateCard} className={rowBtn}>
              <Download className="w-3.5 h-3.5" /> Rate card
            </button>
          </>
        }
      >
        <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {carriers.map((c) => (
            <article key={c.key} className="border border-slate-200 rounded-xl p-4 hover:border-[#094777]/30 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-[13px] font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                    {c.name}
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.scope}</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3 h-3" /> {c.hub}
                  </p>
                </div>
                <MetaChip meta={API_META[c.api]} />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {c.services.map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded-md bg-[#F1F4F9] text-slate-600 text-[10px] font-semibold">
                    {s}
                  </span>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
                <div>
                  <p className={microLabel}>SLA</p>
                  <p className="font-bold text-slate-800 mt-0.5">{c.slaDays} days</p>
                </div>
                <div>
                  <p className={microLabel}>Tariff</p>
                  <p className="font-bold text-slate-800 mt-0.5">{fmtLkr(c.baseRate)}</p>
                  <p className="text-slate-400">+ {fmtLkr(c.perKg)}/kg</p>
                </div>
                <div>
                  <p className={microLabel}>COD</p>
                  <p className="font-bold text-slate-800 mt-0.5">{c.cod ? 'Supported' : 'Prepaid'}</p>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">On-time {c.onTime}%</span>
                  <span className="text-slate-400">{fmtInt(c.shipments30)} shipments 30d</span>
                </div>
                <div className="mt-1.5">
                  <Bar pct={c.onTime} tone={c.onTime >= 96 ? 'bg-emerald-500' : c.onTime >= 93 ? 'bg-amber-400' : 'bg-[#BA1A1A]'} />
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] text-slate-400 flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${c.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  {c.enabled ? 'Live at checkout' : 'Hidden'} · ping {pingLabel(c.lastPing)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => testCarrier(c)} className={rowBtn} title="Run a live rate handshake">
                    <RefreshCw className="w-3.5 h-3.5" /> Test
                  </button>
                  <button onClick={() => setConfiguring(c.key)} className={rowBtn} title="Open carrier configuration">
                    <Settings2 className="w-3.5 h-3.5" /> Configure
                  </button>
                  <button
                    onClick={() => setConfirmToggle({ key: c.key, next: !c.enabled })}
                    className={`px-3 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                      c.enabled ? 'bg-[#FFF0EF] text-[#BA1A1A] hover:bg-[#FFDAD6]' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {c.enabled ? <Ban className="w-3.5 h-3.5" /> : <Plug className="w-3.5 h-3.5" />}
                    {c.enabled ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------ zones + calculator */}
      <div className="grid xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-6 items-start">
        <Section
          icon={<Globe className="w-4 h-4" />}
          title="Regional dispatch zones"
          aside={<span className={`${microLabel} text-slate-400`}>{fmtInt(ZONES.length)} zones · tariffs in LKR</span>}
        >
          <div className={`${T.scroll} -mx-1`}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={`${T.th} pl-3`}>Zone</th>
                  <th className={T.th}>Districts</th>
                  <th className={T.th}>Base</th>
                  <th className={T.th}>Per kg</th>
                  <th className={T.th}>Target</th>
                  <th className={T.th}>Carriers</th>
                  <th className={T.th}>COD</th>
                  <th className={`${T.th} text-right pr-3`}>Rate</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {ZONES.map((z) => (
                  <tr key={z.key} className={T.row}>
                    <td className={`${T.tdLead} min-w-[150px]`}>
                      <p className="text-xs font-bold text-slate-800">{z.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 max-w-[210px]">{z.note}</p>
                    </td>
                    <td className={`${T.td} min-w-[180px]`}>{z.districts}</td>
                    <td className={`${T.td} font-semibold text-slate-800 whitespace-nowrap`}>{fmtLkr(z.base)}</td>
                    <td className={`${T.td} whitespace-nowrap`}>{fmtLkr(z.perKg)}</td>
                    <td className={T.td}>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Timer className="w-3.5 h-3.5 text-slate-400" /> {z.etaHours}h
                      </span>
                    </td>
                    <td className={T.td}>
                      <span className="flex flex-wrap gap-1">
                        {z.carriers.map((ck) => (
                          <span key={ck} className="px-1.5 py-0.5 rounded bg-[#F1F4F9] text-slate-600 text-[10px] font-bold">
                            {carrierOf(ck).name.split(' ')[0]}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={T.td}>
                      {z.cod ? (
                        <span className="text-[11px] font-bold text-emerald-700">Yes</span>
                      ) : (
                        <span className="text-[11px] font-bold text-[#BA1A1A]">No</span>
                      )}
                    </td>
                    <td className={`${T.tdTrail} pr-3`}>
                      <button
                        onClick={() => {
                          setCalc((s) => ({ ...s, zone: z.key, carrier: z.carriers[0] }));
                          showToast(`${z.name} loaded into the rate calculator.`);
                        }}
                        className={rowBtn}
                      >
                        <Calculator />
                        Quote
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section icon={<Zap className="w-4 h-4" />} title="Automated rate calculator" aside={<span className={`${microLabel} text-slate-400`}>checkout preview</span>}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Zone">
                <select className={fieldCls} value={calc.zone} onChange={(e) => setCalc((s) => ({ ...s, zone: e.target.value }))}>
                  {ZONES.map((z) => (
                    <option key={z.key} value={z.key}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Carrier">
                <select className={fieldCls} value={calc.carrier} onChange={(e) => setCalc((s) => ({ ...s, carrier: e.target.value }))}>
                  {(zoneOf(calc.zone).carriers.includes(calc.carrier)
                    ? zoneOf(calc.zone).carriers
                    : [calc.carrier, ...zoneOf(calc.zone).carriers]
                  ).map((ck) => (
                    <option key={ck} value={ck}>
                      {carrierOf(ck).name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <Field label="Kg">
                <input type="number" step="0.1" className={fieldCls} value={calc.kg} onChange={(e) => setCalc((s) => ({ ...s, kg: Number(e.target.value) }))} />
              </Field>
              {(['l', 'w', 'h'] as const).map((d) => (
                <Field key={d} label={d.toUpperCase()}>
                  <input type="number" className={fieldCls} value={calc[d]} onChange={(e) => setCalc((s) => ({ ...s, [d]: Number(e.target.value) }))} />
                </Field>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Declared (LKR)">
                <input type="number" className={fieldCls} value={calc.declared} onChange={(e) => setCalc((s) => ({ ...s, declared: Number(e.target.value) }))} />
              </Field>
              <div className="flex items-end">
                <Switch on={calc.cod} onClick={() => setCalc((s) => ({ ...s, cod: !s.cod }))} label="COD parcel" />
              </div>
            </div>

            <div className={plate}>
              <div className="px-4 py-3.5 space-y-2">
                <p className={microLabel}>Itemised quote</p>
                {quoteForCalc.lines.map((l) => (
                  <div key={l.label}>
                    <KV label={l.label} value={fmtLkr(l.amount)} />
                    {l.note && <p className="text-[10px] text-slate-400">{l.note}</p>}
                  </div>
                ))}
                <div className="pt-2 mt-1 border-t border-slate-200/70 flex items-center justify-between gap-3">
                  <span className="text-[12px] font-extrabold text-slate-900">Checkout total</span>
                  <span className="text-[17px] font-extrabold text-[#121B2F]">{fmtLkr(quoteForCalc.total)}</span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Chargeable {quoteForCalc.chargeable} kg {quoteForCalc.volumetric ? '· volumetric weight applies' : '· actual weight applies'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => showToast(`${carrierOf(calc.carrier).name} to ${zoneOf(calc.zone).name} pinned as the fallback rate for this zone.`)}
                className={`${T.solidBtn} flex-1 justify-center`}
              >
                <Check className="w-4 h-4" /> Pin as zone default
              </button>
              <button onClick={exportRateCard} className={T.ghostBtn}>
                <FileText className="w-3.5 h-3.5" /> Rate card
              </button>
            </div>
          </div>
        </Section>
      </div>

      {/* ------------------------------------------------ dispatch rules */}
      <Section
        icon={<Boxes className="w-4 h-4" />}
        title="Dispatch routing rules"
        aside={
          <>
            <span className={`${microLabel} text-slate-400`}>{fmtInt(rules.filter((r) => r.active).length)} active of {fmtInt(rules.length)}</span>
            <button onClick={() => setRuleDraft(blankRule(rules.length))} className={rowBtn}>
              <Plus className="w-3.5 h-3.5" /> New rule
            </button>
          </>
        }
      >
        <div className={`${T.scroll} -mx-1`}>
          <table className={T.table}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={`${T.th} pl-3`}>Rule</th>
                <th className={T.th}>Zone</th>
                <th className={T.th}>Carriers</th>
                <th className={T.th}>Priority</th>
                <th className={T.th}>SLA</th>
                <th className={T.th}>Weight band</th>
                <th className={T.th}>COD</th>
                <th className={T.th}>Hits 30d</th>
                <th className={T.th}>Active</th>
                <th className={`${T.th} text-right pr-3`}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rules.map((r) => (
                <tr key={r.id} className={`${T.row} ${!r.active ? 'opacity-60' : ''}`}>
                  <td className={`${T.tdLead} min-w-[210px] pl-3`}>
                    <p className="text-xs font-bold text-slate-800">{r.name}</p>
                    <p className="text-[10px] font-mono text-slate-400 mt-0.5">{r.id}</p>
                  </td>
                  <td className={T.td}>{zoneOf(r.zone).name}</td>
                  <td className={T.td}>
                    <span className="flex flex-wrap gap-1">
                      {r.carriers.map((ck) => (
                        <span key={ck} className="px-1.5 py-0.5 rounded bg-[#F1F4F9] text-slate-600 text-[10px] font-bold whitespace-nowrap">
                          {carrierOf(ck).name.split(' ')[0]}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className={T.td}>
                    <MetaChip meta={PRIORITY_META[r.priority]} />
                  </td>
                  <td className={`${T.td} whitespace-nowrap font-semibold text-slate-800`}>{r.slaHours}h</td>
                  <td className={`${T.td} whitespace-nowrap`}>
                    {r.minWeight}–{r.maxWeight} kg
                  </td>
                  <td className={T.td}>{r.codAllowed ? 'Yes' : 'No'}</td>
                  <td className={`${T.td} font-bold text-slate-800`}>{fmtInt(r.hit30)}</td>
                  <td className={T.td}>
                    <button
                      onClick={() => toggleRule(r)}
                      title={r.active ? 'Pause rule' : 'Activate rule'}
                      className="relative w-9 h-5 rounded-full transition-colors cursor-pointer"
                      style={{ background: r.active ? ink : '#CBD2DA' }}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${r.active ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                  </td>
                  <td className={`${T.tdTrail} pr-3`}>
                    <span className="inline-flex items-center gap-1.5">
                      <button onClick={() => setRuleDraft(r)} className={rowBtn} title="Edit rule">
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button onClick={() => duplicateRule(r)} className={rowBtn} title="Duplicate rule">
                        <CopyGlyph /> Duplicate
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500 mt-3">
          Rules are evaluated in order; a parcel that matches none falls to the zone tariff with the cheapest enabled carrier. Notes travel on the dispatch sheet.
        </p>
      </Section>

      {/* ------------------------------------------------ dispatch queue */}
      <Section
        icon={<Package className="w-4 h-4" />}
        title="Dispatch queue"
        aside={
          <>
            <span className={`${microLabel} text-slate-400`}>{fmtInt(awaiting)} awaiting label</span>
            <button onClick={exportQueue} className={rowBtn}>
              <Download className="w-3.5 h-3.5" /> Export queue
            </button>
            <button onClick={() => setManifestOpen(true)} className={rowBtn}>
              <FileText className="w-3.5 h-3.5" /> Customs manifest ({fmtInt(exportRows.length)})
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative w-full lg:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input className={T.input} placeholder="Search order, customer, city or waybill…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select label="Carrier" value={fCarrier} onChange={(v) => { setFCarrier(v); setPage(1); }}>
                <option value="all">All carriers</option>
                {carriers.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select label="Zone" value={fZone} onChange={(v) => { setFZone(v); setPage(1); }}>
                <option value="all">All zones</option>
                {ZONES.map((z) => (
                  <option key={z.key} value={z.key}>
                    {z.name}
                  </option>
                ))}
              </Select>
              {(q || fCarrier !== 'all' || fZone !== 'all' || pill !== 'all') && (
                <button
                  onClick={() => {
                    setQ('');
                    setFCarrier('all');
                    setFZone('all');
                    setPill('all');
                    setPage(1);
                  }}
                  className={rowBtn}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {SHIP_PILLS.map((p) => (
              <Pill
                key={p.key}
                label={p.label}
                count={pillCounts[p.key] ?? 0}
                on={pill === p.key}
                onClick={() => {
                  setPill(p.key);
                  setPage(1);
                }}
                tone={p.key === 'exception' ? 'rose' : undefined}
              />
            ))}
          </div>

          <div className={`${T.card} ${T.scroll}`}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.thLead}>
                    <button
                      onClick={() => setSel(visible.every((r) => sel.includes(r.orderRef)) ? sel.filter((id) => !visible.some((r) => r.orderRef === id)) : Array.from(new Set([...sel, ...visible.map((r) => r.orderRef)])))}
                      className="cursor-pointer"
                      title="Select page"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          visible.length > 0 && visible.every((r) => sel.includes(r.orderRef)) ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    </button>
                  </th>
                  <th className={T.th}>Order / customer</th>
                  <th className={T.th}>Route</th>
                  <th className={T.th}>Carrier & hub</th>
                  <th className={T.th}>Chargeable</th>
                  <th className={T.th}>Waybill</th>
                  <th className={T.th}>Status</th>
                  <th className={T.th}>COD</th>
                  <th className={`${T.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {visible.map((r) => {
                  // The row stores only zone/carrier keys; resolve names for display and keying.
                  const z = zoneOf(r.zone);
                  const c = carrierOf(r.carrier);
                  // Show chargeable (billable) weight, not the raw actual kg.
                  const chargeable = chargeableKg(r.kg, r.dims.l, r.dims.w, r.dims.h);
                  const on = sel.includes(r.orderRef);
                  return (
                    <tr key={r.orderRef} className={`${T.row} ${on ? T.rowOn : ''}`}>
                      <td className={T.tdLead}>
                        <button
                          onClick={() => setSel((s) => (on ? s.filter((x) => x !== r.orderRef) : [...s, r.orderRef]))}
                          className="cursor-pointer"
                          title={on ? 'Deselect parcel' : 'Select parcel'}
                        >
                          <span className={`w-4 h-4 rounded border flex items-center justify-center ${on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                            <Check className="w-3 h-3" />
                          </span>
                        </button>
                      </td>
                      <td className={`${T.tdLead} min-w-[190px]`}>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.customer} />
                          <div className="min-w-0">
                            <button
                              onClick={() => {
                                showToast(`Opening ${r.orderRef} in the Orders ledger.`);
                                onOpenOrders?.();
                              }}
                              className="text-xs font-bold text-[#094777] hover:underline cursor-pointer flex items-center gap-1"
                            >
                              {r.orderRef}
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            <p className="text-[11px] text-slate-600 truncate">{r.customer}</p>
                          </div>
                        </div>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-bold text-slate-800 whitespace-nowrap">{r.city}</p>
                        <p className="text-[10px] text-slate-400 whitespace-nowrap">{z.name}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-semibold text-slate-800 whitespace-nowrap">{c.name}</p>
                        <p className="text-[10px] text-slate-400 whitespace-nowrap">{r.hub}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-bold text-slate-800 whitespace-nowrap">{chargeable} kg</p>
                        <p className="text-[10px] text-slate-400 whitespace-nowrap">
                          {r.dims.l}×{r.dims.w}×{r.dims.h} cm
                        </p>
                      </td>
                      <td className={`${T.td} font-mono text-[11px] whitespace-nowrap ${r.waybill === '—' ? 'text-slate-300' : 'text-slate-700'}`}>
                        {r.waybill}
                        {r.printed && r.waybill !== '—' && <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wider text-emerald-600">printed</span>}
                      </td>
                      <td className={T.td}>
                        <MetaChip meta={SHIP_META[r.state]} />
                      </td>
                      <td className={`${T.td} whitespace-nowrap`}>{r.codAmount > 0 ? <span className="font-semibold text-slate-800">{fmtLkr(r.codAmount)}</span> : <span className="text-slate-400">—</span>}</td>
                      <td className={`${T.tdTrail}`}>
                        <span className="inline-flex items-center gap-1.5">
                          <button onClick={() => setLabelFor(r)} className={rowBtn} title="Preview and print the waybill">
                            <Printer className="w-3.5 h-3.5" /> Label
                          </button>
                          {r.state === 'delivered' ? (
                            <button onClick={() => { setInspect({ at: '15:03', event: 'delivered', orderRef: r.orderRef, carrier: r.carrier, result: 'ok', latencyMs: 104, attempts: 1 }); }} className={rowBtn} title="View tracking events">
                              <Radio className="w-3.5 h-3.5" /> Track
                            </button>
                          ) : r.state === 'exception' ? (
                            <button onClick={() => advance(r)} className={rowBtn} title="Retry delivery">
                              <RefreshCw className="w-3.5 h-3.5" /> Retry
                            </button>
                          ) : (
                            <>
                              <button onClick={() => advance(r)} className={rowBtn} title="Advance one status">
                                <ArrowRight className="w-3.5 h-3.5" /> Advance
                              </button>
                              <button onClick={() => raiseException(r)} className="px-3 py-2 rounded-lg text-[11px] font-bold bg-[#FFF0EF] text-[#BA1A1A] hover:bg-[#FFDAD6] cursor-pointer flex items-center gap-1.5" title="Raise an exception">
                                <AlertTriangle className="w-3.5 h-3.5" /> Exception
                              </button>
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {/* Empty state shown when the current filter/pill yields no rows; onReset clears every filter at once. */}
                {visible.length === 0 && (
                  <EmptyRow colSpan={9} title="No parcels match the current filters." hint="Clear the search, switch pill, carrier or zone filter to see the queue again." onReset={() => { setQ(''); setPill('all'); setFCarrier('all'); setFZone('all'); setPage(1); }} />
                )}
              </tbody>
            </table>
          </div>

          <div className={T.foot}>
            <span className={T.footText}>
              {filtered.length === 0
                ? 'No parcels to display'
                : `Showing ${fmtInt((safePage - 1) * perPage + 1)} to ${fmtInt(Math.min(safePage * perPage, filtered.length))} of ${fmtInt(filtered.length)} parcels`}
              <span className="inline-flex items-center gap-1.5 ml-3">
                <span className="text-slate-300">·</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Carrier tracking sync ok
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <PerPage
                value={perPage}
                options={[7, 10, 25, 50]}
                onChange={(n) => {
                  setPerPage(n);
                  setPage(1);
                }}
              />
              <Pager page={safePage} pages={pages} onChange={setPage} />
              <span className="text-[11px] text-slate-500">
                Hub cut-off: <b className="text-slate-800">13:00</b>
              </span>
            </div>
          </div>

          {sel.length > 0 && (
            <BulkBar>
              <span>{fmtInt(sel.length)} parcel{sel.length > 1 ? 's' : ''} selected</span>
              <BulkButton onClick={bulkPrint}>
                <span className="inline-flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print waybills
                </span>
              </BulkButton>
              <BulkButton onClick={bulkAdvance}>Advance status</BulkButton>
              <BulkButton
                onClick={() => {
                  const list = selectedRows.filter((r) => r.zone === 'export');
                  if (list.length === 0) showToast('Selection has no export parcels — manifests cover International Export only.');
                  else setManifestOpen(true);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Customs manifest
                </span>
              </BulkButton>
              <BulkButton
                tone="rose"
                onClick={() => {
                  downloadCsv(auditCsv(selectedRows, DISPATCH_COLUMNS), 'aethos-selected-parcels.csv', showToast, `Exported ${fmtInt(sel.length)} selected parcels.`);
                }}
              >
                Export CSV
              </BulkButton>
              <BulkButton onClick={() => setSel([])}>Clear</BulkButton>
            </BulkBar>
          )}
        </div>
      </Section>

      {/* ------------------------------------------------ webhooks */}
      <Section
        icon={<Webhook className="w-4 h-4" />}
        title="Live tracking webhooks"
        aside={
          <>
            <span className={`${microLabel} text-slate-400`}>2024-10-01 api</span>
            <button onClick={() => setTesting(true)} className={rowBtn}>
              <Play className="w-3.5 h-3.5" /> Send test event
            </button>
          </>
        }
      >
        <div className="grid lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-4">
          <div className="space-y-3">
            <div className={plate}>
              <div className="px-4 py-3.5 space-y-2.5">
                <p className={microLabel}>Endpoint</p>
                <input className={`${fieldCls} font-mono text-[11px]`} value={url} onChange={(e) => setUrl(e.target.value)} />
                <div className="flex items-center justify-between gap-2">
                  <CopyButton text={url} label="Copy URL" showToast={showToast} what="Webhook URL" />
                  <button onClick={() => showToast('Endpoint verified — the storefront returned 200 OK in 138 ms.')} className={rowBtn}>
                    <ShieldCheck className="w-3.5 h-3.5" /> Verify
                  </button>
                </div>
              </div>
            </div>

            <div className={plate}>
              <div className="px-4 py-3.5 space-y-2.5">
                <p className={microLabel}>Subscribed events</p>
                <div className="grid gap-2">
                  {ALL_EVENTS.map((e) => (
                    <Toggle
                      key={e}
                      label={e}
                      on={subscribed.includes(e)}
                      onChange={() => setSubscribed((s) => (s.includes(e) ? s.filter((x) => x !== e) : [...s, e]))}
                    />
                  ))}
                </div>
                <p className="text-[10px] text-slate-400">
                  {fmtInt(subscribed.length)} of {fmtInt(ALL_EVENTS.length)} events · retries at 30s, 2m, 10m then park for review.
                </p>
              </div>
            </div>

            <div className={plate}>
              <div className="px-4 py-3.5 space-y-2">
                <p className={microLabel}>Delivery health</p>
                <KV label="24h events" value={fmtInt(hooks.length * 18)} />
                <KV label="Success" value={`${((hooks.filter((h) => h.result === 'ok').length / Math.max(1, hooks.length)) * 100).toFixed(1)}%`} />
                <KV label="Parked" value={fmtInt(hooks.filter((h) => h.result === 'failed').length)} />
              </div>
            </div>
          </div>

          <div className={`${T.card} ${T.scroll}`}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={`${T.th} pl-4`}>Time</th>
                  <th className={T.th}>Event</th>
                  <th className={T.th}>Order</th>
                  <th className={T.th}>Carrier</th>
                  <th className={T.th}>Result</th>
                  <th className={T.th}>Latency</th>
                  <th className={T.th}>Attempts</th>
                  <th className={`${T.th} text-right pr-4`}>Actions</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {/* Row key includes the index because one order can post the same event more than once. */}
                {hooks.map((h, i) => (
                  <tr key={`${h.orderRef}-${h.event}-${i}`} className={T.row}>
                    <td className={`${T.tdLead} pl-4 font-mono text-[11px] whitespace-nowrap`}>{h.at}</td>
                    <td className={`${T.td} whitespace-nowrap font-semibold text-slate-800`}>shipment.{h.event}</td>
                    <td className={`${T.td} whitespace-nowrap`}>{h.orderRef}</td>
                    <td className={`${T.td} whitespace-nowrap`}>{carrierOf(h.carrier).name}</td>
                    <td className={T.td}>
                      <MetaChip meta={HOOK_META[h.result]} />
                    </td>
                    <td className={`${T.td} whitespace-nowrap`}>{fmtInt(h.latencyMs)} ms</td>
                    <td className={T.td}>{fmtInt(h.attempts)}</td>
                    <td className={`${T.tdTrail} pr-4`}>
                      <span className="inline-flex items-center gap-1.5">
                        <button onClick={() => setInspect(h)} className={rowBtn} title="Inspect payload">
                          <FileText className="w-3.5 h-3.5" /> Payload
                        </button>
                        <button onClick={() => replay(h)} className={rowBtn} title="Replay delivery">
                          <RefreshCw className="w-3.5 h-3.5" /> Replay
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------ modals */}
      {configuringCarrier && (
        <CarrierModal carrier={configuringCarrier} onClose={() => setConfiguring(null)} onSave={saveCarrier} showToast={showToast} />
      )}

      {ruleDraft && <RuleModal rule={ruleDraft} onClose={() => setRuleDraft(null)} onSave={saveRule} />}

      {labelFor && <WaybillModal row={labelFor} onClose={() => setLabelFor(null)} onPrint={(wb) => printLabel(labelFor, wb)} showToast={showToast} />}

      {manifestOpen && (
        <ManifestModal
          rows={sel.length ? selectedRows : rows}
          onClose={() => setManifestOpen(false)}
          onFile={fileManifest}
          onExport={exportManifest}
        />
      )}

      {testing && (
        <WebhookModal hooks={hooks} url={url} events={subscribed.length ? subscribed : ALL_EVENTS} onClose={() => setTesting(false)} onSend={sendTest} />
      )}

      {inspect && (
        <Dialog
          title={`Delivery attempt — shipment.${inspect.event}`}
          badge={<MetaChip meta={HOOK_META[inspect.result]} />}
          sub={`${carrierOf(inspect.carrier).name} posted this event for ${inspect.orderRef} at ${inspect.at}. The storefront answered in ${fmtInt(inspect.latencyMs)} ms after ${fmtInt(inspect.attempts)} attempt${inspect.attempts > 1 ? 's' : ''}.`}
          onClose={() => setInspect(null)}
          width="max-w-3xl"
        >
          <p className={microLabel}>Payload</p>
          <pre className="mt-2 bg-[#121B2F] text-[#E4E9F2] rounded-xl p-4 text-[11px] leading-relaxed overflow-x-auto max-h-[340px]">
            {HOOK_PAYLOAD(inspect.orderRef, inspect.event, inspect.carrier)}
          </pre>
          <div className="pt-4">
            <ModalFoot note="Replaying reuses the original event id, so the storefront de-duplicates it.">
              <CancelButton onClick={() => setInspect(null)} />
              <button onClick={() => replay(inspect)} className={T.solidBtn}>
                <RefreshCw className="w-4 h-4" /> Replay delivery
              </button>
            </ModalFoot>
          </div>
        </Dialog>
      )}

      {confirmToggle && (
        <Modal
          title={confirmToggle.next ? `Enable ${carrierOf(confirmToggle.key).name}?` : `Disable ${carrierOf(confirmToggle.key).name}?`}
          sub={
            confirmToggle.next
              ? 'The carrier becomes selectable at checkout and its tariff is published to the rate engine immediately.'
              : 'New carts stop seeing this carrier. Parcels already labelled keep tracking to delivery.'
          }
          onClose={() => setConfirmToggle(null)}
          width="max-w-lg"
        >
          <div className="space-y-3">
            <div className={plate}>
              <div className="px-4 py-3.5 space-y-2">
                <KV label="Shipments last 30d" value={fmtInt(carrierOf(confirmToggle.key).shipments30)} />
                <KV label="In-flight parcels" value={fmtInt(rows.filter((r) => r.carrier === confirmToggle.key && !['delivered'].includes(r.state)).length)} />
                <KV label="API status" value={API_META[carrierOf(confirmToggle.key).api].label} />
              </div>
            </div>
            {!confirmToggle.next && carrierOf(confirmToggle.key).api === 'disconnected' && (
              <p className="text-[11px] text-slate-500">Reconnect the credential from Configure before enabling, otherwise checkout quotes will fail closed.</p>
            )}
            <ModalFoot note={OPERATOR}>
              <CancelButton onClick={() => setConfirmToggle(null)} />
              <button
                onClick={applyToggle}
                className={`px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2 ${
                  confirmToggle.next ? 'bg-[#094777] hover:bg-[#07385e] text-white' : 'bg-[#BA1A1A] hover:bg-[#a11616] text-white'
                }`}
              >
                {confirmToggle.next ? <Check className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                {confirmToggle.next ? 'Enable carrier' : 'Disable carrier'}
              </button>
            </ModalFoot>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ tiny inline glyphs

function Calculator() {
  return (
    <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm border border-slate-400 text-[7px] font-extrabold leading-none text-slate-500">
      =
    </span>
  );
}

function CopyGlyph() {
  return (
    <span className="inline-flex items-center justify-center w-3.5 h-3.5 text-[9px] font-extrabold text-slate-500">
      <Boxes className="w-3.5 h-3.5" />
    </span>
  );
}
