// Reviews & Complaint Resolution Studio - the 'Reviews' growth screen of the admin console,
// rendered by the Dashboard shell (activeNav === 'Reviews'). The moderation queue and the
// complaint ticket board seed from reviewsData.ts; operator edits pile up in a local
// decisions overlay so the seed rows are never mutated. No backend - every action only toasts.
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  BadgeCheck,
  Ban,
  Check,
  ChevronDown,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Gift,
  Image as ImageIcon,
  Link2,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Smile,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { CancelButton, Chip, DIALOG, Modal, ModalFoot, PageHeader, T, fmtInt } from './ui';
import { PkgThumb } from './PkgThumb';
import { catalogItem } from './packagesData';
import {
  ALL_REVIEWS,
  ALL_TICKETS,
  ASSIGNEES,
  CANNED_TEMPLATES,
  COMPOSER_TABS,
  CUSTOMER_DIRECTORY,
  DEFAULT_TICKET,
  DRAFT_TICKET_ID,
  IN_QUEUE,
  ISSUE_CATEGORIES,
  INTAKE_CHANNELS,
  MOD_META,
  MOD_PILLS,
  OPERATOR,
  ORDER_REFERENCES,
  PRIORITY_KEYS,
  PRIORITY_META,
  REPLIES,
  RESOLUTION_PATHS,
  RESOLUTION_TRIGGERS,
  REVIEW_COLUMNS,
  REVIEW_SORTS,
  REVIEWS_KPI,
  RATING_SPLIT,
  SENTIMENT_META,
  STATE_META,
  TICKET_COLUMNS,
  TICKET_PILLS,
  TICKET_SORTS,
  auditCsv,
  fmtLkr,
  templateDraft,
  matchesReview,
  matchesTicket,
  slaToneClass,
  starTone,
} from './reviewsData';
import type { PriorityKey, ReviewRow, Ticket, TicketEvent } from './reviewsData';

// ------------------------------------------------------------------ local tokens

const plate = 'bg-[#F5F5F4] rounded-xl';
const ink = '#121B2F';
const rowBtn =
  'px-3.5 py-2 rounded-lg text-[11.5px] font-bold text-slate-700 bg-[#F5F5F4] hover:bg-[#E9EDF2] cursor-pointer transition-colors';
const microLabel = 'text-[9px] font-bold text-slate-400 uppercase tracking-wider';

/** The mock's section headers use a near-black navy rather than the brand blue. */
const darkBtn = 'px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer transition-colors bg-[#121B2F] hover:bg-[#0a1220]';

// ------------------------------------------------------------------ primitives

function StatCard({
  label,
  value,
  unit,
  inline,
  left,
  right,
  bar,
}: {
  label: string;
  value: string;
  unit?: string;
  inline?: React.ReactNode;
  left: React.ReactNode;
  right: React.ReactNode;
  bar?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4">
      <p className={`${T.label} text-center`}>{label}</p>
      <div className="mt-2.5 flex items-baseline justify-center gap-2 flex-wrap">
        <span className="text-[30px] font-extrabold leading-none tracking-tight text-[#101828]">{value}</span>
        {unit && <span className="text-[12px] font-bold text-slate-400">{unit}</span>}
        {inline}
      </div>
      <div className="mt-3.5 flex items-start justify-between gap-3 text-[11px]">
        <span className="text-slate-500">{left}</span>
        <span className="font-semibold text-slate-700 text-right">{right}</span>
      </div>
      {bar && <div className="mt-3">{bar}</div>}
    </div>
  );
}

