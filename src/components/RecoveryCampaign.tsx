// "Create recovery campaign" wizard, swapped in wholesale by AbandonedCarts.tsx when its view flips
// to 'campaign'; it registers a pinned two-crumb trail through useCrumbs so the parent crumb cancels
// back to the report. Four steps edit one CampaignSpec (abandonedData.ts) while the right rail reprices
// the audience live via measure(); launching hands the spec and the qualifying session ids to the parent.
import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  Mail,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  X,
} from 'lucide-react';
import { Chip, Modal, PageHeader, T, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';
import { OPERATOR } from './operator';
import {
  COLLECTIONS,
  CampaignSpec,
  Cart,
  DEFAULT_SPEC,
  EXPIRIES,
  STAGE_KEYS,
  STAGE_META,
  Stage,
  TEMPLATES,
  campaignId,
  codeFor,
  fmtLkr2,
  incentiveLabel,
  measure,
} from './abandonedData';

interface Props {
  showToast: (msg: string) => void;
  carts: Cart[];
  initial: CampaignSpec | null;
  onCancel: () => void;
  onSaveDraft: (spec: CampaignSpec) => void;
  onLaunch: (spec: CampaignSpec, ids: string[]) => void;
}

// Merge tags offered under the subject/preheader fields in step 3.
const MERGE_TAGS = ['first_name', 'cart_items', 'cart_value', 'checkout_url', 'discount_code', 'hold_time_left'];

const DOT: Record<string, string> = { navy: 'bg-[#094777]', amber: 'bg-amber-500', rose: 'bg-rose-500', slate: 'bg-slate-400' };

// Delivery gateways for step 3; whatsapp stays locked until the Meta opt-in approval mock exists.
const CHANNELS: { key: 'email' | 'sms' | 'whatsapp'; title: string; body: string; icon: React.ReactNode; locked?: boolean }[] = [
  { key: 'email', title: 'Email Channel', body: 'SendGrid Enterprise SMTP', icon: <Mail className="w-4 h-4" /> },
  { key: 'sms', title: 'SMS Direct', body: 'Twilio Telco Priority Route', icon: <MessageSquare className="w-4 h-4" /> },
  { key: 'whatsapp', title: 'WhatsApp Business', body: 'Meta Cloud API (Opt-in)', icon: <Smartphone className="w-4 h-4" />, locked: true },
];

const INCENTIVES: { key: CampaignSpec['incentive']; title: string; body: string }[] = [
  { key: 'none', title: 'No Discount', body: 'Gentle reminder & 24h inventory hold only.' },
  { key: 'percent', title: 'Percentage Off', body: '10% deducted automatically at final screen.' },
  { key: 'fixed', title: 'Fixed Voucher', body: 'e.g., LKR 2,500 direct deduction voucher.' },
  { key: 'express', title: 'Free Express', body: 'Waive courier shipping fees across island.' },
];

// ------------------------------------------------------------------ shells

// Numbered step-card shell shared by all four wizard steps; 'aside' sits top-right (chips, reach counts).
function Step({ n, title, sub, aside, children }: { n: number; title: string; sub: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={T.pad}>
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
        <div className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#094777]/10 text-[#094777] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
            {String(n).padStart(2, '0')}
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">{sub}</p>
          </div>
        </div>
        {aside && <div className="shrink-0 text-right">{aside}</div>}
      </div>
      {children}
    </div>
  );
}

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className={T.microLabel}>
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="text-[10px] text-slate-400 mt-1.5 leading-snug">{hint}</p>}
    </label>
  );
}

