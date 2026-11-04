// Notifications & Inquiries screen: the GROWTH > Notifications entry of the admin console.
// It pairs an inbound customer-email triage queue with the outbound gateway dispatch log on one page, so an
// operator can read a complaint and immediately see whether the automated receipt for it actually delivered.
// Every record comes from notificationsData (no backend); resolves, escalations, replies and retries are
// mocked into local state and confirmed through the shell's toast. Popups all use the shared Modal shell.
// A third view authors the copy those dispatches ship with — one editable template per event, from templatesData,
// whose statuses, versions and audit rows are written by the signed-in operator rather than invented per render.
import React, { useEffect, useSyncExternalStore, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  Flag,
  History,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Stethoscope,
  Truck,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  CancelButton,
  Chip,
  CopyButton,
  EmptyRow,
  FilterPill,
  Kpi,
  KV,
  Modal,
  ModalFoot,
  PageHeader,
  Pager,
  Popover,
  Select,
  T,
  fmtInt,
} from './ui';
import {
  ASSIGNEES,
  CHANNELS,
  DELIVERY_STATES,
  INQUIRY_STATES,
  INQUIRY_TYPES,
  NOTIF_KPIS,
  SKU_REF,
  STREAM_INTERVALS,
  TIERS,
  TRACKING_EVENTS,
  ackLine,
  deliveryOf,
  initialInquiries,
  initialLogs,
  rel,
  reSendable,
  slaLeft,
  stateOf,
  typeOf,
  type DispatchLog,
  type Inquiry,
  type ThreadEntry,
  type TierKey,
} from './notificationsData';
import { initialSkus } from './inventoryData';
import { initialOrders } from './ordersData';
import { ACTOR, OPERATOR } from './operator';
import {
  COMPLIANCE,
  STATUS_META,
  agoLabel,
  commitEdit,
  complianceBlock,
  countByStatus,
  defaultCopy,
  initialTemplates,
  markStatus,
  publishBlocker,
  renderBody,
  senderIdentity,
  stampLabel,
  SUBSCRIBED_EVENTS,
  unknownTokens,
  variablesFor,
  type EmailTemplate,
  type TemplateStatus,
} from './templatesData';
// The alert store the header bell also reads. `stateOf` is already taken by the inquiry taxonomy above.
import {
  ALERT_KINDS,
  SEVERITY,
  acknowledgeAlert,
  alertAgo,
  firedStamp,
  criticalCount,
  getAlerts,
  kindOf,
  markAlertRead,
  markAllAlertsRead,
  openAlerts,
  raiseHardBounceAlert,
  reopenAlert,
  resolveAlert,
  stateOf as alertStateOf,
  subscribeAlerts,
  type AlertAction,
  type AlertKind,
  type AlertState,
  type OpsAlert,
} from './alertsData';

// ------------------------------------------------------------------ props and local tokens

interface NotificationsProps {
  /** Shell toast; every mocked write confirms through it. */
  showToast: (m: string) => void;
  /** Hands an order id to the shell, which routes to Orders and focuses that record. */
  onOpenOrder: (id: string) => void;
  onOpenUsers: () => void;
  onOpenInventory: () => void;
  onOpenShipping: () => void;
  /** Jumps to another screen by sidebar name; an id is only consumed by the screens that focus records. */
  onOpenNav: (nav: string, id?: string) => void;
  /** Alert id clicked in the header bell. Opens the alerts tab on that row, then clears through the callback. */
  focusAlert: string | null;
  onFocusAlertHandled: () => void;
}

// Monogram disc behind an inquirer's initials; the tier chooses the colour so VIP rank reads at a glance.
const mono = (tier: TierKey) => `${TIERS[tier].dot} text-white`;

// Small square icon button used in the ticket header (forward, escalate).
const iconBtn =
  'p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#094777] hover:border-[#094777]/40 hover:bg-[#094777]/5 cursor-pointer transition-colors';