function Bar({ pct, tone = 'bg-[#094777]' }: { pct: number; tone?: string }) {
  return (
    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function Stars({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${starTone(n)} ${className}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 20 20" className="w-4 h-4" fill={i <= n ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6">
          <path d="M10 1.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

function Pill({
  label,
  count,
  on,
  onClick,
  tone,
}: {
  label: string;
  count?: number;
  on: boolean;
  onClick: () => void;
  tone?: 'rose';
}) {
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

function Avatar({ name, initials, tone = 'bg-[#EFF1F4] text-[#465261]', size = 'w-9 h-9' }: { name?: string; initials?: string; tone?: string; size?: string }) {
  // Initials: leading letter of each name word, capped at two, upper-cased.
  const text = (initials || (name ?? '').split(' ').map((w) => w[0]).filter(Boolean).join('').slice(0, 2)).toUpperCase();
  return (
    <span className={`${size} ${tone} shrink-0 rounded-full grid place-items-center text-[11px] font-extrabold`}>{text}</span>
  );
}

/** Dialog shell matching the shared Modal, but with a rich header for the mock's dot + draft chip. */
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

function SectionCard({ icon, title, aside, children }: { icon: React.ReactNode; title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className={`${plate} p-4`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h4 className="text-[13px] font-bold text-[#101828] flex items-center gap-2">
          {icon}
          {title}
        </h4>
        {aside && <span className={microLabel}>{aside}</span>}
      </div>
      {children}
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

const fieldCls = 'w-full px-3 py-2.5 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15';

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-3 py-2.5">
      <span className="text-[12px] text-slate-600 flex items-center gap-2 min-w-0">{label}</span>
      <button
        onClick={onClick}
        title="Toggle review link"
        className="relative w-9 h-5 rounded-full transition-colors shrink-0 cursor-pointer"
        style={{ background: on ? ink : '#CBD2DA' }}
      >
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ moderation buttons

const modBtn =
  'w-full px-3 py-2.5 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors border';

function ModerationPanel({
  r,
  onApprove,
  onReject,
  onReply,
  onEscalate,
}: {
  r: ReviewRow;
  onApprove: () => void;
  onReject: () => void;
  onReply: () => void;
  onEscalate: () => void;
}) {
  return (
    <div className={`${plate} p-3 space-y-2`}>
      <p className={microLabel}>Moderation Actions</p>
      <button onClick={onApprove} className={`${modBtn} bg-white border-slate-200 text-slate-800 hover:bg-slate-50`}>
        <BadgeCheck className="w-3.5 h-3.5" /> Approve to Storefront
      </button>
      <button onClick={onReject} className={`${modBtn} bg-white border-slate-200 text-[#BA1A1A] hover:bg-[#FFF0EF]`}>
        <X className="w-3.5 h-3.5" /> Reject Review
      </button>
      <button onClick={onReply} className={`${modBtn} border-transparent text-white hover:bg-[#07385e]`} style={{ background: '#094777' }}>
        <Reply className="w-3.5 h-3.5" /> Reply to Customer
      </button>
      <button
        onClick={onEscalate}
        className={`${modBtn} border-transparent text-white hover:bg-[#9a1414]`}
        style={{ background: '#BA1A1A' }}
      >
        <AlertTriangle className="w-3.5 h-3.5" /> Escalate to Ticket
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ review cards

function ReviewHeader({ r, onOpenCustomer }: { r: ReviewRow; onOpenCustomer: () => void }) {
  return (
    <div className={`${plate} px-4 py-3 flex flex-wrap items-center justify-between gap-3`}>
      <div className="flex items-center gap-3 min-w-0 flex-wrap">
        <Avatar name={r.name} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={onOpenCustomer} className="text-[13px] font-bold text-[#101828] hover:text-[#094777] cursor-pointer">
              {r.name}
            </button>
            {r.verified && (
              <span className="flex items-center gap-1 text-[10.5px] font-bold text-[#094777]">
                <BadgeCheck className="w-3 h-3" /> Verified Buyer
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white" style={{ background: ink }}>
              {r.tierBadge}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {r.location} • {r.tsLabel}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold flex items-center gap-1.5 ${SENTIMENT_META[r.sentiment].chip}`}>
          <ImageIcon className="w-3 h-3" /> {r.sentimentNote}
        </span>
        <span className="text-[11px] font-bold text-slate-400">{r.id}</span>
      </div>
    </div>
  );
}

function EvidenceStrip({ r, onInspect }: { r: ReviewRow; onInspect: () => void }) {
  // Reviews shipped without photos render no strip at all.
  if (!r.photos.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 mt-4">
      {r.photos.map((p) => {
        // Each thumbnail is a crop of the catalog photo of the SKU referenced by the photo.
        const item = catalogItem(p.sku);
        return (
          <div key={p.file} className="relative">
            <PkgThumb img={item.img} focus={item.focus} alt={p.caption} className="w-[74px] h-[74px] rounded-lg border border-slate-200" />
            <span className="absolute bottom-1 left-1 right-1 text-[9px] font-bold text-white bg-black/65 rounded px-1.5 py-0.5 text-center truncate">{p.caption}</span>
          </div>
        );
      })}
      <div className="text-[11px]">
        <p className="text-slate-500">{r.photos.length} verification photos attached</p>
        <button onClick={onInspect} className="font-bold text-[#094777] hover:underline cursor-pointer mt-0.5">
          Inspect High-Res (RAW)
        </button>
      </div>
    </div>
  );
}

function ExpandedReview({
  r,
  reply,
  publish,
  setPublish,
  setReply,
  onApprove,
  onReject,
  onEscalate,
  onSaveDraft,
  onInspect,
  onOpenCustomer,
  onOpenPackages,
  onTemplate,
  replyRef,
}: {
  r: ReviewRow;
  reply: string;
  publish: boolean;
  setPublish: (b: boolean) => void;
  setReply: (v: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onEscalate: () => void;
  onSaveDraft: () => void;
  onInspect: () => void;
  onOpenCustomer: () => void;
  onOpenPackages: () => void;
  onTemplate: (t: string) => void;
  replyRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  return (
    <article className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3 space-y-3">
      <ReviewHeader r={r} onOpenCustomer={onOpenCustomer} />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_260px] gap-4 px-1 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <Stars n={r.stars} />
            <span className={`font-extrabold ${starTone(r.stars)}`}>{r.stars.toFixed(1)} / 5.0</span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">Product:</span>
            <button onClick={onOpenPackages} className="font-bold text-[#101828] hover:text-[#094777] cursor-pointer">
              {r.product}
            </button>
            <span className="text-slate-400 text-[11px]">(SKU: {r.sku})</span>
          </div>
          <h4 className="text-[15px] font-bold text-[#101828] mt-2.5">{r.title}</h4>
          <p className="text-[12.5px] text-slate-600 leading-relaxed mt-1.5">{r.body}</p>
          <EvidenceStrip r={r} onInspect={onInspect} />
        </div>
        {/* The Reply action steals focus to the response textarea below through the parent-held ref. */}
        <ModerationPanel r={r} onApprove={onApprove} onReject={onReject} onReply={() => replyRef.current?.focus()} onEscalate={onEscalate} />
      </div>
      <div className={`${plate} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[13px] font-bold text-[#101828]">
            <MessageSquare className="w-4 h-4 text-[#094777]" /> Public Merchant Response Preview
          </span>
          <span className="text-[10.5px] font-bold text-slate-500 flex items-center gap-1">
            <BadgeCheck className="w-3.5 h-3.5 text-[#094777]" /> Verified Merchant Badge
          </span>
          <span className="flex items-center gap-2 ml-auto text-[11px] text-slate-500">
            Canned Template:
            <select
              value={r.template}
              onChange={(e) => onTemplate(e.target.value)}
              className="px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none cursor-pointer"
            >
              {CANNED_TEMPLATES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </span>
        </div>
        <textarea
          ref={replyRef}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          rows={2}
          className="w-full mt-3 px-3.5 py-3 text-[12px] text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-y"
        />
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
            <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="accent-[#094777] w-3.5 h-3.5" />
            Publish publicly under PDP reviews after approval
          </label>
          <button onClick={onSaveDraft} className={T.solidBtn}>
            Save Response Draft
          </button>
        </div>
      </div>
    </article>
  );
}

function CollapsedReview({
  r,
  onOpen,
  onApprove,
  onReject,
}: {
  r: ReviewRow;
  onOpen: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <article className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Avatar name={r.name} />
          <button onClick={onOpen} className="text-[13px] font-bold text-[#101828] hover:text-[#094777] cursor-pointer">
            {r.name}
          </button>
          {r.verified && (
            <span className="flex items-center gap-1 text-[10.5px] font-bold text-[#094777]">
              <BadgeCheck className="w-3 h-3" /> Verified Buyer
            </span>
          )}
          <span className="text-[11px] text-slate-400">• {r.tsLabel}</span>
          {r.status !== 'pending' && <Chip chip={MOD_META[r.status].chip}>{MOD_META[r.status].label}</Chip>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] mt-2">
          <Stars n={r.stars} />
          <span className={`font-extrabold ${starTone(r.stars)}`}>{r.stars.toFixed(1)}</span>
          <span className="text-slate-500">for</span>
          <button onClick={onOpen} className="font-bold text-[#101828] hover:text-[#094777] cursor-pointer">
            {r.product}
          </button>
        </div>
        <h4 onClick={onOpen} className="text-[13px] font-bold text-[#101828] mt-1 cursor-pointer">
          {r.title}
        </h4>
        <p className="text-[12px] text-slate-500 mt-1 line-clamp-2">{r.body}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button onClick={onReject} className="px-3 py-2 text-[11.5px] font-bold text-slate-600 hover:text-[#BA1A1A] cursor-pointer">
          Reject
        </button>
        <button onClick={onOpen} className={rowBtn}>
          Reply
        </button>
        <button onClick={onApprove} className={`${T.solidBtn} !text-[11.5px] !py-2 !px-3.5`}>
          Approve &amp; Publish
        </button>
      </div>
    </article>
  );
}

// ------------------------------------------------------------------ escalations

function TimelineRow({ e }: { e: TicketEvent }) {
  // System and outbound events get icon bubbles; customer and internal events get avatars.
  const isSystem = e.kind === 'system';
  return (
    <div className="flex items-start gap-3">
      {isSystem || e.kind === 'outbound' ? (
        <span
          className="w-8 h-8 rounded-full grid place-items-center shrink-0 text-white"
          style={{ background: e.kind === 'outbound' ? '#094777' : '#465261' }}
        >
          {e.kind === 'outbound' ? <Send className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
        </span>
      ) : (
        <Avatar initials={e.initials} name={e.who.split(' (')[0]} size="w-8 h-8" tone="bg-[#EFF1F4] text-[#465261]" />
      )}
      <div className={`${plate} px-4 py-3 flex-1 min-w-0`}>
        {/* System text already carries its timestamp, so those rows skip the author header line. */}
        {!isSystem && (
          <div className="flex items-start justify-between gap-3">
            <p className="text-[12px] font-bold text-[#101828] flex items-center gap-1.5 min-w-0">
              {e.kind === 'internal' && <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
              <span className="min-w-0">{e.who}</span>
            </p>
            <span className="text-[10.5px] font-bold text-slate-400 shrink-0">{e.at}</span>
          </div>
        )}
        <p className={`text-[12px] text-slate-600 leading-relaxed ${isSystem ? '' : 'mt-1.5'}`}>{e.text}</p>
        {e.attachments && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            {e.attachments.map((a) => (
              <span key={a} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-slate-200 text-[10.5px] font-semibold text-slate-500">
                <Paperclip className="w-3 h-3" /> {a}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Composer({
  tab,
  setTab,
  text,
  setText,
  onTrigger,
  onSend,
  online,
}: {
  tab: number;
  setTab: (n: number) => void;
  text: string;
  setText: (v: string) => void;
  onTrigger: (key: string) => void;
  onSend: () => void;
  online: boolean;
}) {
  return (
    <div className={`${plate} p-3 mt-4`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 bg-white rounded-lg p-1 border border-slate-200">
          {COMPOSER_TABS.map((t, i) => (
            <button
              key={t}
              onClick={() => setTab(i)}
              className={`px-3 py-2 rounded-md text-[11.5px] font-bold cursor-pointer transition-colors ${
                i === tab ? 'text-[#101828] bg-white shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500 ml-auto">
          <span className={`w-2 h-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-slate-300'}`} /> Customer online via WhatsApp
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <span className="text-[11px] font-bold text-slate-500">Resolution Triggers:</span>
        {RESOLUTION_TRIGGERS.map((t) => (
          <button key={t.key} onClick={() => onTrigger(t.key)} className={rowBtn}>
            <span className="flex items-center gap-1.5">
              {t.icon === 'truck' ? <Truck className="w-3.5 h-3.5" /> : t.icon === 'gift' ? <Gift className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
              {t.label}
            </span>
          </button>
        ))}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder={tab === 0 ? 'Write the outbound reply…' : 'Add a note only the concierge team can see…'}
        className="w-full mt-3 px-3.5 py-3 text-[12px] text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#094777]/15 resize-y"
      />
      <div className="flex items-center justify-between gap-3 mt-2.5">
        <div className="flex items-center gap-2 text-slate-400">
          <button title="Attach evidence" onClick={() => onTrigger('attach')} className="hover:text-slate-600 cursor-pointer">
            <Paperclip className="w-4 h-4" />
          </button>
          <button title="Insert emoji" onClick={() => setText(`${text} 🙏`)} className="hover:text-slate-600 cursor-pointer">
            <Smile className="w-4 h-4" />
          </button>
          <span className="text-[10.5px] font-semibold">Shift+Enter to send</span>
        </div>
        <button onClick={onSend} className={`${darkBtn} !px-4`}>
          <span className="flex items-center gap-2">
            {tab === 0 ? 'Send & Dispatch Replacement' : 'Save Internal Note'} <Send className="w-3.5 h-3.5" />
          </span>
        </button>
      </div>
    </div>
  );
}

function TicketCard({ t, on, onClick }: { t: Ticket; on: boolean; onClick: () => void }) {
  const p = PRIORITY_META[t.priority];
  // The rail marks the open ticket with a red left border.
  return (
    <button
      onClick={onClick}
      className={`w-full text-left bg-white rounded-xl border p-4 cursor-pointer transition-colors ${
        on ? 'border-slate-200 shadow-xs' : 'border-slate-200 hover:bg-slate-50/70'
      }`}
      style={on ? { borderLeft: '4px solid #BA1A1A' } : undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] font-bold text-slate-500 truncate">
          #{t.id} <span className="font-semibold text-slate-400">• {t.linked}</span>
        </p>
        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 ${p.chip}`}>{p.label}</span>
      </div>
      <h4 className="text-[13px] font-bold text-[#101828] mt-2 leading-snug">{t.title}</h4>
      <div className="flex items-center justify-between gap-2 mt-2.5">
        <span className="text-[11px] text-slate-500">
          Customer: <span className="font-bold text-slate-700">{t.customer}</span>
        </span>
        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STATE_META[t.state].chip}`}>{STATE_META[t.state].label}</span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-3">
        <span className={`flex items-center gap-1.5 text-[11px] font-bold ${slaToneClass(t.slaTone)}`}>
          {t.slaTone === 'breach' ? <Clock className="w-3.5 h-3.5" /> : t.slaTone === 'ontime' ? <Check className="w-3.5 h-3.5" /> : null}
          {t.slaLabel}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <span className="w-6 h-6 rounded-full grid place-items-center text-[9px] font-extrabold text-white" style={{ background: ink }}>
            {t.assigneeInitials}
          </span>
          {t.assignee}
        </span>
      </div>
    </button>
  );
}

function TicketDetail({
  t,
  composer,
  setComposer,
  tab,
  setTab,
  showToast,
  onTrack,
}: {
  t: Ticket;
  composer: string;
  setComposer: (v: string) => void;
  tab: number;
  setTab: (n: number) => void;
  showToast: (m: string) => void;
  onTrack: (id: string) => void;
}) {
  const p = PRIORITY_META[t.priority];
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[15px] font-extrabold" style={{ color: '#BA1A1A' }}>
            {t.id}
          </span>
          <Chip chip={p.chip} dot={p.dot}>
            Priority: {p.label}
          </Chip>
          <Chip chip={STATE_META[t.state].chip}>{STATE_META[t.state].label}</Chip>
        </div>
        <span className={`${plate} px-3 py-2 text-[11.5px] font-bold text-[#465261]`}>Status: {STATE_META[t.state].label}</span>
      </div>
      <h3 className="text-[17px] font-bold text-[#101828] mt-4 leading-snug">{t.title}</h3>
      <p className="text-[11.5px] text-slate-500 mt-1.5">
        Linked Context: Order #{t.orderRef} ({fmtLkr(t.orderValue)}) • Package: {t.product} • {t.customer} ({t.tier})
      </p>
      <div className="grid sm:grid-cols-3 gap-3 mt-4" style={{ gap: '10px' }}>
        <div className="rounded-xl px-3.5 py-3" style={{ background: '#EAEAEA' }}>
          <p className={microLabel}>Customer Lifetime Spend</p>
          <p className="text-[12.5px] font-bold text-[#101828] mt-1">
            {fmtLkr(t.ltv)} <span className="font-semibold text-slate-500">({t.orders} orders)</span>
          </p>
        </div>
        <div className="rounded-xl px-3.5 py-3" style={{ background: '#EAEAEA' }}>
          <p className={microLabel}>Account Integrity Risk</p>
          <p className="text-[12.5px] font-bold mt-1 flex items-center gap-1.5 text-emerald-600">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> {t.risk}
          </p>
        </div>
        <div className="rounded-xl px-3.5 py-3" style={{ background: '#EAEAEA' }}>
          <p className={microLabel}>Original Carrier Track</p>
          <button onClick={() => onTrack(t.carrierTrack)} className="text-[12.5px] font-bold text-[#094777] underline mt-1 cursor-pointer text-left">
            {t.carrierTrack}
          </button>
        </div>
      </div>
      <div className="space-y-3 mt-5">
        {/* Timeline entries are stored oldest first, so they render in the array's own order. */}
        {t.events.map((e, i) => (
          <TimelineRow key={i} e={e} />
        ))}
      </div>
      {/* The composer's online dot greys out once the ticket is resolved. */}
      <Composer
        tab={tab}
        setTab={setTab}
        text={composer}
        setText={setComposer}
        online={t.state !== 'resolved'}
        onTrigger={(k) => {
          // A named resolution trigger toasts and loads the canned customer reply; the clip icon is a stub.
          const trig = RESOLUTION_TRIGGERS.find((x) => x.key === k);
          if (trig) {
            showToast(trig.toast);
            setComposer(REPLIES.customer);
            return;
          }
          showToast('Attach a photo or PDF from the evidence locker.');
        }}
        onSend={() =>
          showToast(
            tab === 0
              ? `Reply dispatched to ${t.customer} on Email & WhatsApp.`
              : `Internal note added to #${t.id} by ${OPERATOR.split(' (')[0]}.`
          )
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ log ticket modal

function LogTicketModal({
  seedReview,
  onClose,
  onCreate,
}: {
  seedReview: ReviewRow | null;
  onClose: () => void;
  onCreate: (t: { title: string; priority: PriorityKey; customer: string; assignee: string }) => void;
}) {
  // Opens from DEFAULT_TICKET, restated with the escalating review's own words when one is
  // passed in; the quoted review title has its surrounding quote marks stripped first.
  const [form, setForm] = useState(() => ({
    ...DEFAULT_TICKET,
    title: seedReview ? `${seedReview.title.replace(/^"|"$/g, '')} — ${seedReview.id}` : DEFAULT_TICKET.title,
    description: seedReview ? seedReview.body : DEFAULT_TICKET.description,
    files: seedReview?.photos.length ? seedReview.photos.map((p) => p.file) : DEFAULT_TICKET.files,
    customer: seedReview?.name ?? DEFAULT_TICKET.customer,
  }));
  const [lookup, setLookup] = useState(form.customer);
  const [dragOver, setDragOver] = useState(false);
  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  // Case-insensitive exact-name lookup in the customer directory.
  const match = CUSTOMER_DIRECTORY.find((c) => c.name.toLowerCase() === lookup.trim().toLowerCase());
  const category = ISSUE_CATEGORIES.find((c) => c.key === form.category)!;
  // Creation needs a title, a description and either a directory match or the unlinked escape hatch.
  const invalid = !form.title.trim() || !form.description.trim() || (!form.unlinked && !match);

  return (
    <Dialog
      title="Log Customer Ticket"
      badge={
        <span className={`${plate} px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wide`}>
          Ticket ID: #{DRAFT_TICKET_ID} (Draft)
        </span>
      }
      sub="Manually register an inbound customer escalation, transit dispute, or defective item ticket linked to customer records and fulfillment orders."
      onClose={onClose}
    >
      <div className="space-y-4">
        <SectionCard icon={<BadgeCheck className="w-4 h-4 text-[#094777]" />} title="Section A: Customer & Order Association" aside="CRM Context">
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Field label="Customer Lookup" required>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={lookup} onChange={(e) => setLookup(e.target.value)} className={`${fieldCls} pl-9`} placeholder="Search member name or email…" />
                </div>
              </Field>
              {match ? (
                <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 flex items-center gap-3">
                  <Avatar name={match.name} size="w-8 h-8" tone="bg-[#F0F1F2] text-[#465261]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-bold text-[#101828] flex items-center gap-2 flex-wrap">
                      {match.name}
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold text-white" style={{ background: ink }}>
                        {match.tier}
                      </span>
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5 truncate">
                      {match.email} • {match.city} • {fmtLkr(match.ltv)} LTV
                    </p>
                  </div>
                  <button onClick={() => setLookup('')} className={rowBtn}>
                    Change
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-dashed border-slate-300 rounded-lg px-3 py-3 text-[11px] text-slate-500">
                  No member matched “{lookup || '—'}”. Type a full name from the directory or mark the ticket unlinked.
                </div>
              )}
            </div>
            <div className="space-y-3">
              <Field label="Associated Order Reference" required>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 justify-end cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.unlinked}
                      onChange={(e) => patch({ unlinked: e.target.checked })}
                      className="accent-[#094777] w-3.5 h-3.5"
                    />
                    Unlinked / Pre-purchase inquiry
                  </label>
                  <div className="relative">
                    <select
                      disabled={form.unlinked}
                      value={form.orderRef}
                      onChange={(e) => patch({ orderRef: e.target.value })}
                      className={`${fieldCls} appearance-none pr-9 disabled:bg-slate-50 disabled:text-slate-400`}
                    >
                      {ORDER_REFERENCES.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </Field>
              <Switch
                on={form.linkReview}
                onClick={() => patch({ linkReview: !form.linkReview })}
                label={
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Link2 className="w-3.5 h-3.5 text-[#BA1A1A] shrink-0" />
                    <span className="truncate">
                      Link to Review <span className="font-bold text-[#101828]">#{seedReview?.id ?? 'REV-8841'}</span>{' '}
                      <span className="text-slate-400">(Damaged chawan bowl)</span>
                    </span>
                  </span>
                }
              />
            </div>
          </div>
          <div className="mt-4">
            <Field label="Channel of Intake">
              <div className="flex flex-wrap gap-2">
                {INTAKE_CHANNELS.map((c) => {
                  // The channel's icon key is resolved to a lucide component here in the screen.
                  const Icon = c.icon === 'image' ? ImageIcon : c.icon === 'chat' ? MessageSquare : c.icon === 'phone' ? Phone : c.icon === 'mail' ? Mail : c.icon === 'share' ? Link2 : Store;
                  const on = form.channel === c.key;
                  return (
                    <button
                      key={c.key}
                      onClick={() => patch({ channel: c.key })}
                      className={`px-3.5 py-2.5 rounded-lg text-[11.5px] font-bold flex items-center gap-2 cursor-pointer transition-colors border ${
                        on ? 'text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                      style={on ? { background: ink } : undefined}
                    >
                      <Icon className="w-3.5 h-3.5" /> {c.label}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>
        </SectionCard>

        <SectionCard icon={<Shield className="w-4 h-4 text-[#094777]" />} title="Section B: Ticket Classification & SLA Priority" aside="Triage Rules">
          <div className="grid lg:grid-cols-2 gap-4">
            <Field label="Issue Category" required hint={category.note}>
              <div className="relative">
                <select
                  value={form.category}
                  onChange={(e) => patch({ category: e.target.value as typeof form.category })}
                  className={`${fieldCls} appearance-none pr-9`}
                >
                  {ISSUE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </Field>
            <Field label="Priority Level & Countdown Matrix" required>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRIORITY_KEYS.map((k) => {
                  const on = form.priority === k;
                  const meta = PRIORITY_META[k];
                  return (
                    <button
                      key={k}
                      onClick={() => patch({ priority: k })}
                      className={`rounded-lg px-2 py-2.5 text-center cursor-pointer transition-colors border ${
                        on ? 'border-transparent' : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                      style={on ? { background: '#FFDAD6' } : undefined}
                    >
                      <p className={`text-[11.5px] font-bold flex items-center justify-center gap-1 ${on ? 'text-[#BA1A1A]' : 'text-[#101828]'}`}>
                        {on && <span className="w-1.5 h-1.5 rounded-full bg-[#BA1A1A]" />}
                        {meta.label}
                      </p>
                      <p className={`text-[10px] font-semibold mt-0.5 ${on ? 'text-[#BA1A1A]' : 'text-slate-400'}`}>
                        {meta.sla}
                        {on && ' (Active)'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Dedicated Assignee">
              <div className="relative">
                <select value={form.assignee} onChange={(e) => patch({ assignee: e.target.value })} className={`${fieldCls} appearance-none pr-9`}>
                  {ASSIGNEES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </Field>
            <Field label="Resolution Pathway">
              <div className="relative">
                <select value={form.pathway} onChange={(e) => patch({ pathway: e.target.value })} className={`${fieldCls} appearance-none pr-9`}>
                  {RESOLUTION_PATHS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <ShieldCheck className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none" />
              </div>
            </Field>
          </div>
        </SectionCard>

        <SectionCard icon={<FileText className="w-4 h-4 text-[#094777]" />} title="Section C: Incident Details & Omnichannel Actions" aside="Evidence Log">
          <div className="space-y-4">
            <Field label="Ticket Title / Executive Summary" required>
              <input value={form.title} onChange={(e) => patch({ title: e.target.value })} className={fieldCls} />
            </Field>
            <Field label="Incident Description & Customer Statement" required>
              <textarea value={form.description} onChange={(e) => patch({ description: e.target.value })} rows={4} className={`${fieldCls} resize-y`} />
            </Field>
            <Field label={`Evidence & Verification Attachments (${form.files.length} ${form.files.length === 1 ? 'file' : 'files'} attached)`}>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  // Real drops keep the supplied file names; without any, a synthetic evidence_N.jpg is appended.
                  const names = Array.from(e.dataTransfer.files).map((f) => f.name);
                  patch({ files: names.length ? names : [...form.files, `evidence_${form.files.length + 1}.jpg`] });
                }}
                className={`rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  dragOver ? 'border-[#094777] bg-[#094777]/5' : 'border-slate-300 bg-white'
                }`}
              >
                <ArrowDownToLine className="w-5 h-5 mx-auto text-slate-400" />
                <p className="text-[11.5px] font-bold text-slate-600 mt-2">Drop RAW photos or courier POD here</p>
                <p className="text-[10.5px] text-slate-400 mt-0.5">PNG, JPG or PDF up to 25 MB each</p>
                <button onClick={() => patch({ files: [...form.files, `evidence_${form.files.length + 1}.jpg`] })} className={`${rowBtn} mt-3`}>
                  Browse files
                </button>
              </div>
              {form.files.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {form.files.map((f) => (
                    <span key={f} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[10.5px] font-semibold text-slate-600">
                      <Paperclip className="w-3 h-3 text-slate-400" /> {f}
                      <button onClick={() => patch({ files: form.files.filter((x) => x !== f) })} title={`Remove ${f}`} className="text-slate-400 hover:text-[#BA1A1A] cursor-pointer">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </Field>
          </div>
        </SectionCard>
      </div>

      <div className="mt-5">
        {/* The chosen priority's SLA text doubles as the promised response window. */}
        <ModalFoot
          note={
            invalid
              ? 'Resolve the required fields and confirm the customer match before creating the ticket.'
              : `SLA clock starts on creation — ${PRIORITY_META[form.priority].sla.replace('SLA: ', '')} response window.`
          }
        >
          <CancelButton onClick={onClose} label="Discard Draft" />
          <button
            disabled={invalid}
            onClick={() => onCreate({ title: form.title, priority: form.priority, customer: match?.name ?? form.customer, assignee: form.assignee })}
            className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <Plus className="w-3.5 h-3.5" /> Create Ticket &amp; Start SLA
          </button>
        </ModalFoot>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ small modals

function BulkModal({
  rows,
  onClose,
  onRun,
}: {
  rows: ReviewRow[];
  onClose: () => void;
  onRun: (action: 'approve' | 'reject' | 'escalate', ids: string[]) => void;
}) {
  // Every queued row starts selected; the checkboxes prune or restore single ids.
  const [ids, setIds] = useState<string[]>(rows.map((r) => r.id));
  const [action, setAction] = useState<'approve' | 'reject' | 'escalate'>('approve');
  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Modal title="Bulk Moderation" sub="Apply a moderation decision to several queue items at once. Every action is written to the audit log." onClose={onClose} width="max-w-2xl">
      <div className="flex items-center gap-2 mb-3">
        {(['approve', 'reject', 'escalate'] as const).map((a) => (
          <button
            key={a}
            onClick={() => setAction(a)}
            className={action === a ? darkBtn : rowBtn}
          >
            {a === 'approve' ? 'Approve & Publish' : a === 'reject' ? 'Reject' : 'Escalate to Ticket'}
          </button>
        ))}
      </div>
      <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
        {rows.length === 0 && <p className="text-[12px] text-slate-400 px-4 py-8 text-center">Nothing in the queue to moderate.</p>}
        {rows.map((r) => (
          <label key={r.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50">
            <input type="checkbox" checked={ids.includes(r.id)} onChange={() => toggle(r.id)} className="accent-[#094777] w-3.5 h-3.5" />
            <span className="text-[11px] font-bold text-slate-500 w-20 shrink-0">{r.id}</span>
            <span className="text-[12px] font-semibold text-[#101828] truncate">{r.name}</span>
            <span className="text-[11px] text-slate-400 truncate flex-1">{r.title}</span>
            <Chip chip={MOD_META[r.status].chip}>{MOD_META[r.status].label}</Chip>
          </label>
        ))}
      </div>
      <div className="mt-4">
        <ModalFoot note={`${fmtInt(ids.length)} of ${fmtInt(rows.length)} queue items selected.`}>
          <CancelButton onClick={onClose} />
          <button disabled={!ids.length} onClick={() => onRun(action, ids)} className={`${T.solidBtn} disabled:opacity-40 disabled:cursor-not-allowed`}>
            Apply to {fmtInt(ids.length)}
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// Preset rejection reasons shown as radio rows; the first is the dialog default.
const REJECT_REASONS = [
  'Contains prohibited language',
  'Unverifiable purchase',
  'Off-topic or spam',
  'Duplicate of an existing review',
  'Privacy of a third party exposed',
];

function RejectModal({ r, onClose, onConfirm }: { r: ReviewRow; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [note, setNote] = useState('');
  return (
    <Modal title="Reject Review" sub={`${r.id} • ${r.name} — the customer is notified and the review is withheld from the storefront.`} onClose={onClose} width="max-w-lg">
      <div className="space-y-4">
        <Field label="Rejection Reason" required>
          <div className="space-y-2">
            {REJECT_REASONS.map((x) => (
              <button
                key={x}
                onClick={() => setReason(x)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-[12px] font-semibold border cursor-pointer transition-colors flex items-center gap-2 ${
                  reason === x ? 'border-[#094777] bg-[#094777]/5 text-[#094777]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-full border-[5px] ${reason === x ? 'border-[#094777] bg-white' : 'border-slate-200 bg-white'}`} />
                {x}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Note to Customer">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Optional — included in the rejection email." className={`${fieldCls} resize-y`} />
        </Field>
      </div>
      <div className="mt-4">
        <ModalFoot note="This action is reversible from the audit log for 30 days.">
          <CancelButton onClick={onClose} />
          <button
            onClick={() => onConfirm(reason)}
            className="px-4 py-2 bg-[#BA1A1A] hover:bg-[#9a1414] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
          >
            <Ban className="w-3.5 h-3.5" /> Reject Review
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

function EvidenceModal({ r, onClose, showToast }: { r: ReviewRow; onClose: () => void; showToast: (m: string) => void }) {
  return (
    <Modal title="Verification Evidence" sub={`${r.id} • ${r.name} — original uploads retained for the dispute window.`} onClose={onClose} width="max-w-2xl">
      <div className="grid sm:grid-cols-2 gap-4">
        {r.photos.map((p) => {
          const item = catalogItem(p.sku);
          return (
            <figure key={p.file} className="space-y-2">
              <PkgThumb img={item.img} focus={item.focus} alt={p.caption} className="w-full aspect-[4/3] rounded-xl border border-slate-200" />
              <figcaption className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                {p.caption}
                <span className="text-slate-400 font-semibold">{p.file}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <div className="mt-4">
        <ModalFoot note="RAW masters are stored in the evidence locker for 18 months.">
          <CancelButton onClick={onClose} label="Close" />
          <button onClick={() => showToast(`Download queued for ${r.photos.length} RAW files.`)} className={T.solidBtn}>
            <Download className="w-3.5 h-3.5" /> Download RAW
          </button>
        </ModalFoot>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ screen

export default function Reviews({
  showToast,
  onOpenPackages,
  onOpenUsers,
}: {
  showToast: (m: string) => void;
  onOpenPackages?: () => void;
  onOpenUsers?: () => void;
}) {
  // ------------------------------------------------------------------ state and filters
  const [reviews] = useState<ReviewRow[]>(() => ALL_REVIEWS());
  // Per-id moderation edits; the seeded rows themselves are never mutated.
  const [decisions, setDecisions] = useState<Record<string, Partial<ReviewRow>>>({});
  const [q, setQ] = useState('');
  const [pill, setPill] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  // The flagged damaged review (REV-8841) opens expanded on first paint.
  const [openId, setOpenId] = useState<string | null>('REV-8841');
  const [bulk, setBulk] = useState(false);
  const [rejectFor, setRejectFor] = useState<ReviewRow | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<ReviewRow | null>(null);
  const [logFor, setLogFor] = useState<{ open: boolean; review: ReviewRow | null }>({ open: false, review: null });

  // ------------------------------------------------------------------ ticket board state
  const [tickets, setTickets] = useState<Ticket[]>(() => ALL_TICKETS());
  const [tq, setTq] = useState('');
  const [tPill, setTPill] = useState('all');
  const [tSort, setTSort] = useState('sla');
  const [ticketId, setTicketId] = useState('CMP-4091');
  const [tab, setTab] = useState(0);
  const [composer, setComposer] = useState(REPLIES.customer);

  // Shared so the Reply button inside the expanded card can focus the response textarea.
  const replyRef = useRef<HTMLTextAreaElement | null>(null);

  // ------------------------------------------------------------------ derived rows and counts
  // Seed rows with the decision overlay merged in, narrowed by the active pill ('all' = still unpublished).
  const rows = useMemo(
    () =>
      reviews.map((r) => ({ ...r, ...(decisions[r.id] ?? {}) })).filter((r) => (pill === 'all' ? IN_QUEUE.includes(r.status) : MOD_PILLS.find((p) => p.key === pill)!.test(r))),
    [reviews, decisions, pill]
  );

  // Search text, verified-only toggle and the chosen comparator stack on top of the pill rows.
  const filtered = useMemo(() => {
    const cmp = REVIEW_SORTS.find((s) => s.key === sort)!.cmp;
    return rows.filter((r) => (!verifiedOnly || r.verified) && matchesReview(r, q)).sort(cmp);
  }, [rows, q, verifiedOnly, sort]);

  // Pill tallies run over every decided row, including the ones the active pill hides.
  const counts = useMemo(() => {
    const all = reviews.map((r) => ({ ...r, ...(decisions[r.id] ?? {}) }));
    return Object.fromEntries(MOD_PILLS.map((p) => [p.key, all.filter(p.test).length])) as Record<string, number>;
  }, [reviews, decisions]);

  // Ticket board pipeline: pill predicate + text match, then the selected sort.
  const ticketRows = useMemo(() => {
    const cmp = TICKET_SORTS.find((s) => s.key === tSort)!.cmp;
    return tickets.filter((t) => TICKET_PILLS.find((p) => p.key === tPill)!.test(t) && matchesTicket(t, tq)).sort(cmp);
  }, [tickets, tPill, tq, tSort]);

  // Detail selection falls back to the first filtered ticket, then to the first ticket of any.
  const active = tickets.find((t) => t.id === ticketId) ?? ticketRows[0] ?? tickets[0];

  // ------------------------------------------------------------------ action handlers
  // Merges a partial edit into the decisions overlay under the review's id.
  const patchReview = (id: string, patch: Partial<ReviewRow>) => setDecisions((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  // Writes a new bucket plus optional extras; the publish checkbox keeps the current status this way.
  const setStatus = (id: string, status: ReviewRow['status'], extra?: Partial<ReviewRow>) => patchReview(id, { status, ...extra });

  const setReplyFor = (id: string, reply: string) => patchReview(id, { reply });

  const approve = (r: ReviewRow) => {
    setStatus(r.id, 'approved');
    showToast(`${r.id} approved and published to the storefront PDP.`);
  };

  const escalate = (r: ReviewRow) => {
    setLogFor({ open: true, review: r });
  };

  const createTicket = (t: { title: string; priority: PriorityKey; customer: string; assignee: string }) => {
    // New ids start at CMP-4092 and step past every CMP-409x ticket already on the board.
    const n = 4092 + tickets.filter((x) => x.id.startsWith('CMP-409')).length;
    const id = `CMP-${n}`;
    // The mock stamps manual tickets with the seeded escalation's VIP context and starts the SLA clock.
    setTickets((list) => [
      {
        id,
        linked: `Linked to ${logFor.review?.id ?? 'manual intake'}`,
        priority: t.priority,
        title: t.title,
        customer: t.customer,
        tier: 'Obsidian Tier',
        state: 'investigation',
        slaLabel: `${PRIORITY_META[t.priority].hours}h 00m SLA remaining`,
        slaTone: 'breach',
        assignee: t.assignee.split(' (')[0],
        assigneeInitials: t.assignee.split(' (')[0].split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
        orderRef: logFor.review?.orderRef ?? '9842',
        orderValue: 28800,
        product: logFor.review?.product ?? 'The Everyday Matcha Ritual',
        ltv: 142500,
        orders: 4,
        risk: 'Low Risk • VIP Obsidian',
        carrierTrack: '#TRK-881920 (Colombo Exp)',
        events: [
          { kind: 'system', who: 'Concierge Desk', initials: '', at: 'Just now', text: `Just now — ${id} logged manually by ${OPERATOR}; SLA clock started.` },
          { kind: 'customer', who: `${t.customer} (via Storefront Review)`, initials: t.customer.split(' ').map((w) => w[0]).join(''), at: 'Inbound', text: t.title },
        ],
      },
      ...list,
    ]);
    setTicketId(id);
    setLogFor({ open: false, review: null });
    showToast(`#${id} created and assigned to ${t.assignee.split(' (')[0]}.`);
  };

  const runBulk = (action: 'approve' | 'reject' | 'escalate', ids: string[]) => {
    // Approve/reject rewrite every picked id; escalate only opens the intake form for the first one.
    ids.forEach((id) => {
      if (action === 'approve') setStatus(id, 'approved');
      if (action === 'reject') setStatus(id, 'rejected');
    });
    setBulk(false);
    if (action === 'escalate') {
      setLogFor({ open: true, review: reviews.find((r) => r.id === ids[0]) ?? null });
      return;
    }
    showToast(`Bulk moderation applied to ${fmtInt(ids.length)} queue items.`);
  };

  const exportCsv = () => {
    // The two visible tables share one file: reviews first, tickets below, split by a blank line.
    const body = `${auditCsv(filtered, REVIEW_COLUMNS)}\n\n${auditCsv(ticketRows, TICKET_COLUMNS)}`;
    try {
      const blob = new Blob([body], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aethos-reviews-complaints-audit.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      /* download blocked in this browser context */
    }
    showToast(`Audit CSV prepared with ${fmtInt(filtered.length)} reviews and ${fmtInt(ticketRows.length)} tickets.`);
  };

  const k = REVIEWS_KPI;

  // ------------------------------------------------------------------ render
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Reviews & Complaint Resolution Studio"
        sub="Moderate customer product feedback, triage critical complaints, and orchestrate omnichannel resolutions across storefront and logistics nodes."
        actions={
          <>
            <button onClick={exportCsv} className={T.ghostBtn}>
              <Download className="w-3.5 h-3.5" /> Export Audit CSV
            </button>
            <button onClick={() => setBulk(true)} className={T.ghostBtn}>
              <FolderOpen className="w-3.5 h-3.5" /> Bulk Moderation
            </button>
            <button onClick={() => setLogFor({ open: true, review: null })} className={T.solidBtn}>
              <Plus className="w-3.5 h-3.5" /> Log Customer Ticket
            </button>
          </>
        }
      />

      {/* KPI tiles: the pending and escalation tiles count live rows, the rest read the static REVIEWS_KPI numbers. */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Avg Product Rating"
          value={k.avgRating.toFixed(2)}
          unit="/ 5.0"
          left={<span className="flex items-center gap-1 text-emerald-600 font-semibold">{k.momUplift}</span>}
          right={`${fmtInt(k.totalReviews)} total reviews`}
          bar={
            <div className="flex items-center gap-1">
              {RATING_SPLIT.map((p, i) => (
                <span key={i} className="h-1.5 rounded-full" style={{ width: `${p}%`, background: i === 4 ? '#BA1A1A' : '#094777' }} />
              ))}
            </div>
          }
        />
        <StatCard
          label="Pending Moderation"
          value={String(counts.pending + counts.flagged + counts.rejected)}
          inline={<Chip chip="bg-[#FFF0EF] text-[#BA1A1A]">{k.flaggedWords} Flagged Words</Chip>}
          left="SLA Queue Velocity"
          right={k.avgApproval}
          bar={<Bar pct={42} />}
        />
        <StatCard
          label="Active Escalations"
          value={String(tickets.length)}
          inline={<Chip chip="bg-[#EFF1F4] text-[#465261]">{tickets.filter((t) => t.priority === 'critical').length} High Priority</Chip>}
          left="Avg Resolution Time"
          right={k.resolutionTime}
          bar={<Bar pct={32} tone="bg-[#BA1A1A]" />}
        />
        <StatCard
          label="CSAT Grievance Score"
          value={k.csat}
          inline={<span className="text-[11.5px] font-bold text-emerald-600">{k.csatDelta}</span>}
          left="Satisfaction on resolve"
          right={k.csatTarget}
          bar={<Bar pct={94.6} tone="bg-emerald-500" />}
        />
      </div>

      {/* Moderation pills, free-text search and the verified-only toggle narrow the queue below. */}
      <div className={`${T.pad} flex flex-col xl:flex-row xl:items-center gap-3`}>
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {MOD_PILLS.map((p) => (
            <Pill key={p.key} label={p.label} count={counts[p.key]} on={pill === p.key} tone={p.tone} onClick={() => setPill(p.key)} />
          ))}
        </div>
        <div className="flex items-center gap-2 xl:ml-auto">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKU, customer, keyword…" className={`${T.input} !w-64`} />
          </div>
          <button
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`px-3.5 py-2.5 rounded-xl text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 border ${
              verifiedOnly ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Verified Only
          </button>
        </div>
      </div>

      {/* The review queue: exactly one card is expanded at a time (openId), the rest render collapsed. */}
      <div className="space-y-4">
        {filtered.length === 0 && (
          <div className={`${T.card} px-4 py-12 text-center`}>
            <p className="text-xs font-semibold text-slate-600">No reviews match these filters</p>
            <p className="text-[11px] text-slate-400 mt-1">Try clearing the search or switching back to the full queue.</p>
            {/* Empty state offers a one-click reset of all three review filters. */}
            <button onClick={() => { setQ(''); setVerifiedOnly(false); setPill('all'); }} className="mt-3 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer">
              Reset all filters
            </button>
          </div>
        )}
        {filtered.map((r) =>
          openId === r.id ? (
            <ExpandedReview
              key={r.id}
              r={r}
              reply={r.reply}
              setReply={(v) => setReplyFor(r.id, v)}
              publish={r.publish}
              setPublish={(b) => setStatus(r.id, r.status, { publish: b })}
              replyRef={replyRef}
              onApprove={() => approve(r)}
              onReject={() => setRejectFor(r)}
              onEscalate={() => escalate(r)}
              onInspect={() => setEvidenceFor(r)}
              onOpenCustomer={() => (onOpenUsers ? onOpenUsers() : showToast(`Customer profile for ${r.name} opened in Users.`))}
              onOpenPackages={() => (onOpenPackages ? onOpenPackages() : showToast(`${r.sku} opened in Packages.`))}
              onTemplate={(t) => {
                patchReview(r.id, { template: t, reply: templateDraft(t, r) });
                showToast(`${t} loaded into the response draft.`);
              }}
              onSaveDraft={() => showToast(`Merchant response draft saved for ${r.id}.`)}
            />
          ) : (
            <CollapsedReview
              key={r.id}
              r={r}
              onOpen={() => setOpenId(r.id)}
              onApprove={() => approve(r)}
              onReject={() => setRejectFor(r)}
            />
          )
        )}
      </div>

      {/* ------------------------------------------------------------ escalations */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#101828] tracking-tight">Complaint Escalations &amp; Omnichannel Resolution</h3>
          <p className="text-[12px] text-slate-500 mt-0.5">Direct investigation stage linked to negative customer touchpoints</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[12px] font-bold text-slate-600">{fmtInt(tickets.length)} Active Grievances</span>
          <Chip chip="bg-[#FFDAD6] text-[#BA1A1A]" dot="bg-[#BA1A1A]">
            {fmtInt(tickets.filter((t) => t.slaTone === 'breach').length)} Ticket Approaching SLA Breach
          </Chip>
        </div>
      </div>

      {/* Master-detail: the filtered ticket rail on the left, the open ticket's timeline beside it. */}
      <div className="grid xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-4 items-start">
        <div className={`${T.card} p-3 space-y-3`}>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={tq} onChange={(e) => setTq(e.target.value)} placeholder="Filter by Ticket #, Customer or Order…" className={`${T.input} !text-[12px]`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {TICKET_PILLS.map((p) => (
              <Pill key={p.key} label={p.label} count={tickets.filter(p.test).length} on={tPill === p.key} onClick={() => setTPill(p.key)} />
            ))}
            <span className="ml-auto text-[11px] text-slate-500">
              Sort:{' '}
              <select value={tSort} onChange={(e) => setTSort(e.target.value)} className="font-bold text-slate-700 bg-transparent focus:outline-none cursor-pointer">
                {TICKET_SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-0.5">
            {ticketRows.length === 0 && <p className="text-[12px] text-slate-400 text-center py-10">No tickets match this filter.</p>}
            {ticketRows.map((t) => (
              <TicketCard key={t.id} t={t} on={active?.id === t.id} onClick={() => setTicketId(t.id)} />
            ))}
          </div>
        </div>

        {active && (
          <TicketDetail
            t={active}
            tab={tab}
            setTab={setTab}
            composer={composer}
            setComposer={setComposer}
            showToast={showToast}
            onTrack={(id) => showToast(`Carrier tracking feed opened for ${id}.`)}
          />
        )}
      </div>

      {/* The overlays mount only while their own piece of state holds a row or flag. */}
      {bulk && <BulkModal rows={rows.filter((r) => r.status !== 'approved')} onClose={() => setBulk(false)} onRun={runBulk} />}
      {rejectFor && (
        <RejectModal
          r={rejectFor}
          onClose={() => setRejectFor(null)}
          onConfirm={(reason) => {
            setStatus(rejectFor.id, 'rejected');
            setRejectFor(null);
            showToast(`${rejectFor.id} rejected — ${reason.toLowerCase()}.`);
          }}
        />
      )}
      {evidenceFor && <EvidenceModal r={evidenceFor} onClose={() => setEvidenceFor(null)} showToast={showToast} />}
      {logFor.open && <LogTicketModal seedReview={logFor.review} onClose={() => setLogFor({ open: false, review: null })} onCreate={createTicket} />}
    </div>
  );
}