function OptionCard({
  on,
  onClick,
  title,
  chip,
  chipTone,
  body,
  tags,
  radio,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  chip?: string;
  chipTone?: string;
  body: string;
  tags?: { icon: React.ReactNode; label: string }[];
  radio?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
        on ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`mt-0.5 flex items-center justify-center shrink-0 ${radio ? 'w-4 h-4 rounded-full' : 'w-4 h-4 rounded'} border ${
            on ? 'border-[#094777] bg-[#094777] text-white' : 'border-slate-300 bg-white text-transparent'
          }`}
        >
          {radio ? on && <span className="w-1.5 h-1.5 rounded-full bg-white" /> : <CheckCircle2 className="w-3 h-3" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 leading-snug">{title}</span>
            {chip && <span className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${chipTone}`}>{chip}</span>}
          </span>
          <span className="block text-[11px] text-slate-500 mt-1 leading-snug">{body}</span>
          {tags && (
            <span className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500">
              {tags.map((t) => (
                <span key={t.label} className="inline-flex items-center gap-1">
                  {t.icon}
                  {t.label}
                </span>
              ))}
            </span>
          )}
        </span>
      </div>
    </button>
  );
}

// Whole-LKR money field: non-digits are stripped on every keystroke, commas are display-only.
function MoneyInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 focus-within:border-[#094777]">
      <span className="text-[11px] font-bold text-slate-400">LKR</span>
      <input
        value={value.toLocaleString('en-US')}
        onChange={(e) => onChange(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
        className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-900 focus:outline-none"
      />
    </div>
  );
}

function TextInput({ value, onChange, mono }: { value: string; onChange: (v: string) => void; mono?: boolean }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] ${
        mono ? 'font-mono' : ''
      }`}
    />
  );
}

