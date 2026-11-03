// Notifications & Inquiries screen: the GROWTH > Notifications entry of the admin console.
// It pairs an inbound customer-email triage queue with the outbound gateway dispatch log on one page, so an
// operator can read a complaint and immediately see whether the automated receipt for it actually delivered.
// Every record comes from notificationsData (no backend); resolves, escalations, replies and retries are
// mocked into local state and confirmed through the shell's toast. Popups all use the shared Modal shell.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Flag,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Stethoscope,
  Truck,
  Zap,
} from 'lucide-react';
import {
  CancelButton,
  Chip,
  CopyButton,
  EmptyRow,
  FilterPill,
  Kpi,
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
import { OPERATOR } from './operator';

// ------------------------------------------------------------------ props and local tokens

interface NotificationsProps {
  /** Shell toast; every mocked write confirms through it. */
  showToast: (m: string) => void;
  /** Hands an order id to the shell, which routes to Orders and focuses that record. */
  onOpenOrder: (id: string) => void;
  onOpenUsers: () => void;
  onOpenInventory: () => void;
  onOpenShipping: () => void;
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

/** The four views offered by the masthead tab row. `failures` reuses the log table with the status locked. */
type TabKey = 'all' | 'inquiries' | 'logs' | 'failures';

const TABS: { key: TabKey; label: string; tone?: 'rose' }[] = [
  { key: 'all', label: 'All Logs & Inquiries' },
  { key: 'inquiries', label: 'Email Inquiries' },
  { key: 'logs', label: 'System Dispatch Logs' },
  { key: 'failures', label: 'Failure Alerts', tone: 'rose' },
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

// ------------------------------------------------------------------ screen

/** Notifications & Inquiries: SLA triage queue plus the outbound gateway dispatch log. */
export default function Notifications({ showToast, onOpenOrder, onOpenUsers, onOpenInventory, onOpenShipping }: NotificationsProps) {
  // ------------------------------------------------------------------ state: data and view
  const [inquiries, setInquiries] = useState<Inquiry[]>(() => initialInquiries());
  const [logs, setLogs] = useState<DispatchLog[]>(() => initialLogs());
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
  const showLogs = tab !== 'inquiries';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications & Inquiries"
        sub="Monitor customer email inquiries, automated/transactional alerts, delivery logs, and inventory alert dispatches with live SLA telemetry."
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
            count={t.key === 'inquiries' ? openInquiries : t.key === 'failures' ? failed.length : t.key === 'logs' ? logs.length : openInquiries + logs.length}
            on={tab === t.key}
            tone={t.tone}
            onClick={() => {
              setTab(t.key);
              setLPage(1);
            }}
          />
        ))}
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