// Clickable reference pill (order id, SKU, courier) sitting under an inquiry card.
const refPill =
  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-bold text-slate-600 hover:bg-[#094777]/10 hover:text-[#094777] cursor-pointer transition-colors';

// ------------------------------------------------------------------ queue tabs

/** The views offered by the masthead tab row. `failures` reuses the log table with the status locked; `templates` replaces it with the copy author; `alerts` replaces it with the queue the header bell reads. */
type TabKey = 'all' | 'inquiries' | 'logs' | 'failures' | 'templates' | 'alerts';

const TABS: { key: TabKey; label: string; tone?: 'rose' }[] = [
  { key: 'all', label: 'All Logs & Inquiries' },
  { key: 'inquiries', label: 'Email Inquiries' },
  { key: 'logs', label: 'System Dispatch Logs' },
  { key: 'failures', label: 'Failure Alerts', tone: 'rose' },
  { key: 'alerts', label: 'Operations Alerts', tone: 'rose' },
  { key: 'templates', label: 'Email Templates' },
];

// ------------------------------------------------------------------ small pieces

/** Initials disc for a customer, built from the first two words of their name. */
function Monogram({ name, tier }: { name: string; tier: TierKey }) {
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  return (
    <span className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold ${mono(tier)}`}>
      {initials}
    </span>
  );
}

/** One line of a ticket thread: customer/agent bubbles are white, internal notes are amber-tinted. */
function Bubble({ e }: { e: ThreadEntry }) {
  return (
    <div className={`rounded-xl border p-3 ${e.internal ? 'bg-orange-50/70 border-orange-200/80' : 'bg-slate-50/80 border-slate-200/80'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[11px] font-bold text-slate-800">
          {e.internal ? `Internal Note (${e.author})` : e.author}
        </span>
        <span className="text-[10px] text-slate-400 shrink-0">{e.at}</span>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-600 mt-1.5 italic">"{e.body.replace(/^"|"$/g, '')}"</p>
      {!e.internal && <span className="block text-[9px] text-slate-400 mt-1.5 uppercase tracking-wider font-bold">{e.via}</span>}
    </div>
  );
}

/** A card in the triage queue: identity row, subject, quoted opening, reference pills and the SLA/triage state. */
function InquiryCard({
  q,
  on,
  onSelect,
  onOpenOrder,
  onOpenSku,
}: {
  q: Inquiry;
  on: boolean;
  onSelect: () => void;
  onOpenOrder: (id: string) => void;
  onOpenSku: (sku: string) => void;
}) {
  const state = stateOf(q.state);
  const sla = slaLeft(q.slaMin);
  return (
    <div
      onClick={onSelect}
      className={`${T.card} p-4 cursor-pointer transition-colors ${on ? 'border-[#094777]/50 ring-2 ring-[#094777]/15' : 'hover:border-slate-300'}`}
    >
      <div className="flex items-start gap-3">
        <Monogram name={q.name} tier={q.tier} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-900">{q.name}</span>
            <Chip chip={`${TIERS[q.tier].chip} text-[9px] px-1.5 py-0.5`}>{TIERS[q.tier].label}</Chip>
            <span className="text-[10px] text-slate-400 truncate">{q.email}</span>
          </div>
          <div className="flex items-start justify-between gap-3 mt-1.5">
            <p className="text-[11.5px] font-semibold text-slate-800 leading-snug">{q.subject}</p>
            {/* The clock chip replaces the state chip while a ticket is still inside its SLA budget. */}
            {sla ? (
              <span className={`shrink-0 text-[9px] font-extrabold uppercase tracking-wider ${q.slaMin! < 60 ? 'text-rose-600' : 'text-[#f49320]'}`}>
                SLA: {sla}
              </span>
            ) : (
              <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-slate-400">{rel(q.ageMin)}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 italic mt-1 truncate">{q.opening}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            {q.orderId && (
              <span
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOpenOrder(q.orderId!);
                }}
                className={refPill}
                title="Open this order in Orders"
              >
                {q.orderId}
                <ArrowUpRight className="w-2.5 h-2.5" />
              </span>
            )}
            {q.sku && (
              <span
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOpenSku(q.sku!);
                }}
                className={refPill}
                title="View stock for this SKU"
              >
                SKU: {q.sku}
              </span>
            )}
            <Chip chip={`${typeOf(q.type).chip} text-[9px] px-1.5 py-0.5`}>{typeOf(q.type).label}</Chip>
            <span className={`ml-auto flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-wider ${state.key === 'resolved' || state.key === 'answered' ? 'text-emerald-700' : 'text-slate-700'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${state.dot}`} />
              {q.assignee && state.key === 'progress' ? `ASSIGNED: ${q.assignee.toUpperCase()}` : state.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ reply composer

/** Two-mode composer under the thread: a customer reply or an internal note, both appended to local state. */
function Composer({ mode, onMode, onSend }: { mode: 'reply' | 'note'; onMode: (m: 'reply' | 'note') => void; onSend: (body: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="shrink-0 border-t border-slate-100 pt-3">
      <div className="flex items-center gap-1.5 mb-2">
        {(['reply', 'note'] as const).map((m) => (
          <button
            key={m}
            onClick={() => onMode(m)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
              mode === m ? 'bg-[#094777] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {m === 'reply' ? 'Reply to customer' : 'Internal note'}
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder={mode === 'reply' ? 'Write the reply that goes out to the customer…' : 'Leave a note only staff can see…'}
        className="w-full px-3 py-2.5 text-[11px] border border-slate-200 rounded-xl bg-white resize-none focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
      />
      <div className="flex items-center justify-between gap-3 mt-2">
        <span className="text-[10px] text-slate-400">
          {mode === 'reply' ? 'Sends from concierge@aethos.com and starts the reply SLA.' : 'Never leaves the console. Visible to operators only.'}
        </span>
        <button
          onClick={() => {
            if (!text.trim()) return;
            onSend(text.trim());
            setText('');
          }}
          disabled={!text.trim()}
          className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          <Send className="w-3.5 h-3.5" />
          {mode === 'reply' ? 'Send Reply' : 'Save Note'}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ modals

/** Confirm the resolution of a ticket: the customer notification it queues is named so the write feels real. */
function ResolveModal({ q, onClose, onConfirm }: { q: Inquiry; onClose: () => void; onConfirm: (notify: boolean) => void }) {
  const [notify, setNotify] = useState(true);
  return (
    <Modal title="Mark ticket resolved" sub={`${q.ref} · ${q.name} — ${q.subject}`} onClose={onClose} width="max-w-lg">
      <p className="text-[11px] text-slate-600 leading-relaxed">
        Closing the ticket removes it from the priority queue and stops its SLA clock.
      </p>
      <label className="mt-3 flex items-start gap-2.5 cursor-pointer">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 accent-[#094777]" />
        <span className="text-[11px] text-slate-600">
          Send the closure receipt to <b className="text-slate-800">{q.email}</b>
          <span className="block text-[10px] text-slate-400">Dispatched through the transactional SMTP gateway within 60 seconds.</span>
        </span>
      </label>
      <ModalFoot note={notify ? 'A receipt transmission will be logged.' : 'No customer contact will be sent.'}>
        <CancelButton onClick={onClose} />
        <button onClick={() => onConfirm(notify)} className={T.solidBtn}>
          <CheckCircle2 className="w-3.5 h-3.5" />
          Mark Resolved
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Escalation dialog: priority, owner and the reason that gets written into the thread as an internal note. */
function EscalateModal({ q, assignee, onClose, onConfirm }: { q: Inquiry; assignee: string; onClose: () => void; onConfirm: (owner: string, reason: string) => void }) {
  const [owner, setOwner] = useState(assignee);
  const [reason, setReason] = useState('');
  return (
    <Modal title="Escalate inquiry" sub={`${q.ref} · pulls the ticket to the front of the priority queue`} onClose={onClose} width="max-w-lg">
      <div className="space-y-3.5 text-xs">
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Reassign to</span>
          <select value={owner} onChange={(e) => setOwner(e.target.value)} className={`${T.select} mt-1.5 w-full`}>
            {ASSIGNEES.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">
            Reason for escalation <span className="text-rose-500">*</span>
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="VIP gifting deadline missed — replacement batch required before the weekend."
            className="w-full mt-1.5 px-3 py-2.5 text-[11px] border border-slate-200 rounded-xl bg-white resize-none focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
          />
          <span className="block text-[10px] text-slate-400 mt-1">Saved as an internal note on the ticket thread.</span>
        </label>
      </div>
      <ModalFoot note={`Current owner: ${q.assignee ?? 'Unassigned'}`}>
        <CancelButton onClick={onClose} />
        <button
          onClick={() => onConfirm(owner, reason.trim() || 'Escalated without a stated reason.')}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
        >
          <Flag className="w-3.5 h-3.5" />
          Escalate
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Forward the thread to another inbox, optionally with a covering note. */
function ForwardModal({ q, onClose, onConfirm }: { q: Inquiry; onClose: () => void; onConfirm: (to: string) => void }) {
  const [to, setTo] = useState('kyoto-warehouse@aethos.com');
  const valid = /.+@.+\..+/.test(to);
  return (
    <Modal title="Forward thread" sub={`${q.ref} — sends the full customer thread, internal notes excluded`} onClose={onClose} width="max-w-md">
      <label className="block text-xs">
        <span className="text-[11px] font-bold text-slate-700">
          Forward to <span className="text-rose-500">*</span>
        </span>
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className={`${T.input} mt-1.5 pl-3`}
          placeholder="name@aethos.com"
        />
        <span className="block text-[10px] text-slate-400 mt-1">
          {valid ? 'The thread will be attached as a forwarded transcript.' : 'Enter a complete email address.'}
        </span>
      </label>
      <ModalFoot note="Forwarding does not change the ticket state.">
        <CancelButton onClick={onClose} />
        <button onClick={() => onConfirm(to)} disabled={!valid} className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}>
          <Mail className="w-3.5 h-3.5" />
          Forward
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Full transmission record: gateway response, payload, and the retry timeline that produced the state. */
function LogDetailModal({ l, onClose, onRetry, showToast }: { l: DispatchLog; onClose: () => void; onRetry: () => void; showToast: (m: string) => void }) {
  const state = deliveryOf(l.state);
  return (
    <Modal title={l.event} sub={`${l.recipient} — ${l.destination}`} onClose={onClose} width="max-w-2xl">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Chip chip={state.chip} dot={state.dot}>
            {state.label(l)}
          </Chip>
          <Chip chip={CHANNELS[l.channel].chip}>{CHANNELS[l.channel].label}</Chip>
          <span className="text-[11px] text-slate-500">{l.route}</span>
          <span className="ml-auto flex items-center gap-2">
            <CopyButton text={l.msgId} what="Message id" showToast={showToast} />
            <span className="font-mono text-[10px] text-slate-500">{l.msgId}</span>
          </span>
        </div>

        {/* A 5xx rejection is a fact about the address, so the operator is told before wasting an attempt. */}
        {l.permanent && l.state !== 'delivered' && (
          <p className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200/80 text-[11px] text-rose-700">
            <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            Hard bounce · the receiving server permanently rejects this address. A re-queue is attempted and rejected again, after which the queue halts.
          </p>
        )}

        <div className={`${T.card} divide-y divide-slate-100 text-[11px]`}>
          {(
            [
              ['Gateway', l.gateway],
              ['Subject', l.subject],
              ['Gateway response', l.diagnostic],
              ['Retry budget', `${l.retries} of ${l.maxRetries} attempts used · ${l.slaNote}`],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="px-3.5 py-2.5 flex items-start justify-between gap-4">
              <span className={T.label}>{k}</span>
              <span className="font-semibold text-slate-800 text-right">{v}</span>
            </div>
          ))}
        </div>

        <section>
          <p className={T.microLabel}>Retry timeline</p>
          <ol className="mt-2 space-y-2">
            {l.attempts.map((a, i) => (
              <li key={`${a.at}-${i}`} className="flex items-start gap-3">
                <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${a.ok ? 'bg-emerald-600' : 'bg-rose-500'}`} />
                <span className="font-mono text-[10px] text-slate-500 w-14 shrink-0 pt-0.5">{a.at}</span>
                <span className="text-[11px] text-slate-600">{a.outcome}</span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <p className={T.microLabel}>Request payload</p>
          <pre className="mt-2 p-3 rounded-xl bg-slate-900 text-slate-100 text-[10.5px] leading-relaxed overflow-x-auto font-mono">{l.payload}</pre>
        </section>
      </div>
      <ModalFoot note={l.state === 'retrying' ? 'An attempt is in flight — the gateway answers on the next beat.' : 'Payload is shown as the gateway received it.'}>
        <CancelButton onClick={onClose} label="Close" />
        <button
          onClick={onRetry}
          disabled={!reSendable(l)}
          className={`${T.outlineBtn} disabled:opacity-40 disabled:cursor-not-allowed disabled:text-slate-400 disabled:border-slate-200 hover:disabled:bg-white`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry now
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Bulk retry confirmation, listing exactly which transmissions are about to be re-queued and which cannot recover. */
function RetryAllModal({ failed, onClose, onConfirm }: { failed: DispatchLog[]; onClose: () => void; onConfirm: () => void }) {
  const halted = failed.filter((l) => l.permanent).length;
  return (
    <Modal title="Retry all failed transmissions" sub={`${failed.length} halted queues will be released back to their gateways`} onClose={onClose} width="max-w-lg">
      {halted > 0 && (
        <p className="flex items-start gap-2 mb-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200/80 text-[11px] text-rose-700">
          <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          {halted} of these {failed.length} are 5xx hard bounces. The gateway will reject them again and re-halt the queue.
        </p>
      )}
      <ul className="space-y-2 text-[11px]">
        {failed.map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <span>
              <b className="block text-slate-800">{l.event}</b>
              <span className="text-slate-500">{l.recipient}</span>
            </span>
            <span className="text-right shrink-0">
              <span className="block text-rose-600 font-semibold">{l.diagnostic.split(':')[0]}</span>
              {l.permanent && <span className="block text-[10px] font-bold text-rose-500 uppercase tracking-wider mt-0.5">Hard bounce</span>}
            </span>
          </li>
        ))}
      </ul>
      <ModalFoot note="Each retry spends one attempt from the row's budget and is logged in its timeline.">
        <CancelButton onClick={onClose} />
        <button onClick={onConfirm} className={T.solidBtn}>
          <RefreshCw className="w-3.5 h-3.5" />
          Retry {failed.length} transmissions
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Stock card for a SKU referenced by an inquiry, resolved against the live inventory rows where possible. */
function SkuModal({ sku, onClose, onOpenInventory, onOpenUsers }: { sku: string; onClose: () => void; onOpenInventory: () => void; onOpenUsers: () => void }) {
  // Real inventory record when the console stocks this SKU; the notification-side stub otherwise.
  const stocked = initialSkus().find((s) => s.sku === sku);
  const ref = SKU_REF[sku];
  const name = stocked?.name ?? ref?.name ?? sku;
  const variant = stocked?.variant ?? ref?.variant ?? 'Standard variant';
  const available = stocked?.available ?? ref?.available ?? 0;
  const reorder = stocked?.reorderPoint ?? ref?.reorderPoint ?? 0;
  const low = available <= reorder;
  return (
    <Modal title={name} sub={`${sku} — ${variant}`} onClose={onClose} width="max-w-md">
      <div className={`${T.card} divide-y divide-slate-100 text-xs`}>
        {[
          ['Sellable units', fmtInt(available)],
          ['Reorder point', fmtInt(reorder)],
          ['Storage node', stocked?.node ?? ref?.node ?? 'Kyoto Atelier'],
          ['Bin', stocked?.bin ?? '—'],
        ].map(([k, v]) => (
          <div key={k} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className={T.label}>{k}</span>
            <span className="font-bold text-slate-800">{v}</span>
          </div>
        ))}
      </div>
      <p className={`mt-3 text-[11px] font-semibold ${low ? 'text-rose-600' : 'text-emerald-700'}`}>
        {low ? 'Below the reorder point — restock before promising a replacement batch.' : 'Healthy cover for a same-week replacement dispatch.'}
      </p>
      <ModalFoot note={stocked ? 'Read from the live inventory ledger.' : 'Catalogue stub — this SKU is not stocked yet.'}>
        <CancelButton onClick={onClose} label="Close" />
        <button onClick={onOpenUsers} className={T.ghostBtn}>
          <MessageSquare className="w-3.5 h-3.5" />
          Contact customer
        </button>
        <button onClick={onOpenInventory} className={T.solidBtn}>
          <ExternalLink className="w-3.5 h-3.5" />
          Open in Inventory
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** Courier scan history for a shipment referenced by a defect ticket. */
function TrackingModal({ code, onClose, onOpenShipping }: { code: string; onClose: () => void; onOpenShipping: () => void }) {
  return (
    <Modal title="Courier tracking" sub={`${code} — scans pulled from the carrier webhook`} onClose={onClose} width="max-w-lg">
      <ol className="relative border-l border-slate-200 ml-1.5 space-y-4">
        {TRACKING_EVENTS.map((e) => (
          <li key={e.at} className="pl-4">
            <span className={`absolute -left-[5px] mt-1 w-2.5 h-2.5 rounded-full ${e.done ? 'bg-[#094777]' : 'bg-slate-300'}`} />
            <p className="text-[11px] font-bold text-slate-800">{e.place}</p>
            <p className="text-[10px] text-slate-500">{e.status}</p>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">{e.at}</p>
          </li>
        ))}
      </ol>
      <ModalFoot note="The label-created scan is still open, so the parcel has no signed-for exception.">
        <CancelButton onClick={onClose} label="Close" />
        <button onClick={onOpenShipping} className={T.solidBtn}>
          <Truck className="w-3.5 h-3.5" />
          Open in Shipping
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ email templates

/** One sentence on what the row's compliance class means for the customer, drawn from the compliance record. */
const complianceNote = (t: EmailTemplate): string =>
  t.compliance === 'transactional'
    ? 'Transactional send · it goes out even to a customer who switched promotional alerts off, and it carries no unsubscribe link.'
    : t.compliance === 'internal'
    ? 'Desk alert · never delivered to a customer mailbox, so no unsubscribe or marketing rule applies to it.'
    : 'Promotional send · an unsubscribe link is mandatory below the copy, and the relay appends it rather than the author.';

/** The resolved send, rendered against the sample payload the templates module ships with. */
function TemplatePreview({ t, subject, body }: { t: EmailTemplate; subject: string; body: string }) {
  const sender = senderIdentity();
  const rSubject = renderBody(subject, t.event);
  const rBody = renderBody(body, t.event);
  const footer = complianceBlock(t);
  return (
    <div className="space-y-3">
      <div className={`${T.card} px-3.5 py-3 space-y-2 text-xs`}>
        <p className={T.microLabel}>Delivery identity</p>
        <KV label="From" value={`${sender.fromName} <${sender.fromEmail}>`} />
        <KV label="Reply-To" value={sender.replyTo} />
        <KV label="Rides" value={t.channel} />
        <KV
          label="Unsubscribe link"
          value={COMPLIANCE[t.compliance].needsUnsubscribe ? 'Required · appended by the relay' : 'Not carried on this send'}
          tone={COMPLIANCE[t.compliance].needsUnsubscribe ? 'text-amber-800' : 'text-slate-500'}
        />
        <p className="text-[10px] text-slate-400 leading-snug">
          Read from the sender record on Settings › SMTP. The relay host, port and credentials are configured there, not here.
        </p>
      </div>

      {/* The send as the customer receives it: subject band, body, then the block the relay adds under the fold. */}
      <div className={`${T.card} overflow-hidden`}>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <p className={T.label}>Subject as the buyer sees it</p>
          <p className="text-[12.5px] font-bold text-slate-900 mt-1 leading-snug">{rSubject.text}</p>
        </div>
        <pre className="px-4 py-3.5 text-[11.5px] leading-relaxed text-slate-700 whitespace-pre-wrap font-sans">{rBody.text}</pre>
        <div className="px-4 py-3 border-t border-dashed border-slate-200 bg-slate-50/60">
          <p className={T.label}>Appended below the copy · not editable here</p>
          <pre className="mt-1 text-[10.5px] leading-relaxed text-slate-500 whitespace-pre-wrap font-sans">{footer.text}</pre>
        </div>
      </div>

      <div className={`${T.card} overflow-hidden`}>
        <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center gap-2">
          <History className="w-3.5 h-3.5 text-slate-400" />
          <p className={T.microLabel}>Version history</p>
          <span className="ml-auto text-[10px] text-slate-400">{fmtInt(t.versions.length)} audit rows</span>
        </div>
        <ol className="divide-y divide-slate-100">
          {t.versions.map((vr) => (
            <li key={vr.id}>
              <p className="text-[11px] font-bold text-slate-800">{vr.note}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {vr.by} • {stampLabel(vr.at)} • {agoLabel(vr.at)}
              </p>
            </li>
          ))}
        </ol>
        <p className="px-3.5 py-2.5 text-[10px] text-slate-400 bg-slate-50/60 border-t border-slate-100 leading-snug">
          The console records who changed what and when. The shipped copy is the only archived text, so a restore reverts to the default rather than to an
          earlier edit.
        </p>
      </div>
    </div>
  );
}

/**
 * Confirmation gate for the two actions that can cost an operator real work: reverting authored copy, and holding
 * back a send customers are currently receiving. Both say what is lost before anything is written.
 */
function TemplateConfirmModal({
  kind,
  t,
  lost,
  onClose,
  onConfirm,
}: {
  kind: 'restore' | 'pause';
  t: EmailTemplate;
  /** What the editor currently holds that the restore would throw away, already named by the editor. */
  lost: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const restoring = kind === 'restore';
  return (
    <Modal
      title={restoring ? 'Restore the shipped copy' : 'Pause this send'}
      sub={restoring ? `${t.eventLabel} · ${t.event}` : `${t.eventLabel} · held back until an operator publishes it again`}
      onClose={onClose}
      width="max-w-lg"
    >
      <ul className="space-y-2.5 text-[11px] text-slate-600 leading-relaxed">
        {restoring ? (
          <>
            <li className="flex gap-2">
              <Undo2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-500" />
              <span>
                This drops <b className="text-slate-800">{lost}</b> in the editor and puts the copy the console shipped in its place. It is not a save: nothing
                reaches the relay until you press Save changes.
              </span>
            </li>
            <li className="flex gap-2">
              <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>The version history is not rewritten, and the copy you are discarding is not archived anywhere in this console.</span>
            </li>
            {t.status === 'live' && (
              <li className="flex gap-2">
                <Eye className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#094777]" />
                <span>This row is <b className="text-slate-800">live</b>, so the copy currently saved is what customers are receiving while you decide.</span>
              </li>
            )}
          </>
        ) : (
          <>
            <li className="flex gap-2">
              <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-500" />
              <span>{t.holdWarning}</span>
            </li>
            <li className="flex gap-2">
              <Undo2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
              <span>The copy stays exactly as it is; only the row status changes, and any message already queued on the relay is not recalled.</span>
            </li>
          </>
        )}
      </ul>
      <ModalFoot note={restoring ? 'Restoring edits the editor only — Save changes is what commits it.' : 'Publishing the row again reverses this at once.'}>
        <CancelButton onClick={onClose} label="Keep as is" />
        <button
          onClick={onConfirm}
          className={
            restoring
              ? 'px-4 py-2 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2'
              : 'px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2'
          }
        >
          {restoring ? <RotateCcw className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
          {restoring ? 'Restore shipped copy' : 'Pause sending'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** The authoring dialog: editable copy on the left, the resolved send on the right, both off one row. */
function TemplateEditorModal({
  t,
  onClose,
  onPatch,
  showToast,
}: {
  t: EmailTemplate;
  onClose: () => void;
  onPatch: (next: EmailTemplate) => void;
  showToast: (m: string) => void;
}) {
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const [varsOpen, setVarsOpen] = useState(false);
  const [confirming, setConfirming] = useState<null | 'restore' | 'pause'>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const dirty = subject !== t.subject || body !== t.body;
  const vars = variablesFor(t.event);
  // Named for the restore confirmation, so the dialog can say exactly what it is about to throw away.
  const lost =
    subject !== t.subject && body !== t.body
      ? 'the subject and body edits'
      : subject !== t.subject
      ? 'the subject edit'
      : body !== t.body
      ? 'the body edit'
      : 'the copy saved on the row';
  // Tokens the event does not define: the relay has no value for them, so the customer would read the braces.
  const stray = Array.from(new Set(unknownTokens(`${subject}\n${body}`, t.event)));
  const atDefault = subject === t.defaultSubject && body === t.defaultBody;
  const blocker = publishBlocker(t, dirty);

  /** Drops a token in at the caret instead of appending it, so the operator keeps control of placement. */
  const insert = (token: string) => {
    const el = bodyRef.current;
    setVarsOpen(false);
    if (!el) {
      setBody((b) => `${b}${token}`);
      return;
    }
    const from = el.selectionStart;
    const to = el.selectionEnd;
    setBody(`${body.slice(0, from)}${token}${body.slice(to)}`);
    // Re-focus after the value lands, with the caret sitting just past the token that was inserted.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from + token.length, from + token.length);
    });
  };

  const save = () => {
    if (!dirty) return;
    const next = commitEdit(t, { subject, body });
    onPatch(next);
    showToast(`${t.eventLabel} template saved · version ${next.versions.length} written to the audit trail as ${ACTOR}.`);
  };

  const discard = () => {
    setSubject(t.subject);
    setBody(t.body);
    showToast(`${t.eventLabel} edits discarded · the editor is back on the copy the relay sends.`);
  };

  const restore = () => {
    const d = defaultCopy(t);
    setSubject(d.subject);
    setBody(d.body);
    setConfirming(null);
    showToast(`${t.eventLabel} reverted to the shipped copy in the editor · nothing saved until you press Save changes.`);
  };

  const setStatus = (status: TemplateStatus) => {
    const next = markStatus(t, status);
    onPatch(next);
    setConfirming(null);
    showToast(
      status === 'live'
        ? `${t.eventLabel} published · the relay sends the saved copy from the next ${t.event} event.`
        : `${t.eventLabel} held back · ${t.event} emails stop until an operator publishes the row again.`,
    );
  };

  return (
    <>
      <Modal title={`${t.eventLabel} template`} sub={`${t.event} · ${t.audience}`} onClose={onClose} width="max-w-5xl">
        {/* Authoring and preview side by side, so the operator never has to save first to see what a token resolves to. */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Chip chip={`${STATUS_META[t.status].chip} text-[10px] px-2 py-0.5`} dot={STATUS_META[t.status].dot}>
                {STATUS_META[t.status].label}
              </Chip>
              <Chip chip={`${COMPLIANCE[t.compliance].chip} text-[10px] px-2 py-0.5`} dot={COMPLIANCE[t.compliance].dot}>
                {COMPLIANCE[t.compliance].label}
              </Chip>
              {t.status === 'live' ? (
                <button
                  onClick={() => setConfirming('pause')}
                  className={`${T.ghostBtn} ml-auto text-rose-600 border-rose-200 hover:bg-rose-50`}
                  title="Stop this event's email going out to customers"
                >
                  <Ban className="w-3 h-3" />
                  Pause sending
                </button>
              ) : (
                <button
                  onClick={() => setStatus('live')}
                  disabled={!!blocker}
                  title={blocker ?? `Send the saved copy on the next ${t.eventLabel.toLowerCase()} event`}
                  className={`${T.ghostBtn} ml-auto text-emerald-700 border-emerald-200 hover:bg-emerald-50 disabled:text-slate-400 disabled:border-slate-200 disabled:opacity-60 disabled:cursor-not-allowed`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Publish
                </button>
              )}
            </div>
            <p className="text-[10.5px] text-slate-500 leading-snug">{complianceNote(t)}</p>

            <label className="block">
              <span className="text-[11px] font-bold text-slate-700">Subject line</span>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={`${T.input} mt-1.5 pl-3`}
                placeholder="Order {{order_id}} confirmed — thank you"
              />
            </label>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-bold text-slate-700">Body copy</span>
                <Popover
                  open={varsOpen}
                  onToggle={() => setVarsOpen((o) => !o)}
                  title={`Variables for ${t.eventLabel}`}
                  width="w-80"
                  button={
                    <>
                      <Plus className="w-3 h-3" />
                      Insert variable
                      <ChevronDown className="w-3 h-3" />
                    </>
                  }
                >
                  <p className="text-[10px] text-slate-400 leading-snug">
                    Only the fields this event carries. Each one drops in at the caret in the body.
                  </p>
                  {/* Capped so a long event list scrolls inside the drop panel instead of pushing the modal body. */}
                  <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                    {vars.map((x) => (
                      <button
                        key={x.token}
                        onClick={() => insert(x.token)}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer"
                        title={x.source}
                      >
                        <span className="block font-mono text-[10.5px] font-bold text-[#094777]">{x.token}</span>
                        <span className="block text-[10px] text-slate-500">
                          {x.label} • {x.source}
                        </span>
                      </button>
                    ))}
                  </div>
                </Popover>
              </div>
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={16}
                className="w-full px-3 py-2.5 text-[11px] leading-relaxed border border-slate-200 rounded-xl bg-white resize-y font-mono focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
              />
              {stray.length > 0 && (
                <p className="flex items-start gap-2 mt-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[10.5px] text-amber-800 leading-snug">
                  <Ban className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    <b className="font-mono">{stray.join(', ')}</b> {stray.length === 1 ? 'is' : 'are'} not part of the {t.eventLabel} event, so the relay has no
                    value for {stray.length === 1 ? 'it' : 'them'} and the customer would read the braces as typed.
                  </span>
                </p>
              )}
            </div>
          </section>

          <section>
            <TemplatePreview t={t} subject={subject} body={body} />
          </section>
        </div>

        <ModalFoot
          note={
            dirty
              ? 'Unsaved edits sit in the editor only — the relay still sends the copy already saved on the row.'
              : 'The editor matches the copy the relay sends, so there is nothing to commit.'
          }
        >
          <CancelButton onClick={onClose} label="Close" />
          <button
            onClick={() => setConfirming('restore')}
            disabled={atDefault}
            title={atDefault ? 'The editor already shows the copy the console shipped' : 'Throw away the editor text and load the shipped copy'}
            className={`${T.ghostBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore default copy
          </button>
          {dirty && (
            <button onClick={discard} className={T.ghostBtn} title="Put the editor back to the copy saved on the row">
              <Undo2 className="w-3.5 h-3.5" />
              Discard
            </button>
          )}
          <button
            onClick={save}
            disabled={!dirty}
            title={dirty ? 'Stamp the row with your operator identity and append a version' : 'No changes to save'}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Save className="w-3.5 h-3.5" />
            Save changes
          </button>
        </ModalFoot>
      </Modal>

      {confirming && (
        <TemplateConfirmModal
          kind={confirming}
          t={t}
          lost={lost}
          onClose={() => setConfirming(null)}
          onConfirm={confirming === 'restore' ? restore : () => setStatus('draft')}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ operations alerts
/**
 * The queue the top-navigation bell reads. Both surfaces subscribe to the same store in alertsData, so a row
 * acknowledged here stops counting toward the dot up there, and a bell click lands on this tab.
 * Rows arrive as props rather than being seeded here: the point of the module is that one array answers both
 * surfaces, and every sentence in it is derived from the records of the screen an alert points at.
 */
function AlertsPanel({
  alerts,
  showToast,
  onOpenNav,
  focusAlert,
  onFocusHandled,
  onJumpInquiry,
  onJumpFailures,
}: {
  alerts: OpsAlert[];
  showToast: (m: string) => void;
  /** Jumps to another screen by sidebar name, handing over a record id where the target consumes one. */
  onOpenNav: (nav: string, id?: string) => void;
  /** Alert id handed over by the bell; opens that row once, then reports itself handled. */
  focusAlert: string | null;
  onFocusHandled: () => void;
  onJumpInquiry: (id: string) => void;
  onJumpFailures: () => void;
}) {
  const [aText, setAText] = useState('');
  const [aKind, setAKind] = useState<'all' | AlertKind>('all');
  const [aState, setAState] = useState<'all' | AlertState>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  // A bell click arrives while the tab is still on 'all', so this effect is what actually opens the row.
  useEffect(() => {
    if (!focusAlert) return;
    setOpenId(focusAlert);
    onFocusHandled();
  }, [focusAlert, onFocusHandled]);

  const counts = {
    open: alerts.filter((a) => a.state === 'open').length,
    acknowledged: alerts.filter((a) => a.state === 'acknowledged').length,
    resolved: alerts.filter((a) => a.state === 'resolved').length,
  };
  const criticalOpen = criticalCount(alerts);
  const unread = alerts.filter((a) => !a.read).length;

  const shown = useMemo(() => {
    // State outranks severity outranks age: an untouched critical sits above an acknowledged one.
    const STATE_RANK: Record<AlertState, number> = { open: 0, acknowledged: 1, resolved: 2 };
    const q = aText.trim().toLowerCase();
    return alerts
      .filter((a) => {
        if (aKind !== 'all' && a.kind !== aKind) return false;
        if (aState !== 'all' && a.state !== aState) return false;
        if (!q) return true;
        return [a.title, a.detail, a.refLabel, a.source, a.nav].join(' ').toLowerCase().includes(q);
      })
      .sort(
        (x, y) =>
          STATE_RANK[x.state] - STATE_RANK[y.state] ||
          SEVERITY[x.severity].rank - SEVERITY[y.severity].rank ||
          x.firedMinAgo - y.firedMinAgo
      );
  }, [alerts, aKind, aState, aText]);

  /** Take ownership without closing it; the row stays in the queue with the operator's name on the trace. */
  const ack = (a: OpsAlert) => {
    acknowledgeAlert(a.id);
    showToast(`${a.title} acknowledged · filed under ${OPERATOR.name}.`);
  };

  const resolve = (a: OpsAlert) => {
    resolveAlert(a.id, note);
    showToast(`${a.title} resolved · reason filed on the alert trace.`);
    setNote('');
    setOpenId(null);
  };

  const reopen = (a: OpsAlert) => {
    reopenAlert(a.id);
    showToast(`${a.title} re-opened; it counts toward the alert badge again.`);
  };

  /** Reference jump: a Notifications-owned record moves within this screen, everything else leaves via the shell. */
  const jump = (a: OpsAlert) => {
    markAlertRead(a.id);
    if (a.nav === 'Notifications') {
      if (a.kind === 'inquiry' && a.refId) onJumpInquiry(a.refId);
      else onJumpFailures();
      setOpenId(null);
      return;
    }
    onOpenNav(a.nav, a.refId);
  };

  // The live row behind the open dialog, so its trace grows the moment an action is taken inside it.
  const open = alerts.find((a) => a.id === openId) ?? null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Operations Alerts</h3>
          <p className="text-[11px] text-slate-500 mt-0.5 max-w-2xl">
            The queue the header bell draws from: stock thresholds, payment exceptions, halted gateway dispatches and
            concierge SLA budget. Each row is raised by the monitor that watches the records on the screen it points
            at, so the figures quoted here are the ones that screen shows.
          </p>
        </div>
        <Chip
          chip={criticalOpen ? 'bg-rose-100 text-rose-700 border border-rose-200/80' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'}
          dot={criticalOpen ? 'bg-rose-600' : 'bg-emerald-500'}
        >
          {criticalOpen ? `${criticalOpen} critical open` : 'No critical alerts open'}
        </Chip>
      </div>

      <div className={T.card}>
        <div className="p-4 flex flex-col lg:flex-row lg:items-center gap-3 border-b border-slate-100">
          <div className="relative lg:w-[300px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={aText}
              onChange={(e) => setAText(e.target.value)}
              placeholder="Filter by alert, record reference or trigger"
              className={T.input}
            />
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <FilterPill label="All states" count={alerts.length} on={aState === 'all'} onClick={() => setAState('all')} />
            <FilterPill label="Open" count={counts.open} on={aState === 'open'} onClick={() => setAState('open')} tone="rose" />
            <FilterPill label="Acknowledged" count={counts.acknowledged} on={aState === 'acknowledged'} onClick={() => setAState('acknowledged')} />
            <FilterPill label="Resolved" count={counts.resolved} on={aState === 'resolved'} onClick={() => setAState('resolved')} />
          </span>
          <span className="lg:ml-auto flex items-center gap-2">
            <Select label="" value={aKind} onChange={(v) => setAKind(v as 'all' | AlertKind)}>
              <option value="all">All triggers</option>
              {ALERT_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </Select>
            <button
              onClick={() => {
                const n = markAllAlertsRead();
                showToast(n > 0 ? `${n} alert${n === 1 ? '' : 's'} marked as read.` : 'Every alert was already read.');
              }}
              disabled={unread === 0}
              title={unread === 0 ? 'Nothing in the queue is unread' : 'Mark every queued alert as read'}
              className={`${T.ghostBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              Mark all read
            </button>
          </span>
        </div>

        <div className={T.scroll}>
          <table className={T.table}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={`px-4 py-3 text-left ${T.headRow}`}>Severity</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Alert</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Points at</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Triggered</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>State</th>
                <th className={`px-4 py-3 text-right ${T.headRow}`}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {shown.length === 0 ? (
                <EmptyRow
                  colSpan={6}
                  title="No alert matches these filters."
                  hint="Every trigger in this bucket may already be resolved, or the search excludes the row you want."
                  onReset={() => {
                    setAText('');
                    setAKind('all');
                    setAState('all');
                  }}
                />
              ) : (
                shown.map((a) => {
                  const sev = SEVERITY[a.severity];
                  const st = alertStateOf(a.state);
                  const kind = kindOf(a.kind);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => {
                        setOpenId(a.id);
                        markAlertRead(a.id);
                      }}
                      className={`${T.row} cursor-pointer ${a.read ? '' : 'bg-[#094777]/[0.03]'}`}
                    >
                      <td className="px-4 py-3.5 align-middle">
                        <Chip chip={sev.chip} dot={sev.dot}>
                          {sev.label}
                        </Chip>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-bold text-slate-800">{a.title}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5 max-w-[440px]">{a.detail}</p>
                        <span className="inline-flex items-center gap-1 mt-1.5 text-[9px] font-bold uppercase tracking-wide text-slate-400">
                          <span className={`w-1.5 h-1.5 rounded-full ${kind.dot}`} />
                          {kind.label}
                        </span>
                      </td>
                      <td className={T.td}>
                        <span
                          role="link"
                          tabIndex={0}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            jump(a);
                          }}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') {
                              ev.stopPropagation();
                              jump(a);
                            }
                          }}
                          title={`Open ${a.nav} on ${a.refLabel}`}
                          className={`${refPill} font-mono`}
                        >
                          {a.refLabel}
                          <ArrowUpRight className="w-2.5 h-2.5" />
                        </span>
                        <p className="text-[9px] text-slate-400 mt-1">{a.nav}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-semibold text-slate-700">{alertAgo(a.firedMinAgo)}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{firedStamp(a.firedMinAgo)}</p>
                      </td>
                      <td className={T.td}>
                        <Chip chip={st.chip} dot={st.dot}>
                          {st.label}
                        </Chip>
                        {a.trace.length > 0 && (
                          <p className="text-[9px] text-slate-400 mt-1 max-w-[170px]">
                            {a.trace[a.trace.length - 1].by} · {a.trace[a.trace.length - 1].at}
                          </p>
                        )}
                      </td>
                      <td className={T.tdTrail} onClick={(ev) => ev.stopPropagation()}>
                        <span className="flex items-center justify-end gap-1.5">
                          {a.state === 'open' && (
                            <button onClick={() => ack(a)} className={T.ghostBtn} title="Take this on without closing it">
                              <Flag className="w-3 h-3" />
                              Acknowledge
                            </button>
                          )}
                          {a.state !== 'resolved' && (
                            <button
                              onClick={() => {
                                setOpenId(a.id);
                                markAlertRead(a.id);
                              }}
                              className={T.outlineBtn}
                              title="Open the alert and file the reason it is being closed"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Resolve
                            </button>
                          )}
                          {a.state === 'resolved' && (
                            <button onClick={() => reopen(a)} className={T.ghostBtn} title="Send it back to the queue">
                              <RotateCcw className="w-3 h-3" />
                              Re-open
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={T.foot}>
          <p className={T.footText}>
            Showing {shown.length} of {alerts.length} alerts · {counts.open} open, {counts.acknowledged} acknowledged,{' '}
            {counts.resolved} resolved · the bell badge counts the {openAlerts(alerts).length} unresolved
          </p>
        </div>
      </div>

      {open && (
        <AlertDetailModal
          a={open}
          note={note}
          setNote={setNote}
          onClose={() => setOpenId(null)}
          onAck={() => ack(open)}
          onResolve={() => resolve(open)}
          onReopen={() => {
            reopen(open);
            setOpenId(null);
          }}
          onJump={() => jump(open)}
        />
      )}
    </section>
  );
}

/** One line of the operator trace: who moved the alert, when, and the sentence they filed with it. */
function TraceLine({ e }: { e: AlertAction }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[#094777] shrink-0" />
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-slate-800">
          {e.by} <span className="font-normal text-slate-400">· {e.at}</span>
        </p>
        <p className="text-[11px] text-slate-600 mt-0.5">{e.note}</p>
      </div>
    </li>
  );
}

/**
 * The alert's whole record: what fired it, the sentence it carries, who has touched it, and which actions remain.
 * Resolving needs a reason, so that button stays disabled while the note is blank and its title says why.
 */
function AlertDetailModal({
  a,
  note,
  setNote,
  onClose,
  onAck,
  onResolve,
  onReopen,
  onJump,
}: {
  a: OpsAlert;
  note: string;
  setNote: (v: string) => void;
  onClose: () => void;
  onAck: () => void;
  onResolve: () => void;
  onReopen: () => void;
  onJump: () => void;
}) {
  const sev = SEVERITY[a.severity];
  const st = alertStateOf(a.state);
  const kind = kindOf(a.kind);
  const reason = note.trim();
  return (
    <Modal title={a.title} sub={`${kind.label} · raised by ${a.source}`} width="max-w-2xl" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Chip chip={sev.chip} dot={sev.dot}>
            {sev.label}
          </Chip>
          <Chip chip={st.chip} dot={st.dot}>
            {st.label}
          </Chip>
          <span className="ml-auto text-[10px] text-slate-400">
            {alertAgo(a.firedMinAgo)} · {firedStamp(a.firedMinAgo)}
          </span>
        </div>

        <p className="text-xs text-slate-700 leading-relaxed">{a.detail}</p>

        <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3.5">
          <KV label="Owning screen" value={a.nav} />
          <KV label="Record" value={a.refLabel} mono />
          <KV label="Trigger" value={a.source} />
          <KV label="Bell badge" value={a.read ? 'Row already read' : 'Still unread'} />
        </div>

        <div>
          <p className={T.microLabel}>Operator trace</p>
          {a.trace.length === 0 ? (
            <p className="text-[11px] text-slate-500 mt-1.5">
              Nobody has acted on this alert yet. Acknowledging or resolving it writes the first line here.
            </p>
          ) : (
            <ul className="space-y-2.5 mt-2">
              {a.trace.map((e, i) => (
                <TraceLine key={`${e.at}-${i}`} e={e} />
              ))}
            </ul>
          )}
        </div>

        {a.state !== 'resolved' && (
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5">
            <label className={T.label} htmlFor={`alert-note-${a.id}`}>
              Reason for resolving
            </label>
            <textarea
              id={`alert-note-${a.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="What was done, or why the trigger is being closed without action"
              className={`${T.input} mt-1.5 resize-y`}
            />
            <p className="text-[10px] text-slate-500 mt-1.5">
              Closing an alert does not change the record behind it
              {a.kind === 'inventory'
                ? ' - restocking the SKU clears the condition, and a fresh dip under the margin raises the alert again.'
                : '.'}
            </p>
          </div>
        )}

        <ModalFoot note={<span>Signed work is filed under {ACTOR}</span>}>
          <button onClick={onJump} className={T.ghostBtn} title={`Open ${a.nav} on ${a.refLabel}`}>
            <ExternalLink className="w-3.5 h-3.5" />
            Open {a.nav}
          </button>
          {a.state === 'open' && (
            <button onClick={onAck} className={T.outlineBtn} title="Keep it in the queue, marked as yours">
              <Flag className="w-3.5 h-3.5" />
              Acknowledge
            </button>
          )}
          {a.state === 'resolved' && (
            <button onClick={onReopen} className={T.outlineBtn} title="Send it back to the queue">
              <RotateCcw className="w-3.5 h-3.5" />
              Re-open
            </button>
          )}
          {a.state !== 'resolved' && (
            <button
              onClick={onResolve}
              disabled={reason === ''}
              title={reason === '' ? 'Write the reason before closing the alert' : 'Close the alert and file this reason'}
              className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Resolve alert
            </button>
          )}
        </ModalFoot>
      </div>
    </Modal>
  );
}

/** The per-event template list: search, live/draft pills, and one row per event the console sends mail for. */
function TemplatesPanel({
  templates,
  onPatch,
  showToast,
}: {
  templates: EmailTemplate[];
  onPatch: (next: EmailTemplate) => void;
  showToast: (m: string) => void;
}) {
  const [tText, setTText] = useState('');
  const [tStatus, setTStatus] = useState<'all' | TemplateStatus>('all');
  const [editingId, setEditingId] = useState<string | null>(null);

  const shown = useMemo(
    () =>
      templates.filter((t) => {
        if (tStatus !== 'all' && t.status !== tStatus) return false;
        const q = tText.trim().toLowerCase();
        if (!q) return true;
        return [t.eventLabel, t.event, t.subject, t.audience, t.updatedBy].join(' ').toLowerCase().includes(q);
      }),
    [templates, tStatus, tText],
  );

  // Re-read the row from state so the dialog shows the committed copy, and its new audit row, straight after a save.
  const editing = templates.find((t) => t.id === editingId) ?? null;
  const drafts = countByStatus(templates, 'draft');

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Email Templates</h3>
          <p className="text-[11px] text-slate-500 mt-0.5 max-w-2xl">
            One editable template per event, with the variables the relay substitutes at send time. Keys are dotted identifiers, the form Settings › SMTP
            subscribes its events in — <span className="font-mono text-slate-600">{SUBSCRIBED_EVENTS.join(', ')}</span> — and
            <span className="font-mono text-slate-600"> shipment.dispatched</span> is carried here verbatim, so the two screens never invent a second name
            for one event. The rest of that list posts to the inventory webhook's URL rather than a mailbox, so it has no template to edit.
          </p>
        </div>
        <Chip chip="bg-slate-100 text-slate-700 border border-slate-200/80" dot={drafts ? 'bg-[#f49320]' : 'bg-emerald-500'}>
          {drafts ? `${drafts} draft${drafts > 1 ? 's' : ''} held back` : 'Every template live'}
        </Chip>
      </div>

      <div className={`${T.card}`}>
        <div className="p-4 flex flex-col lg:flex-row lg:items-center gap-3 border-b border-slate-100">
          <div className="relative lg:w-[300px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={tText} onChange={(e) => setTText(e.target.value)} placeholder="Filter by event, subject or last editor" className={T.input} />
          </div>
          <span className="flex flex-wrap items-center gap-2">
            <FilterPill label="All templates" count={templates.length} on={tStatus === 'all'} onClick={() => setTStatus('all')} />
            <FilterPill label="Live" count={countByStatus(templates, 'live')} on={tStatus === 'live'} onClick={() => setTStatus('live')} />
            <FilterPill label="Draft" count={drafts} on={tStatus === 'draft'} onClick={() => setTStatus('draft')} />
          </span>
          <span className="lg:ml-auto text-[10px] text-slate-400 leading-snug max-w-[220px]">
            Drafts send nothing. A live row sends the copy saved on it, never what is sitting unsaved in the editor.
          </span>
        </div>

        <div className={T.scroll}>
          <table className={T.table}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={`px-4 py-3 text-left ${T.headRow}`}>Event</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Subject &amp; audience</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Send status</th>
                <th className={`px-3 py-3 text-left ${T.headRow}`}>Last edited</th>
                <th className={`px-4 py-3 text-right ${T.headRow}`}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {shown.length === 0 ? (
                <EmptyRow
                  colSpan={5}
                  title="No template matches these filters."
                  hint="Clear the search, or set the status pill back to All templates."
                  onReset={() => {
                    setTText('');
                    setTStatus('all');
                  }}
                />
              ) : (
                shown.map((t) => {
                  const status = STATUS_META[t.status];
                  return (
                    <tr key={t.id} className={`${T.row} cursor-pointer`} onClick={() => setEditingId(t.id)}>
                      <td className="px-4 py-3.5 align-middle">
                        <p className="text-xs font-bold text-slate-800">{t.eventLabel}</p>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">{t.event}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-semibold text-slate-700 max-w-[300px] truncate">{t.subject}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{t.audience}</p>
                      </td>
                      <td className={T.td}>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Chip chip={status.chip} dot={status.dot}>
                            {status.label}
                          </Chip>
                          <Chip chip={`${COMPLIANCE[t.compliance].chip} text-[10px] px-1.5 py-0.5`}>{COMPLIANCE[t.compliance].label}</Chip>
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1">{t.channel}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-semibold text-slate-700">{t.updatedBy}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {agoLabel(t.updatedAt)} • {stampLabel(t.updatedAt)}
                        </p>
                      </td>
                      <td className={T.tdTrail} onClick={(ev) => ev.stopPropagation()}>
                        <button onClick={() => setEditingId(t.id)} className={T.ghostBtn} title="Edit the copy and preview it with sample values">
                          <Eye className="w-3 h-3" />
                          Edit copy
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={T.foot}>
          <p className={T.footText}>
            Showing {shown.length} of {fmtInt(templates.length)} event templates
            <span className="mx-2 text-slate-300">•</span>
            {countByStatus(templates, 'live')} live • {drafts} draft
          </p>
          {/* One template per event, and every event fits one screen, so this list carries no pager. */}
          <p className={T.footText}>One template per event · the relay renders the copy saved on the row</p>
        </div>
      </div>

      {editing && (
        <TemplateEditorModal t={editing} onClose={() => setEditingId(null)} onPatch={onPatch} showToast={showToast} />
      )}
    </section>
  );
}

// ------------------------------------------------------------------ screen

/** Notifications & Inquiries: SLA triage queue plus the outbound gateway dispatch log. */
export default function Notifications({
  showToast,
  onOpenOrder,
  onOpenUsers,
  onOpenInventory,
  onOpenShipping,
  onOpenNav,
  focusAlert,
  onFocusAlertHandled,
}: NotificationsProps) {
  // ------------------------------------------------------------------ state: data and view
  const [inquiries, setInquiries] = useState<Inquiry[]>(() => initialInquiries());
  const [logs, setLogs] = useState<DispatchLog[]>(() => initialLogs());
  const [templates, setTemplates] = useState<EmailTemplate[]>(() => initialTemplates());
  // Shared with the header bell: subscribing here is what makes the tab badge agree with the dot up there.
  const alerts = useSyncExternalStore(subscribeAlerts, getAlerts, getAlerts);
  const [tab, setTab] = useState<TabKey>('all');
  // Ticket shown in the pinned right-hand panel.
  const [selectedId, setSelectedId] = useState('inq-4819');
  const [composerMode, setComposerMode] = useState<'reply' | 'note'>('reply');

  // Queue filters
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState('all');
  const [qState, setQState] = useState('all');
  // Log filters
  const [lText, setLText] = useState('');
  const [lState, setLState] = useState('all');
  const [lEvent, setLEvent] = useState('all');
  const [lPage, setLPage] = useState(1);
  const [perPage, setPerPage] = useState(5);

  // Stream auto-refresh
  const [stream, setStream] = useState('10');
  const [streamOpen, setStreamOpen] = useState(false);

  // Modals: each holds the record it was opened from, so closing is just clearing it.
  const [resolving, setResolving] = useState<Inquiry | null>(null);
  const [escalating, setEscalating] = useState<Inquiry | null>(null);
  const [forwarding, setForwarding] = useState<Inquiry | null>(null);
  const [detail, setDetail] = useState<DispatchLog | null>(null);
  const [retryAllOpen, setRetryAllOpen] = useState(false);
  const [skuOpen, setSkuOpen] = useState<string | null>(null);
  const [trackOpen, setTrackOpen] = useState<string | null>(null);

  // ------------------------------------------------------------------ derived: counts, filters, pages
  const unread = inquiries.filter((i) => i.state === 'new').length;
  const failed = logs.filter((l) => l.state === 'failed');
  const openInquiries = inquiries.filter((i) => i.state !== 'resolved').length;

  // Badge on each tab: only what that view actually draws, so the 'all' badge never
  // claims the template author. Adding a tab means adding one branch here.
  const tabCount = (key: TabKey) => {
    if (key === 'inquiries') return openInquiries;
    if (key === 'logs') return logs.length;
    if (key === 'failures') return failed.length;
    // The alert queue badges its open rows, matching the bell rather than the length of the whole history.
    if (key === 'alerts') return openAlerts(alerts).length;
    if (key === 'templates') return templates.length;
    return openInquiries + logs.length;
  };

  const shownInquiries = useMemo(
    () =>
      inquiries.filter((i) => {
        if (qType !== 'all' && i.type !== qType) return false;
        if (qState !== 'all' && i.state !== qState) return false;
        const t = qText.trim().toLowerCase();
        if (!t) return true;
        return [i.name, i.email, i.subject, i.orderId ?? '', i.sku ?? '', i.ref].join(' ').toLowerCase().includes(t);
      }),
    [inquiries, qType, qState, qText],
  );

  const shownLogs = useMemo(
    () =>
      logs.filter((l) => {
        // The Failure Alerts tab locks the status filter, so it reads from the same list.
        if (tab === 'failures' && l.state !== 'failed') return false;
        if (lState !== 'all' && l.state !== lState) return false;
        if (lEvent !== 'all' && l.channel !== lEvent) return false;
        const t = lText.trim().toLowerCase();
        if (!t) return true;
        return [l.event, l.recipient, l.destination, l.diagnostic].join(' ').toLowerCase().includes(t);
      }),
    [logs, lState, lEvent, lText, tab],
  );

  const pages = Math.max(1, Math.ceil(shownLogs.length / perPage));
  // Clamp rather than reset: a filter narrowing the list mid-page should land on the last valid page, not page 1.
  const page = Math.min(lPage, pages);
  const slice = shownLogs.slice((page - 1) * perPage, page * perPage);

  const selected = inquiries.find((i) => i.id === selectedId) ?? inquiries[0];

  // ------------------------------------------------------------------ order deep links
  // Tickets quote a display number (#ORD-9842) while the Orders screen keys on its internal id, so resolve
  // through the ledger once. Numbers outside the retained window still navigate to Orders, with a toast.
  const orderIds = useMemo(() => new Map(initialOrders().map((o) => [o.num, o.id])), []);
  const openOrder = (num: string) => {
    const id = orderIds.get(num.startsWith('#') ? num : `#${num}`);
    if (!id) showToast(`${num} is outside the retained ledger window · opening the full Orders ledger.`);
    onOpenOrder(id ?? '');
  };

  // ------------------------------------------------------------------ stream socket
  // Each beat is one event from the gateway, not a bulk rewrite: it answers the oldest transmission sitting in
  // backoff, then lands a fresh emission. A hard-bounced address answers with the same 5xx it failed with, so
  // an address the receiver rejects can never be shown as delivered. Live rows are capped so a tab left open
  // for an hour cannot grow the log without bound.
  const interval = STREAM_INTERVALS.find((s) => s.key === stream)?.ms ?? 0;
  const tickRef = useRef(0);
  const LIVE_CAP = 6;
  useEffect(() => {
    if (!interval) return;
    const id = setInterval(() => {
      tickRef.current += 1;
      const n = tickRef.current;
      setLogs((prev) => {
        let answered = false;
        const advanced = prev.map((l) => {
          if (answered || l.state !== 'retrying') return l;
          answered = true;
          // The attempt the gateway is now replying to: an operator re-queue already spent it at click time.
          const attempt = Math.min(l.pending ? l.retries : l.retries + 1, l.maxRetries);
          if (l.permanent) {
            return {
              ...l,
              state: 'failed' as const,
              pending: false,
              retries: l.maxRetries,
              slaNote: 'Queue Halted · address permanently rejected',
              attempts: [...l.attempts, { at: 'just now', outcome: `${l.diagnostic.split(' ')[1]} on redelivery · hard bounce`, ok: false }],
            };
          }
          const latency = 70 + ((n * 41) % 220);
          return {
            ...l,
            state: 'delivered' as const,
            pending: false,
            slaNote: `Latency: ${latency}ms · recovered on attempt ${attempt}`,
            diagnostic: ackLine(l.channel),
            attempts: [...l.attempts, { at: 'just now', outcome: `Accepted by gateway in ${latency}ms`, ok: true }],
          };
        });
        const liveCount = advanced.filter((l) => l.id.startsWith('log-live-')).length;
        if (liveCount >= LIVE_CAP) return advanced;
        return [
          {
            id: `log-live-${n}`,
            event: 'Order Out For Delivery',
            channel: 'smtp' as const,
            route: 'Postmark Gateway',
            recipient: `buyer${n}@${['client.it', 'studio.co', 'design.fr'][n % 3]}`,
            destination: 'Realtime socket emit',
            state: 'delivered' as const,
            retries: 0,
            maxRetries: 3,
            slaNote: `Latency: ${60 + ((n * 37) % 200)}ms`,
            diagnostic: 'SMTP 250 2.0.0 OK Sent',
            msgId: `live-${1000 + n}`,
            gateway: 'Postmark · relay 1',
            subject: 'Your Aéthos order is on the van today',
            payload: `{"event":"out_for_delivery","seq":${n}}`,
            attempts: [{ at: 'socket', outcome: 'Accepted by gateway', ok: true }],
          },
          ...advanced,
        ];
      });
    }, interval);
    return () => clearInterval(id);
  }, [interval]);

  // ------------------------------------------------------------------ writes
  /** Applies a partial patch to one inquiry by id. */
  const patchInquiry = (id: string, patch: Partial<Inquiry>) =>
    setInquiries((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  /** Swaps one template for the version the editor just wrote (audit row already on it). */
  const patchTemplate = (next: EmailTemplate) =>
    setTemplates((prev) => prev.map((t) => (t.id === next.id ? next : t)));

  const confirmResolve = (notify: boolean) => {
    if (!resolving) return;
    patchInquiry(resolving.id, { state: 'resolved', slaMin: null });
    showToast(`${resolving.ref} marked resolved · ${notify ? `closure receipt queued to ${resolving.email}.` : 'no customer contact sent.'}`);
    setResolving(null);
  };

  const confirmEscalate = (owner: string, reason: string) => {
    if (!escalating) return;
    const note: ThreadEntry = {
      id: `esc-${Date.now()}`,
      author: OPERATOR.short,
      via: 'Internal Note',
      at: 'Just now',
      body: reason,
      internal: true,
    };
    patchInquiry(escalating.id, { state: 'escalated', assignee: owner === 'Unassigned' ? undefined : owner, thread: [...escalating.thread, note] });
    showToast(`${escalating.ref} escalated to ${owner} · pulled to the front of the priority queue.`);
    setEscalating(null);
  };

  const confirmForward = (to: string) => {
    if (!forwarding) return;
    showToast(`Thread ${forwarding.ref} forwarded to ${to} · internal notes excluded.`);
    setForwarding(null);
  };

  const send = (body: string) => {
    if (!selected) return;
    const entry: ThreadEntry = {
      id: `c-${Date.now()}`,
      author: OPERATOR.short,
      via: composerMode === 'reply' ? 'via Console' : 'Internal Note',
      at: 'Just now',
      body,
      internal: composerMode === 'note',
    };
    // A customer reply puts the ball in their court; an internal note keeps ownership with the operator.
    patchInquiry(selected.id, {
      thread: [...selected.thread, entry],
      state: composerMode === 'reply' ? 'pending' : 'progress',
      slaMin: null,
    });
    showToast(composerMode === 'reply' ? `Reply sent to ${selected.email} · ticket set to pending customer reply.` : 'Internal note saved to the ticket.');
  };

  // ------------------------------------------------------------------ retry queue
  /**
   * An operator re-queue spends one attempt from the budget immediately and marks the row pending, so the next
   * socket beat answers it. The gateway line is left untouched - while redelivery is in flight the last known
   * response is still the truth - and a hard-bounced address is answered with the same rejection.
   */
  const requeue = (l: DispatchLog, kind: 'Operator' | 'Bulk'): DispatchLog => {
    const attempt = Math.min(l.retries + 1, l.maxRetries);
    return {
      ...l,
      state: 'retrying',
      pending: true,
      retries: attempt,
      slaNote: `${kind} re-queue · attempt ${attempt} of ${l.maxRetries}`,
      attempts: [...l.attempts, { at: 'just now', outcome: `${kind} re-queue · awaiting gateway`, ok: false }],
    };
  };

  const retry = (l: DispatchLog) => {
    setLogs((prev) => prev.map((x) => (x.id === l.id ? requeue(x, 'Operator') : x)));
    // A hard-bounced address is a known-dead end, so the queue itself flags it rather than letting the operator
    // discover the second rejection on the next socket beat.
    if (l.permanent) raiseHardBounceAlert(l.event, l.recipient, l.diagnostic);
    showToast(
      l.permanent
        ? `${l.event} re-queued · ${l.recipient} is a hard-bounce address, so redelivery will be rejected again.`
        : `${l.event} re-queued to ${CHANNELS[l.channel].label} · attempt ${Math.min(l.retries + 1, l.maxRetries)} of ${l.maxRetries}.`,
    );
    setDetail(null);
  };

  const confirmRetryAll = () => {
    const halted = failed.filter((l) => l.permanent).length;
    setLogs((prev) => prev.map((x) => (x.state === 'failed' ? requeue(x, 'Bulk') : x)));
    showToast(
      halted > 0
        ? `${failed.length} halted transmissions re-queued · ${halted} are hard bounces and will fail again.`
        : `${failed.length} halted transmissions re-queued · awaiting gateway verdicts.`,
    );
    setRetryAllOpen(false);
  };

  // ------------------------------------------------------------------ render
  // The inspect dialog re-reads the row from state, so its retry timeline grows on each socket beat instead of
  // freezing at the moment the operator opened it.
  const detailLive = detail === null ? null : logs.find((x) => x.id === detail.id) ?? detail;
  const showInquiries = tab === 'all' || tab === 'inquiries';
  // Every other tab draws the log table except the template author, which owns its own list.
  const showLogs = tab === 'all' || tab === 'logs' || tab === 'failures';
  const showTemplates = tab === 'templates';
  const showAlerts = tab === 'alerts';

  // A bell click on a Notifications-owned alert arrives with the tab still on 'all'; the panel opens the row itself.
  useEffect(() => {
    if (focusAlert) setTab('alerts');
  }, [focusAlert]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications & Inquiries"
        sub="Monitor customer email inquiries, automated/transactional alerts, delivery logs, and inventory alert dispatches with live SLA telemetry, and edit the copy each automated send ships with."
      />

      {/* ------------------------------------------------------------------ 24h telemetry tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Total dispatched (24h)" value={NOTIF_KPIS.dispatched.value} trend={{ dir: 'up', text: NOTIF_KPIS.dispatched.trend }} sub={NOTIF_KPIS.dispatched.sub} />
        <Kpi label="Delivery failures & bounce" value={NOTIF_KPIS.failures.value} tone="rose" tag="critical" sub={NOTIF_KPIS.failures.sub} />
        <Kpi label="Average retry count" value={NOTIF_KPIS.retries.value} unit={NOTIF_KPIS.retries.unit} sub={NOTIF_KPIS.retries.sub} />
        <Kpi label="Inventory alert triggers" value={NOTIF_KPIS.inventory.value} tag={NOTIF_KPIS.inventory.tag} sub={NOTIF_KPIS.inventory.sub} />
      </div>

      {/* ------------------------------------------------------------------ view tabs and stream control */}
      <div className={`${T.pad} flex flex-wrap items-center gap-2`}>
        {TABS.map((t) => (
          <FilterPill
            key={t.key}
            label={t.label}
            count={tabCount(t.key)}
            on={tab === t.key}
            tone={t.tone}
            onClick={() => {
              setTab(t.key);
              setLPage(1);
            }}
          />
        ))}
        {/* The socket only ever pushes log rows, so it stays off the views that draw no log. */}
        {showLogs && (
          <span className="ml-auto">
            <Popover
              open={streamOpen}
              onToggle={() => setStreamOpen((o) => !o)}
              title="Refresh interval"
              width="w-48"
              button={
                <>
                  <span className={`w-1.5 h-1.5 rounded-full ${interval ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  Stream: {interval ? `Auto-refresh ${stream}s` : 'Paused'}
                  <ChevronDown className="w-3 h-3" />
                </>
              }
            >
              {STREAM_INTERVALS.map((s) => (
                <button
                  key={s.key}
                  onClick={() => {
                    setStream(s.key);
                    setStreamOpen(false);
                    showToast(s.ms ? `Live socket set to ${s.label} refresh.` : 'Live socket paused · the log will not update on its own.');
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    stream === s.key ? 'bg-[#094777] text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </Popover>
          </span>
        )}
      </div>

      {/* ------------------------------------------------------------------ inbound triage queue */}
      {showInquiries && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Customer Email Inquiries</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Triage inbound buyer requests, order defects, wholesale inquiries, and restock requests.</p>
            </div>
            <Chip chip="bg-emerald-50 text-emerald-700 border border-emerald-200/80" dot="bg-emerald-500">
              Priority Queue: Active
            </Chip>
          </div>

          <div className="flex flex-col lg:flex-row gap-4 items-start">
            {/* Left column: filter bar over the scrollable card list. */}
            <div className="flex-1 min-w-0 space-y-3">
              <div className={`${T.pad} flex flex-col sm:flex-row sm:items-center gap-3`}>
                <div className="relative sm:w-[280px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Filter by customer, order #, SKU or subject"
                    className={T.input}
                  />
                </div>
                <Select label="" value={qType} onChange={setQType}>
                  <option value="all">All Types</option>
                  {INQUIRY_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </Select>
                <Select label="" value={qState} onChange={setQState}>
                  <option value="all">New / Unread ({unread})</option>
                  {INQUIRY_STATES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-3 max-h-[min(620px,calc(100dvh-7rem))] overflow-y-auto pr-1">
                {shownInquiries.length === 0 ? (
                  <div className={`${T.pad} text-center py-12`}>
                    <p className="text-xs font-semibold text-slate-600">No inquiries match these filters.</p>
                    <button
                      onClick={() => {
                        setQText('');
                        setQType('all');
                        setQState('all');
                      }}
                      className="mt-3 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
                    >
                      Reset all filters
                    </button>
                  </div>
                ) : (
                  shownInquiries.map((q) => (
                    <InquiryCard
                      key={q.id}
                      q={q}
                      on={q.id === selected?.id}
                      onSelect={() => setSelectedId(q.id)}
                      onOpenOrder={openOrder}
                      onOpenSku={setSkuOpen}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Right column: the selected ticket, pinned beside the scrolling queue with its own internal scroll. */}
            {selected && (
              <aside className="w-full lg:w-[380px] lg:shrink-0 lg:sticky lg:top-24">
                <div className={`${T.card} flex flex-col max-h-[min(720px,calc(100dvh-7rem))]`}>
                  <div className="shrink-0 px-4 pt-3.5 pb-3 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                        <span className={`${T.microLabel} !text-slate-700`}>Live Ticket View</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{selected.ref}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-2.5">
                      <button onClick={() => setForwarding(selected)} title="Forward thread" className={iconBtn}>
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setEscalating(selected)} title="Escalate" className={iconBtn}>
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setResolving(selected)}
                        disabled={selected.state === 'resolved'}
                        className={`${T.solidBtn} ml-auto disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Resolved
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{selected.name}</span>
                        <Chip chip={`${TIERS[selected.tier].chip} text-[9px] px-1.5 py-0.5`}>
                          {selected.ltvRank ? `LTV Rank #${selected.ltvRank}` : TIERS[selected.tier].label}
                        </Chip>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        {selected.city} • Lifetime Spend: {selected.lifetimeSpend}
                      </p>
                      <button onClick={onOpenUsers} className="mt-1 text-[10px] font-bold text-[#094777] hover:underline cursor-pointer">
                        View customer profile
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {selected.orderId && (
                        <button
                          onClick={() => openOrder(selected.orderId!)}
                          className="text-left p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-[#094777]/40 cursor-pointer transition-colors"
                        >
                          <span className={T.microLabel}>Order id</span>
                          <span className="block text-[11px] font-bold text-slate-800 mt-1">
                            {selected.orderId} ({selected.orderTotal})
                          </span>
                        </button>
                      )}
                      {selected.tracking && (
                        <button
                          onClick={() => setTrackOpen(selected.tracking!)}
                          className="text-left p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-[#094777]/40 cursor-pointer transition-colors"
                        >
                          <span className={T.microLabel}>Courier tracking</span>
                          <span className="block text-[11px] font-bold text-slate-800 mt-1">{selected.tracking}</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {selected.thread.map((e) => (
                        <Bubble key={e.id} e={e} />
                      ))}
                    </div>
                  </div>

                  <div className="px-4 pb-3.5">
                    <Composer mode={composerMode} onMode={setComposerMode} onSend={send} />
                  </div>
                </div>
              </aside>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ outbound dispatch log */}
      {showLogs && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">System Notification Logs &amp; Dispatch Delivery</h3>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-2xl">
                Real-time gateway event delivery, SMTP bounce diagnostics, automated retries, and stock alert dispatches.
              </p>
            </div>
            {tab === 'failures' && (
              <Chip chip="bg-rose-100 text-rose-700 border border-rose-200/80" dot="bg-rose-600">
                Showing failed only
              </Chip>
            )}
          </div>

          <div className={T.card}>
            <div className="p-4 flex flex-col lg:flex-row lg:items-center gap-3 border-b border-slate-100">
              <div className="relative lg:w-[300px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={lText}
                  onChange={(e) => {
                    setLText(e.target.value);
                    setLPage(1);
                  }}
                  placeholder="Filter logs by recipient, error code or event"
                  className={T.input}
                />
              </div>
              <Select label="" value={lState} onChange={(v) => { setLState(v); setLPage(1); }}>
                <option value="all">Status: All (Delivered, Retrying, Failed)</option>
                {DELIVERY_STATES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.key === 'delivered' ? 'Delivered' : s.key === 'retrying' ? 'Retrying' : s.key === 'failed' ? 'Failed' : 'Queued'}
                  </option>
                ))}
              </Select>
              <Select label="" value={lEvent} onChange={(v) => { setLEvent(v); setLPage(1); }}>
                <option value="all">Event: All Types</option>
                {Object.entries(CHANNELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
              <button
                onClick={() => setRetryAllOpen(true)}
                disabled={failed.length === 0}
                className={`${T.ghostBtn} ml-auto text-rose-600 border-rose-200 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:text-slate-400 disabled:border-slate-200`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry All Failed ({failed.length})
              </button>
            </div>

            <div className={T.scroll}>
              <table className={T.table}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={`px-4 py-3 text-left ${T.headRow}`}>Event &amp; channel</th>
                    <th className={`px-3 py-3 text-left ${T.headRow}`}>Recipient / destination</th>
                    <th className={`px-3 py-3 text-left ${T.headRow}`}>Sent status</th>
                    <th className={`px-3 py-3 text-left ${T.headRow}`}>Retry count &amp; SLA</th>
                    <th className={`px-3 py-3 text-left ${T.headRow}`}>Diagnostics / error log</th>
                    <th className={`px-4 py-3 text-right ${T.headRow}`}>Actions</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {slice.length === 0 ? (
                    <EmptyRow
                      colSpan={6}
                      title="No transmissions match these filters."
                      hint="Widen the status or event filter, or clear the search."
                      onReset={() => {
                        setLText('');
                        setLState('all');
                        setLEvent('all');
                        setLPage(1);
                      }}
                    />
                  ) : (
                    slice.map((l) => {
                      const state = deliveryOf(l.state);
                      return (
                        <tr key={l.id} className={`${T.row} cursor-pointer`} onClick={() => setDetail(l)}>
                          <td className="px-4 py-3.5 align-middle">
                            <p className="text-xs font-bold text-slate-800">{l.event}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              {CHANNELS[l.channel].label} • {l.route}
                            </p>
                          </td>
                          <td className={T.td}>
                            <p className="text-[11px] font-semibold text-[#094777]">{l.recipient}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">{l.destination}</p>
                          </td>
                          <td className={T.td}>
                            <Chip chip={state.chip} dot={state.dot}>
                              {state.label(l)}
                            </Chip>
                          </td>
                          <td className={T.td}>
                            <p className={`text-[11px] font-bold ${l.state === 'failed' ? 'text-rose-600' : 'text-slate-700'}`}>
                              {l.state === 'failed'
                                ? `${l.retries}/${l.maxRetries} Max Exceeded`
                                : `${l.retries} ${l.retries === 1 ? 'retry' : 'retries'}`}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">{l.slaNote}</p>
                          </td>
                          <td className={T.td}>
                            <p
                              className={`text-[10.5px] font-mono inline-block px-1.5 py-0.5 rounded ${
                                l.state === 'failed'
                                  ? 'bg-rose-50 text-rose-700'
                                  : l.state === 'retrying'
                                  ? 'bg-orange-50 text-orange-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {l.diagnostic}
                            </p>
                            {l.diagnosticNote && <p className="text-[10px] text-slate-400 mt-1">{l.diagnosticNote}</p>}
                          </td>
                          <td className={T.tdTrail} onClick={(ev) => ev.stopPropagation()}>
                            <span className="inline-flex items-center gap-1.5">
                              <button onClick={() => setDetail(l)} className={T.ghostBtn} title="Open the full transmission record">
                                <Stethoscope className="w-3 h-3" />
                                Inspect
                              </button>
                              <button
                                onClick={() => retry(l)}
                                disabled={!reSendable(l)}
                                className={`${T.ghostBtn} disabled:opacity-40 disabled:cursor-not-allowed disabled:text-slate-400`}
                                title={
                                  l.state === 'delivered'
                                    ? 'Already delivered — nothing to resend'
                                    : l.state === 'retrying'
                                    ? 'An attempt is already in flight'
                                    : l.permanent
                                    ? 'Re-queue anyway — the receiver permanently rejects this address'
                                    : 'Re-queue this transmission'
                                }
                              >
                                <Zap className="w-3 h-3" />
                                Retry
                              </button>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className={T.foot}>
              <p className={T.footText}>
                Showing {shownLogs.length === 0 ? 0 : (page - 1) * perPage + 1} – {Math.min(page * perPage, shownLogs.length)} of {fmtInt(shownLogs.length)}{' '}
                logged transmissions
                <span className="mx-2 text-slate-300">•</span>
                <span className={`font-bold ${interval ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {interval ? 'Real-time socket listening' : 'Socket paused'}
                </span>
              </p>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-2 text-[11px] text-slate-500">
                  Per page:
                  <select
                    value={perPage}
                    onChange={(e) => {
                      setPerPage(Number(e.target.value));
                      setLPage(1);
                    }}
                    className="px-2 h-8 rounded-lg text-[11px] font-bold text-slate-800 bg-white border border-slate-200 cursor-pointer focus:outline-none"
                  >
                    {[5, 10, 20].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </span>
                <Pager page={page} pages={pages} onChange={setLPage} />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ email template author */}
      {showTemplates && <TemplatesPanel templates={templates} onPatch={patchTemplate} showToast={showToast} />}

      {/* ------------------------------------------------------------------ operations alert queue (the header bell's list) */}
      {showAlerts && (
        <AlertsPanel
          alerts={alerts}
          showToast={showToast}
          onOpenNav={onOpenNav}
          focusAlert={focusAlert}
          onFocusHandled={onFocusAlertHandled}
          // These two jump inside the screen, so they use the same state the tabs and the pinned ticket use.
          onJumpInquiry={(id) => {
            setSelectedId(id);
            setTab('inquiries');
          }}
          onJumpFailures={() => setTab('failures')}
        />
      )}

      {/* ------------------------------------------------------------------ dialogs */}
      {resolving && <ResolveModal q={resolving} onClose={() => setResolving(null)} onConfirm={confirmResolve} />}
      {escalating && <EscalateModal q={escalating} assignee={escalating.assignee ?? OPERATOR.short} onClose={() => setEscalating(null)} onConfirm={confirmEscalate} />}
      {forwarding && <ForwardModal q={forwarding} onClose={() => setForwarding(null)} onConfirm={confirmForward} />}
      {detailLive && <LogDetailModal l={detailLive} onClose={() => setDetail(null)} onRetry={() => retry(detailLive)} showToast={showToast} />}
      {retryAllOpen && <RetryAllModal failed={failed} onClose={() => setRetryAllOpen(false)} onConfirm={confirmRetryAll} />}
      {skuOpen && (
        <SkuModal
          sku={skuOpen}
          onClose={() => setSkuOpen(null)}
          onOpenInventory={() => {
            setSkuOpen(null);
            onOpenInventory();
          }}
          onOpenUsers={() => {
            setSkuOpen(null);
            onOpenUsers();
          }}
        />
      )}
      {trackOpen && (
        <TrackingModal
          code={trackOpen}
          onClose={() => setTrackOpen(null)}
          onOpenShipping={() => {
            setTrackOpen(null);
            onOpenShipping();
          }}
        />
      )}
    </div>
  );
}