function Drop({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none px-3 py-2.5 pr-9 text-xs font-bold text-slate-800 border border-slate-200 rounded-xl bg-slate-50/60 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
}

// ------------------------------------------------------------------ wizard

export default function RecoveryCampaign({ showToast, carts, initial, onCancel, onSaveDraft, onLaunch }: Props) {
  // The whole wizard edits one spec; 'initial' resumes a saved draft when the parent hands one over.
  const [spec, setSpec] = useState<CampaignSpec>(initial ?? DEFAULT_SPEC);
  const [focus, setFocus] = useState<'subject' | 'preheader'>('subject');
  const [tab, setTab] = useState<'email' | 'sms'>('email');
  const [htmlOpen, setHtmlOpen] = useState(false);

  // Pinned crumb trail: Abandoned Carts -> this wizard; the first crumb cancels back to the report.
  useCrumbs([{ label: 'Abandoned Carts', onClick: onCancel }, { label: 'Create recovery campaign' }]);

  // ------------------------------------------------------------------ derived audience, preview material and launch gates

  const set = (patch: Partial<CampaignSpec>) => setSpec((p) => ({ ...p, ...patch }));
  // Audience rows and money projections reprice live on every keystroke via measure().
  const impact = useMemo(() => measure(carts, spec), [carts, spec]);
  // Campaign code is read off the name (CMP-2024-<season word>); draft cards and toasts key on it too.
  const id = campaignId(spec.name);
  const code = codeFor(spec);

  // The priciest qualifying session (in LKR) fronts the email/SMS mockups below.
  const featured = useMemo(() => impact.rows.reduce<Cart | null>((m, c) => (!m || c.value > m.value ? c : m), null), [impact.rows]);
  // Its most expensive line becomes the featured product card.
  const hero = featured ? featured.lines.reduce((m, l) => (l.unit > m.unit ? l : m), featured.lines[0]) : null;
  // Merge-tag demo name; 'Sarah' stands in while the audience filter matches no session.
  const firstName = (featured?.customer ?? 'Sarah').split(' ')[0];
  // Preview deal price in LKR: percent cuts the unit price, fixed subtracts the voucher (floored at zero).
  const heroDeal = hero ? (spec.incentive === 'percent' ? hero.unit - Math.round((hero.unit * spec.percent) / 100) : spec.incentive === 'fixed' ? Math.max(0, hero.unit - spec.fixed) : hero.unit) : 0;

  // Launch gates: each line here blocks sending while it holds; the first one is what the buttons toast.
  const errors: string[] = [];
  if (!spec.name.trim()) errors.push('Name the campaign before launching.');
  if (!spec.channels.email && !spec.channels.sms) errors.push('Select at least one delivery channel.');
  if (spec.steps.length === 0) errors.push('Add at least one sequence step.');
  if (impact.reach === 0) errors.push('No cart sessions match these criteria — widen the audience.');

  // SMS preview: first name, optional code, held LKR value and a resume link built from the session tail.
  const smsBody = `${firstName}, your Aéthos bag is reserved. ${code ? `Use ${code}. ` : ''}${fmtLkr2(featured?.value ?? 0).replace('.00', '')} held for 24h — aethos.store/r/${featured?.session.slice(-5) ?? 'sess'}`;

  const launch = () => {
    if (errors.length) {
      showToast(errors[0]);
      return;
    }
    onLaunch(spec, impact.rows.map((c) => c.id));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Create Recovery Campaign"
        sub="Configure automated and scheduled recovery sequences, incentive discounts, and audience targeting for abandoned cart sessions."
        actions={
          <>
            <button onClick={onCancel} className={T.ghostBtn}>
              Cancel
            </button>
            <button
              onClick={() => {
                // Drafts need only a name; the full launch gate stays reserved for sending.
                if (!spec.name.trim()) {
                  showToast('A campaign name is required before saving a draft.');
                  return;
                }
                onSaveDraft(spec);
              }}
              className={T.outlineBtn}
            >
              <Download className="w-3.5 h-3.5" />
              Save as Draft
            </button>
            <button onClick={launch} className={T.solidBtn}>
              <Send className="w-3.5 h-3.5" />
              Launch Recovery Campaign
            </button>
          </>
        }
      />

      <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {/* 01 ------------------------------------------------------------- */}
          <Step
            n={1}
            title="Campaign Basics & Trigger Sequence"
            sub="Specify operational trigger timing and baseline campaign cadence"
            aside={
              <Chip chip={spec.automated ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'} dot={spec.automated ? 'bg-emerald-500' : 'bg-slate-400'}>
                {spec.automated ? 'Active Logic' : 'Manual Batch'}
              </Chip>
            }
          >
            <Field label="Campaign Name" required>
              <div className="relative">
                <input
                  value={spec.name}
                  onChange={(e) => set({ name: e.target.value })}
                  className="w-full pl-3 pr-32 py-2.5 text-xs font-semibold text-slate-900 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                  placeholder="e.g. High-Intent Autumn Recovery"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 bg-slate-50 border border-slate-100 rounded px-2 py-1">ID: {id}</span>
              </div>
            </Field>

            <div className="mt-5">
              <p className={T.microLabel}>Campaign Execution Type</p>
              <div className="mt-2 grid sm:grid-cols-2 gap-3">
                <OptionCard
                  radio
                  on={spec.automated}
                  onClick={() => set({ automated: true })}
                  title="Automated Trigger (Dynamic)"
                  chip="Recommended"
                  chipTone="bg-[#094777] text-white"
                  body="Dispatches automatically when cart abandonment criteria are met at predefined milestone windows (1h, 12h, 24h)."
                  tags={[
                    { icon: <Bell className="w-3 h-3" />, label: 'Webhook-driven' },
                    { icon: <Clock className="w-3 h-3" />, label: 'Real-time' },
                  ]}
                />
                <OptionCard
                  radio
                  on={!spec.automated}
                  onClick={() => set({ automated: false })}
                  title="One-Time Blast (Segmented)"
                  chip="Manual Batch"
                  chipTone="bg-slate-100 text-slate-600"
                  body="Sends immediately or at a scheduled timestamp to a specific historical cohort of abandoned sessions."
                  tags={[
                    { icon: <Clock className="w-3 h-3" />, label: 'Scheduled' },
                    { icon: <Eye className="w-3 h-3" />, label: 'Cohort Snapshot' },
                  ]}
                />
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <p className={T.microLabel}>Multi-Step Sequence Timing</p>
                <button
                  onClick={() => {
                    // Anti-spam cap of five touches; a new step is timed 24h per position post-abandonment.
                    if (spec.steps.length >= 5) {
                      showToast('Sequencing is capped at 5 touches to respect the anti-spam guardrail.');
                      return;
                    }
                    set({
                      steps: [
                        ...spec.steps,
                        {
                          title: `Step ${spec.steps.length + 1}: Escalation`,
                          channels: 'email',
                          timing: `${(spec.steps.length + 1) * 24} hours post-abandonment`,
                          blurb: 'Final inventory release notice with stylist sign-off.',
                          tone: 'slate',
                        },
                      ],
                    });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Step {spec.steps.length + 1}
                </button>
              </div>
              <div className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {spec.steps.map((st, i) => (
                  <div key={`${st.title}-${i}`} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-start gap-2">
                        <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${DOT[st.tone]}`} />
                        <span className="text-[11px] font-bold text-slate-900 leading-snug">{st.title}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          value={st.channels}
                          onChange={(e) => set({ steps: spec.steps.map((s, j) => (j === i ? { ...s, channels: e.target.value as 'email' | 'both' } : s)) })}
                          className="text-[9px] font-bold text-slate-500 bg-transparent cursor-pointer focus:outline-none"
                          title="Channels used at this step"
                        >
                          <option value="both">Email &amp; SMS</option>
                          <option value="email">Email</option>
                        </select>
                        {/* Keep at least one step: the remove control hides on the only card. */}
                        {spec.steps.length > 1 && (
                          <button
                            onClick={() => set({ steps: spec.steps.filter((_, j) => j !== i) })}
                            className="p-0.5 rounded text-slate-300 hover:text-rose-500 cursor-pointer"
                            title={`Remove ${st.title}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      value={st.timing}
                      onChange={(e) => set({ steps: spec.steps.map((s, j) => (j === i ? { ...s, timing: e.target.value } : s)) })}
                      className="mt-2.5 w-full px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                    />
                    <p className="text-[10px] text-slate-500 mt-2 leading-snug">{st.blurb}</p>
                  </div>
                ))}
              </div>
            </div>
          </Step>

          {/* 02 ------------------------------------------------------------- */}
          <Step
            n={2}
            title="Target Audience & Cart Criteria"
            sub="Define minimum basket values, funnel depth, and cohort exclusivity"
            aside={
              <span className="text-[11px] text-slate-500">
                Cohort Reach: <b className="text-slate-900">{fmtInt(impact.reach)} Sessions</b>
              </span>
            }
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Minimum Cart Value Threshold" hint="Filters out micro-value baskets to preserve margin.">
                <MoneyInput value={spec.minValue} onChange={(n) => set({ minValue: n })} />
              </Field>
              <Field label="Customer VIP Tier Exclusivity" hint="Includes both registered accounts & guest checkouts with email.">
                <Drop
                  value={spec.tier}
                  onChange={(v) => set({ tier: v as CampaignSpec['tier'] })}
                  options={[
                    ['all', 'All Verified Customers & Registered Guests'],
                    ['vip', 'VIP Members Only (Tier 1 & 2)'],
                    ['standard', 'Standard Accounts Only'],
                  ]}
                />
              </Field>
            </div>

            <div className="mt-5">
              <p className={T.microLabel}>Funnel Stage Abandonment Targeting</p>
              <div className="mt-2 grid sm:grid-cols-3 gap-3">
                {STAGE_KEYS.map((k: Stage) => {
                  const meta = STAGE_META[k];
                  const on = spec.stages[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => set({ stages: { ...spec.stages, [k]: !on } })}
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                        on ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                          <CheckCircle2 className="w-3 h-3" />
                        </span>
                        <span className="text-[11px] font-bold text-slate-900 leading-snug">{meta.title}</span>
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-1.5 leading-snug">{meta.blurb}</span>
                      <span className="mt-2 block">
                        <span className={`inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded ${meta.tagChip}`}>{meta.tag}</span>
                      </span>
                      <span className="mt-2 block text-[10px] font-bold text-slate-400">
                        {carts.filter((c) => c.stage === k).length} carts at this stage
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 grid sm:grid-cols-2 gap-4">
              <Field label="Catalog / Collection Restrictions">
                <Drop
                  value={spec.collection}
                  onChange={(v) => set({ collection: v })}
                  options={[['all', 'Any Inventory Items (Sitewide)'], ...COLLECTIONS.map((c) => [c, c] as [string, string])]}
                />
              </Field>
              {/* Mirrors FATIGUE_DAYS: sessions touched inside the window are skipped while this stays on. */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold text-amber-800">7-Day Fatigue Suppression</p>
                  <p className="text-[10px] text-amber-700/90 mt-1 leading-snug">Skip users who received any recovery email in last 7 days</p>
                </div>
                <button
                  onClick={() => set({ fatigue: !spec.fatigue })}
                  className={`mt-0.5 w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${spec.fatigue ? 'bg-[#094777]' : 'bg-slate-300'}`}
                  title={spec.fatigue ? 'Disable fatigue suppression' : 'Enable fatigue suppression'}
                >
                  <span className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${spec.fatigue ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>
            </div>
          </Step>

          {/* 03 ------------------------------------------------------------- */}
          <Step
            n={3}
            title="Recovery Channels & Message Sequence"
            sub="Configure transactional gateways, subject copy, and dynamic personalizations"
            aside={<span className="text-[11px] text-slate-500 leading-snug">Template: v3.4.1 Luxury</span>}
          >
            <p className={T.microLabel}>Omnichannel Delivery Gateways</p>
            <div className="mt-2 grid sm:grid-cols-3 gap-3">
              {CHANNELS.map((ch) => {
                const on = spec.channels[ch.key];
                return (
                  <button
                    key={ch.key}
                    type="button"
                    onClick={() => {
                      // A locked gateway refuses a fresh enable; switching one that is already on stays allowed.
                      if (ch.locked && !on) {
                        showToast('WhatsApp Business requires a Meta opt-in approval before it can carry recovery traffic.');
                        return;
                      }
                      set({ channels: { ...spec.channels, [ch.key]: !on } });
                    }}
                    className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                      on ? 'border-[#094777] bg-[#094777]/[0.04] ring-2 ring-[#094777]/15' : ch.locked ? 'border-slate-200 bg-slate-50/70 opacity-70' : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="flex items-start gap-2 min-w-0">
                        <span className="text-slate-400 mt-0.5 shrink-0">{ch.icon}</span>
                        <span className="min-w-0">
                          <span className="block text-[11px] font-bold text-slate-900">{ch.title}</span>
                          <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug">{ch.body}</span>
                        </span>
                      </span>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                        <CheckCircle2 className="w-3 h-3" />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              <Field label="Master Layout Template">
                <Drop value={spec.template} onChange={(v) => set({ template: v })} options={TEMPLATES.map((t) => [t, t] as [string, string])} />
              </Field>
            </div>

            <div className="mt-5 grid gap-4">
              <Field label="Email Subject Line">
                <div>
                  <input
                    value={spec.subject}
                    onFocus={() => setFocus('subject')}
                    onClick={() => setFocus('subject')}
                    onChange={(e) => set({ subject: e.target.value })}
                    className="w-full px-3 py-2.5 text-xs text-slate-900 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1 text-right">{spec.subject.length} characters</p>
                </div>
              </Field>
              <Field label="Preheader Text (Snippet Preview)">
                <div>
                  <input
                    value={spec.preheader}
                    onFocus={() => setFocus('preheader')}
                    onClick={() => setFocus('preheader')}
                    onChange={(e) => set({ preheader: e.target.value })}
                    className="w-full px-3 py-2.5 text-xs text-slate-900 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1 text-right">{spec.preheader.length} characters</p>
                </div>
              </Field>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <p className={T.microLabel}>Click to inject dynamic merge tag · target: {focus === 'subject' ? 'Subject Line' : 'Preheader'}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {MERGE_TAGS.map((t) => {
                  // discount_code needs an issued code; hold_time_left is greyed until an incentive is chosen.
                  const disabled = (t === 'discount_code' && !code) || (t === 'hold_time_left' && spec.incentive === 'none');
                  return (
                    <button
                      key={t}
                      onClick={() => {
                        if (disabled) {
                          showToast(`{{${t}}} is unavailable until an incentive or hold is configured.`);
                          return;
                        }
                        const key = focus;
                        // The tag is appended to whichever field last held focus.
                        set({ [key]: `${spec[key]}{{${t}}}` } as Partial<CampaignSpec>);
                        showToast(`{{${t}}} injected into the ${key === 'subject' ? 'subject line' : 'preheader'}.`);
                      }}
                      className={`px-2 py-1 rounded-md border text-[10px] font-mono cursor-pointer transition-colors ${
                        disabled ? 'border-slate-200 bg-white text-slate-300' : 'border-[#094777]/25 bg-white text-[#094777] hover:bg-[#094777]/5'
                      }`}
                    >
                      {`{{${t}}}`}
                    </button>
                  );
                })}
              </div>
            </div>
          </Step>

          {/* 04 ------------------------------------------------------------- */}
          <Step
            n={4}
            title="Incentive & Discount Configuration"
            sub="Offer conversion nudges while safeguarding product brand equity"
            aside={<span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200">10% Margin Safeguard</span>}
          >
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {INCENTIVES.map((inc) => (
                <OptionCard
                  key={inc.key}
                  radio
                  on={spec.incentive === inc.key}
                  onClick={() => set({ incentive: inc.key })}
                  title={inc.title}
                  body={inc.body}
                />
              ))}
            </div>

            {/* The percentage slider walks 5..25 in five-point steps; shown only for that incentive kind. */}
            {spec.incentive === 'percent' && (
              <div className="mt-4">
                <Field label="Discount Percentage">
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={5}
                      max={25}
                      step={5}
                      value={spec.percent}
                      onChange={(e) => set({ percent: Number(e.target.value) })}
                      className="flex-1 accent-[#094777] cursor-pointer"
                    />
                    <span className="text-xs font-extrabold text-slate-900 w-12 text-right">{spec.percent}%</span>
                  </div>
                </Field>
              </div>
            )}
            {spec.incentive === 'fixed' && (
              <div className="mt-4">
                <Field label="Voucher Face Value">
                  <MoneyInput value={spec.fixed} onChange={(n) => set({ fixed: n })} />
                </Field>
              </div>
            )}

            <div className="mt-5 grid sm:grid-cols-3 gap-4">
              <Field label="Code Mechanism">
                <Drop
                  value={spec.codeMode}
                  onChange={(v) => set({ codeMode: v as CampaignSpec['codeMode'] })}
                  options={[
                    ['token', 'Auto Single-Use Token'],
                    ['static', 'Static Shared Code'],
                    ['none', 'No Code Issued'],
                  ]}
                />
                <p className="text-[10px] text-slate-400 mt-1.5">
                  Prefix: <b className="font-mono text-slate-600">{code ?? '—'}</b>
                </p>
              </Field>
              <Field label="Voucher Expiry Limit">
                <Drop value={spec.expiry} onChange={(v) => set({ expiry: v })} options={EXPIRIES.map((e) => [e, e] as [string, string])} />
              </Field>
              <Field label="Min Order Spend Requirement">
                <MoneyInput value={spec.minSpend} onChange={(n) => set({ minSpend: n })} />
              </Field>
            </div>
          </Step>
        </div>

        {/* right rail ----------------------------------------------------- */}
        <div className="space-y-4 xl:sticky xl:top-4">
          {/* ------------------------------------------------------------------ live audience impact; money in LKR, rate as a fraction */}
          <div className={T.card}>
            <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 leading-snug">Audience Impact Est.</h3>
              <Chip chip="bg-emerald-50 text-emerald-700" dot="bg-emerald-500">
                Real-Time Sync
              </Chip>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className={T.label}>Target Reach</p>
                  <p className="text-xl font-extrabold text-slate-900 mt-1 leading-none">{fmtInt(impact.reach)}</p>
                  <p className="text-[10px] text-slate-500 mt-1.5">of {fmtInt(carts.length)} total carts</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <p className={T.label}>At-Risk Pipeline</p>
                  <p className="text-[11px] font-bold text-slate-500 mt-0.5">LKR</p>
                  <p className="text-base font-extrabold text-slate-900 leading-none mt-0.5">{fmtInt(impact.pipeline)}</p>
                  <p className="text-[10px] text-slate-500 mt-1.5">High-intent filtered</p>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-slate-500">Projected Recovery Rate</span>
                  <span className="font-extrabold text-emerald-600">
                    {(impact.rate * 100).toFixed(1)}% (~{fmtInt(impact.orders)} orders)
                  </span>
                </div>
                {/* Gauge stretches the 3%-42% rate range across the bar by x250. */}
                <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, impact.rate * 250)}%` }} />
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className={T.label}>Projected Revenue Saved</p>
                  <p className="text-base font-extrabold text-emerald-700 mt-1">~{fmtLkr2(impact.saved).replace('.00', '')}</p>
                </div>
                <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Modelled on {spec.steps.length} {spec.steps.length === 1 ? 'touch' : 'touches'} · {incentiveLabel(spec)} · {spec.automated ? 'webhook triggered' : 'manual batch'}.
              </p>
            </div>
          </div>

          {/* ------------------------------------------------------------------ email/SMS live preview, rendered from the featured session */}
          <div className={T.card}>
            <div className="p-4 border-b border-slate-100">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 leading-snug flex items-center gap-2">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                  Email &amp; SMS Live Mockup
                </h3>
                <span className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                  {(['email', 'sms'] as const).map((k) => (
                    <button
                      key={k}
                      onClick={() => setTab(k)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize cursor-pointer ${tab === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
                    >
                      {k === 'email' ? 'Email' : 'SMS'}
                    </button>
                  ))}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-[11px]">
                <span className="text-slate-500">
                  Recipient: <b className="text-slate-800 font-semibold">{featured?.email ?? 'sarah.j@example.com'}</b>
                </span>
                <button onClick={() => setHtmlOpen(true)} className="font-bold text-[#094777] hover:underline cursor-pointer text-right">
                  Preview Full HTML
                </button>
              </div>
            </div>
            <div className="p-4">
              {tab === 'email' ? (
                <EmailMock spec={spec} code={code} hero={hero} heroDeal={heroDeal} firstName={firstName} value={featured?.value ?? 0} />
              ) : (
                <div className="rounded-2xl bg-slate-100 p-4 space-y-2">
                  {/* GSM segments count 160 characters each. */}
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 text-center">Twilio · {smsBody.length} chars · {Math.ceil(smsBody.length / 160)} segment(s)</p>
                  <div className="ml-6 rounded-2xl rounded-bl-sm bg-[#094777] text-white text-[11px] leading-snug px-3.5 py-2.5 shadow-sm">{smsBody}</div>
                  <div className="mr-6 rounded-2xl rounded-br-sm bg-white text-slate-700 text-[11px] px-3.5 py-2 shadow-sm">Reply STOP to opt out</div>
                </div>
              )}
            </div>
          </div>

          {/* ------------------------------------------------------------------ compliance guardrails; throttle text follows the fatigue switch */}
          <div className={T.card}>
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 leading-snug flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                Compliance &amp; Deliverability Guardrails
              </h3>
            </div>
            <ul className="p-4 space-y-3">
              {[
                ['Anti-Spam Throttling', `Max 1 sequence per customer every ${spec.fatigue ? '7 days' : '5 days'} (strictly enforced).`],
                ['Opt-out Footers', 'Universal 1-click unsubscribe included on transactional SMTP.'],
                ['Inventory Reservation', 'Automated warehouse SKU hold locked for 24h window.'],
              ].map(([t, b]) => (
                <li key={t} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <span className="text-[11px] text-slate-600 leading-snug">
                    <b className="text-slate-900">{t}:</b> {b}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* ------------------------------------------------------------------ ready-to-broadcast panel; launch hits the same error gate */}
          <div className="rounded-2xl bg-[#0d1b2a] text-white p-4 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ready to Broadcast
              </span>
              <span className="text-[10px] font-bold text-white/60">{fmtInt(impact.reach)} Dispatches</span>
            </div>
            <p className="text-[11px] text-white/70 mt-2 leading-snug">
              Launching initiates the automated {spec.steps.length}-step sequence for qualified cart sessions over {fmtLkr2(spec.minValue).replace('.00', '')}.
            </p>
            <button
              onClick={launch}
              className="mt-3 w-full px-3 py-2.5 bg-[#094777] hover:bg-[#0b5a97] rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Launch Campaign ({fmtInt(impact.reach)} Sessions)
            </button>
            <button
              onClick={() => showToast(`Test dispatch queued to ${OPERATOR.email} · ${id} step 1 preview.`)}
              disabled={!spec.channels.email}
              title={spec.channels.email ? `Preview this recovery copy to the signed-in operator (${OPERATOR.email}).` : 'Turn on the email channel to preview a dispatch.'}
              className={`mt-2 w-full px-3 py-2.5 bg-white/5 border border-white/15 rounded-xl text-[11px] font-bold flex items-center justify-center gap-2 transition-colors ${
                spec.channels.email ? 'hover:bg-white/10 text-white cursor-pointer' : 'text-white/40 cursor-not-allowed'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Send Test to {OPERATOR.email}
            </button>
            {errors.length > 0 && <p className="mt-2 text-[10px] font-bold text-amber-300 leading-snug">{errors[0]}</p>}
          </div>
        </div>
      </div>

      {htmlOpen && (
        <Modal
          title="Rendered Recovery Email"
          sub={`${spec.template} · delivered through SendGrid Enterprise SMTP with a 1-click unsubscribe footer.`}
          onClose={() => setHtmlOpen(false)}
          width="max-w-2xl"
        >
          {/* Merge tags resolve to the featured first name for this static preview. */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500">
                From <b className="text-slate-800">reservations@aethos.store</b>
              </span>
              <span className="text-slate-500">
                To <b className="text-slate-800">{featured?.email ?? 'sarah.j@example.com'}</b>
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900">{spec.subject.replace(/{{\w+}}/g, firstName)}</p>
            <p className="text-[11px] text-slate-500">{spec.preheader.replace(/{{\w+}}/g, firstName)}</p>
          </div>
          <div className="mt-4">
            <EmailMock spec={spec} code={code} hero={hero} heroDeal={heroDeal} firstName={firstName} value={featured?.value ?? 0} />
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">Merge tags resolved against session {featured?.session ?? '—'}.</span>
            <button onClick={() => setHtmlOpen(false)} className={T.solidBtn}>
              Close Preview
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ mockup

// Rendered recovery email preview: hero line with struck LKR price and deal price, code strip, resume CTA.
function EmailMock({ spec, code, hero, heroDeal, firstName, value }: { spec: CampaignSpec; code: string | null; hero: { name: string; variant: string; unit: number; img: string } | null; heroDeal: number; firstName: string; value: number }) {
  return (
    <div className="rounded-2xl overflow-hidden border border-[#094777]/30 bg-gradient-to-b from-[#0b2436] to-[#07161f] text-white">
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10">
        <span className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.18em]">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-400" />
          AÉTHOS
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wider text-white/50">VIP Reservation</span>
      </div>
      <div className="px-4 py-4 space-y-3">
        <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-amber-300">Reserved for {firstName}</p>
        <p className="text-[13px] font-bold leading-snug">Your curated pieces are being held for the next 24 hours.</p>
        {hero ? (
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 flex items-center gap-3">
            <img src={hero.img} alt={hero.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold truncate">{hero.name}</p>
              <p className="text-[10px] text-white/60 truncate">{hero.variant}</p>
              <p className="text-[10px] mt-1 flex items-center gap-2">
                <span className="text-white/45 line-through">{fmtLkr2(hero.unit).replace('.00', '')}</span>
                <span className="font-extrabold text-emerald-300">{fmtLkr2(heroDeal).replace('.00', '')}</span>
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-white/60">No qualifying session matches these criteria yet.</p>
        )}
        {code && (
          <div className="rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-[10px] font-bold text-amber-200 text-center">
            Code {code} applied at checkout
          </div>
        )}
        <div className="rounded-xl bg-[#094777] px-3 py-2.5 text-center text-[11px] font-bold flex items-center justify-center gap-2">
          Resume Your Checkout
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
        <p className="text-[9px] text-white/45 text-center leading-snug">
          {fmtLkr2(value).replace('.00', '')} bag value · {spec.incentive === 'express' ? 'courier fees waived · ' : ''}Complimentary insurance &amp; express doorstep delivery included.
        </p>
      </div>
    </div>
  );
}
