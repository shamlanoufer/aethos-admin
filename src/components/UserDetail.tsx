// User detail / invite screen of the Aethos admin console, opened from the Users directory (Users.tsx) when a row is
// selected or a new user is invited. With `user === null` it is a blank create form; otherwise it hydrates that User's
// Profile into the role/security, commerce, address, segment and audit panels plus their action modals. State is local
// and every write is mocked through usersData/onPatch - nothing is persisted. It pins its own trail via useCrumbs.
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Ban,
  Building2,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { Avatar, AvatarPicker, CancelButton, Chip, CopyButton, Modal, ModalFoot, T, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';
import { Order } from './ordersData';
import { allOrders } from './refundsData';
import {
  Address,
  CURRENCIES,
  LANGUAGES,
  LIFECYCLE_META,
  Lifecycle,
  Profile,
  SEGMENT_POOL,
  TIER_KEYS,
  TIER_META,
  TierKey,
  User,
  UserEvent,
  USER_NOW,
  aov,
  auditFor,
  joinedLabel,
  photoOf,
  photoOwner,
  profileFor,
  refundRate,
  tokenFor,
} from './usersData';
import { savedItemsForUser, savedOn } from './wishlistData';

// ------------------------------------------------------------------ props and shared formatters

interface Props {
  showToast: (m: string) => void;
  /** null opens a blank invite form; a User opens the edit screen hydrated from that record. */
  user: User | null;
  nextId: string;
  isDuplicate: (email: string) => boolean;
  onCancel: () => void;
  onPatch: (id: string, patch: Partial<User>) => void;
  onCreate: (u: User) => void;
  onDelete: (id: string) => void;
  onOpenOrder: (orderId: string) => void;
}

/** Money to two decimals with US grouping; LTV/AOV are already USD, so no currency conversion happens here. */
const usd2 = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Maps each UserEvent `icon` key to the lucide glyph drawn in the audit ledger. */
const EVENT_ICON = { cart: ShoppingBag, roles: UserCog, pin: MapPin, key: KeyRound, fingerprint: Fingerprint, shield: ShieldCheck, mail: Mail, ban: Ban };

// ------------------------------------------------------------------ presentational sub-components

/** White panel wrapper: a title, optional subtitle, an upper-right badge and any action buttons. */
function Card({ title, sub, badge, actions, children }: { title: string; sub?: string; badge?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`${T.card} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h3>
          {sub && <p className="text-[11px] text-slate-500 mt-1 max-w-md leading-snug">{sub}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-md bg-slate-100 text-slate-500">{badge}</span>
          )}
          {actions}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** Labeled form control; `aside` renders helper buttons (e.g. SMS Opt-in) into the label row. */
function Field({ label, required, aside, children }: { label: string; required?: boolean; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-bold text-slate-700">
          {label}
          {required && <span className="text-rose-500"> *</span>}
        </span>
        {aside}
      </span>
      {children}
    </label>
  );
}

/** Stat tile used by the Commerce Summary grid. */
function MiniStat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-3">
      <p className={T.microLabel}>{label}</p>
      <p className={`text-lg font-extrabold leading-tight mt-1 ${tone ?? 'text-slate-900'}`}>{value}</p>
      {sub && <p className="text-[10px] text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

/** Toggle row with title/body copy, an optional status chip and an aria-labeled switch. */
function SwitchRow({ on, onClick, title, body, chip, chipTone }: { on: boolean; onClick: () => void; title: string; body: string; chip?: string; chipTone?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-2">
          {title}
          {chip && <span className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded ${chipTone}`}>{chip}</span>}
        </p>
        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{body}</p>
      </div>
      <button
        onClick={onClick}
        role="switch"
        aria-checked={on}
        aria-label={title}
        className={`shrink-0 w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${on ? 'bg-[#094777]' : 'bg-slate-300'}`}
      >
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ blank invite state

/** Seed Profile for a new user, so the create form opens empty instead of inheriting a directory row. */
const EMPTY_PROFILE: Profile = {
  first: '',
  last: '',
  email: '',
  phone: '',
  company: '',
  language: '',
  currency: '',
  notes: '',
  smsOptIn: false,
  twoFactor: false,
  backupCodes: 0,
  rotation: false,
  rotationAgo: 'Never updated',
  token: '',
  tokenScope: 'Read / Checkout Scope',
  addresses: [],
  segments: [],
};

export default function UserDetail({ showToast, user, nextId, isDuplicate, onCancel, onPatch, onCreate, onDelete, onOpenOrder }: Props) {
  // user === null is the whole new-vs-existing branch: invites show blank panels and hide the audit and danger cards.
  const isNew = user === null;

  // Pinned trail: Users (clicking it returns to the list), then the account name or "Invite user".
  useCrumbs([{ label: 'Users', onClick: onCancel }, { label: isNew ? 'Invite user' : user?.name ?? 'Account' }]);
  // Form fields hydrate lazily from the record's Profile, so a generated account materializes its details on open.
  const [p, setP] = useState<Profile>(() => (user ? profileFor(user) : EMPTY_PROFILE));
  const [tier, setTier] = useState<TierKey>(user?.tier ?? 'standard');
  const [b2b, setB2b] = useState<boolean>(user?.b2b ?? false);
  const [newActive, setNewActive] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [emailEdit, setEmailEdit] = useState(false);
  const [emailDraft, setEmailDraft] = useState(user?.email ?? '');
  const [impersonate, setImpersonate] = useState(false);
  const [resetPw, setResetPw] = useState(false);
  const [revoke2fa, setRevoke2fa] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  // Working copy of the photo the console is allowed to write: an invite starts blank, an account the console
  // photographed starts from its stored upload. Storefront-mirrored pictures never enter this state.
  const [photo, setPhoto] = useState(user?.avatar ?? '');
  const [photoView, setPhotoView] = useState(false);
  const [segmentDraft, setSegmentDraft] = useState('');
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  // Bumped on each token revoke so tokenFor() yields a fresh (still deterministic) key every time.
  const [tokenSalt, setTokenSalt] = useState(0);
  const [logQuery, setLogQuery] = useState('');
  const [auditFocus, setAuditFocus] = useState<UserEvent | null>(null);
  const [addr, setAddr] = useState({ kind: 'shipping', name: '', line1: '', city: '', region: '', postal: '', country: 'United States', default: true });

  // Latest order is looked up live from refundsData, so the deep link and the audit "Order Placed" row share a record.
  const order: Order | null = useMemo(() => (user && user.orders ? allOrders().find((o) => o.id === user.orderId) ?? null : null), [user]);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  };

  // Prepend an event onto the record's stored list (existing users only); synthetic ids keep the React keys unique.
  const log = (ev: UserEvent) => {
    if (user) onPatch(user.id, { events: [ev, ...(user.events ?? [])] });
  };

  /** Ledger stamps advance one minute past the console clock so chained actions stay ordered. */
  const nowStamp = () => {
    const d = new Date(USER_NOW + (1 + (user?.events?.length ?? 0)) * 60000);
    return `Today, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
  };

  // Active means "not suspended" for a saved account; for an invite it is simply the toggle's default value.
  const active = isNew ? newActive : user!.status !== 'suspended';
  const tierMeta = TIER_META[tier];
  const events = user ? auditFor(user, order) : [];
  // Saved items are read straight off the shared wishlist model; the console mirrors them and writes none of them.
  const savedItems = user ? savedItemsForUser(user.id) : [];
  const visibleEvents = logQuery.trim()
    ? events.filter((e) => `${e.title} ${e.body} ${e.auditId ?? ''}`.toLowerCase().includes(logQuery.trim().toLowerCase()))
    : events;

  // ------------------------------------------------------------------ save / invite guards

  const save = () => {
    // Both names and a well-formed email must pass before anything is written; failures toast and bail out.
    if (!p.first.trim() || !p.last.trim()) {
      showToast('First name and last name are required · nothing saved.');
      return;
    }
    if (!/^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$/.test(p.email)) {
      showToast('Primary email is malformed · nothing saved.');
      return;
    }
    if (user) {
      // Persist the edit onto the existing row; B2B is force-cleared because it only exists on a premium tier.
      onPatch(user.id, {
        name: `${p.first.trim()} ${p.last.trim()}`,
        email: p.email.trim(),
        phone: p.phone,
        tier,
        b2b: b2b && tier !== 'standard',
        profile: p,
        // Only a picture the console staged is rewritten here; a storefront mirror is read-only and stays untouched.
        ...(photoOwner(user) === 'admin' ? { avatar: photo } : {}),
      });
      log({
        id: `${user.id}-save-${Date.now()}`,
        title: 'Administrative Profile Update',
        body: `Record ${user.id} rewritten by Administrator Marcus George · ${p.addresses.length} address${p.addresses.length === 1 ? '' : 'es'} on file`,
        time: nowStamp(),
        tone: 'navy',
        icon: 'roles',
      });
      setDirty(false);
      showToast(`${p.first} ${p.last} saved · directory record updated.`);
      return;
    }
    // Only invites hit the uniqueness check here; existing rows change email through the guarded modal instead.
    if (isDuplicate(p.email.trim())) {
      showToast(`${p.email.trim()} already belongs to another directory record.`);
      return;
    }
    // A fresh invite starts unverified with zero history; only identity, tier and the profile carry the form values.
    const created: User = {
      id: nextId,
      name: `${p.first.trim()} ${p.last.trim()}`,
      email: p.email.trim(),
      phone: p.phone || '+1 (555) 000-0000',
      status: newActive ? 'active' : 'suspended',
      tier,
      b2b: b2b && tier !== 'standard',
      verified: false,
      orders: 0,
      ltv: 0,
      disputes: 0,
      loyalty: 0,
      joinedTs: Date.UTC(2024, 9, 24, 15, 3),
      lastOrderMons: null,
      geo: 'Unresolved, —',
      channel: 'Administrator Console',
      orderId: '',
      orderNum: '',
      orderTs: 0,
      orderValue: 0,
      orderRail: 'No rail attached',
      profile: p,
      // Empty string means "no photo", which photoOf() renders as the monogram; nothing is staged without one.
      avatar: photo,
    };
    onCreate(created);
  };

  // ------------------------------------------------------------------ address and segment writers

  const addAddress = () => {
    // Street and city are required; the recipient falls back to the profile name before an id is minted.
    if (!addr.line1.trim() || !addr.city.trim()) {
      showToast('Street and city are required to register an address.');
      return;
    }
    // New rows are prepended so the address just added sits at the top of the card.
    const next: Address = {
      id: `${user?.id ?? 'new'}-a${p.addresses.length + 1}-${Date.now()}`,
      kind: addr.kind as 'shipping' | 'billing',
      name: addr.name.trim() || `${p.first} ${p.last}`.trim() || 'Untitled Recipient',
      line1: addr.line1.trim(),
      city: addr.city.trim(),
      region: addr.region.trim().toUpperCase() || '—',
      postal: addr.postal.trim() || '00000',
      country: addr.country,
      cass: true,
      mirrors: false,
    };
    setP((prev) => ({ ...prev, addresses: [next, ...prev.addresses] }));
    setDirty(true);
    setAddressOpen(false);
    if (user) {
      log({
        id: `${user.id}-addr-${Date.now()}`,
        title: `${next.kind === 'shipping' ? 'Shipping' : 'Billing'} Destination Added`,
        body: `Registered address: ${next.line1}, ${next.city}, ${next.region} ${next.postal}`,
        time: nowStamp(),
        tone: 'slate',
        icon: 'pin',
      });
    }
    showToast(`${next.line1}, ${next.city} registered as ${next.kind}.`);
  };

  /** Adds or removes a segment by name; membership in the list is itself the on/off test. */
  const toggleSegment = (name: string) => {
    const on = p.segments.includes(name);
    setP((prev) => ({ ...prev, segments: on ? prev.segments.filter((s) => s !== name) : [...prev.segments, name] }));
    setDirty(true);
    showToast(on ? `Removed from “${name}”.` : `Added to “${name}”.`);
  };

  // ------------------------------------------------------------------ render branches (card panels)

  // A saved account's photo is the shopper's own storefront profile: the console mirrors it and can only open the
  // viewer, never replace it. An invite has no mirrored file, so its disc shows whatever the picker stages below.
  const savedPhoto = user ? photoOf(user) : '';
  // Ownership decides the control: a picture the console staged while creating the account may still be replaced,
  // one mirrored from the shopper's own profile is view-only, and an invite starts with nothing.
  const owned = user ? photoOwner(user) : 'none';
  const editable = isNew || owned === 'admin';
  const shownPhoto = editable ? photo : savedPhoto;
  const viewPhoto = shownPhoto !== '';
  /** Two-letter monogram from the typed names, shared by the header disc and the photo panel's fallback. */
  const monogram = (p.first[0] ?? 'N') + (p.last[0] ?? '');
  /**
   * Name to show the photo controls. Built from the typed fields rather than `user` so it works while a new account
   * is still unsaved - an invite has no `user` row to read.
   */
  const displayName = isNew ? 'New account' : `${p.first} ${p.last}`.trim() || 'Untitled Account';

  const header = (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <button onClick={onCancel} title="Back to Users" className="mt-1.5 w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-[#094777] flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <Avatar
          src={shownPhoto}
          initials={monogram}
          tone="bg-[#094777] text-white"
          box="w-11 h-11 text-sm font-extrabold"
          name={displayName}
          onClick={viewPhoto ? () => setPhotoView(true) : undefined}
          title={viewPhoto ? 'View the profile photo' : undefined}
        />
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            {isNew ? 'Add New User' : `${p.first} ${p.last}`.trim() || 'Untitled Account'}
            {!isNew && user?.verified && <BadgeCheck className="w-4 h-4 text-[#094777]" />}
          </h2>
          <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {isNew ? (
              <span>Create a new user account and configure their initial settings.</span>
            ) : (
              <>
                <span>{p.email}</span>
                <span className="text-slate-300">•</span>
                <span className="font-extrabold uppercase tracking-wider text-[#094777]">{tierMeta.badge}</span>
                <span className="text-slate-300">•</span>
                <Chip chip={LIFECYCLE_META[user!.status].chip} dot={LIFECYCLE_META[user!.status].dot}>
                  {LIFECYCLE_META[user!.status].short}
                </Chip>
              </>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {!isNew && (
          <>
            <button onClick={() => setImpersonate(true)} className={T.outlineBtn}>
              <UserCog className="w-3.5 h-3.5" />
              Impersonate User
            </button>
            <button onClick={() => setResetPw(true)} className={T.outlineBtn}>
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Password
            </button>
          </>
        )}
        <CancelButton onClick={onCancel} label={dirty ? 'Discard' : 'Cancel'} />
        <button onClick={save} className={T.solidBtn}>
          <Check className="w-3.5 h-3.5" />
          {isNew ? 'Create User' : 'Save Changes'}
        </button>
      </div>
    </div>
  );

  // Basic Profile & Identity: name, email, phone, company, language, currency and the private admin notes field.
  const profileCard = (
    <Card title="Basic Profile & Identity" sub={isNew ? "Enter the user's personal details and contact information." : 'Core customer attributes, localized preferences, and private account notes.'} badge={isNew ? undefined : 'Required'}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="First Name" required>
          <input value={p.first} onChange={(e) => set('first', e.target.value)} placeholder="Enter first name" className={`${T.input} pl-3`} />
        </Field>
        <Field label="Last Name" required>
          <input value={p.last} onChange={(e) => set('last', e.target.value)} placeholder="Enter last name" className={`${T.input} pl-3`} />
        </Field>
        <Field
          label="Primary Email"
          required
          aside={
            isNew ? undefined : (
              <span className="flex items-center gap-2">
                {user?.verified ? (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                    <BadgeCheck className="w-3 h-3" /> Verified
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-600">Unverified</span>
                )}
                <button
                  onClick={() => {
                    setEmailDraft(p.email);
                    setEmailEdit(true);
                  }}
                  className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer"
                >
                  Change Email
                </button>
              </span>
            )
          }
        >
          <div className="relative">
            <input value={p.email} onChange={(e) => set('email', e.target.value)} placeholder="user@example.com" className={`${T.input} pl-3`} />
            {user?.verified && !isNew && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            )}
          </div>
        </Field>
        <Field
          label="Phone Number"
          aside={
            <button onClick={() => set('smsOptIn', !p.smsOptIn)} className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600 cursor-pointer">
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${p.smsOptIn ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
                <Check className="w-2.5 h-2.5" />
              </span>
              SMS Opt-in
            </button>
          }
        >
          <div className="relative">
            <Smartphone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={p.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+1 (555) 000-0000" className={T.input} />
          </div>
        </Field>
        <Field label="Company / Organization">
          <div className="relative">
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={p.company} onChange={(e) => set('company', e.target.value)} placeholder="Company name" className={T.input} />
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Language">
            <select value={p.language} onChange={(e) => set('language', e.target.value)} className={`${T.select} w-full`}>
              <option value="">Select language</option>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          {!isNew && (
            <Field label="Currency">
              <select value={p.currency} onChange={(e) => set('currency', e.target.value)} className={`${T.select} w-full`}>
                <option value="">Select currency</option>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      </div>
      <div className="mt-4">
        <Field
          label="Profile Photo"
          aside={editable ? undefined : <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">View only</span>}
        >
          {editable ? (
            // The console owns this picture - it staged the upload when the account was created - so replacing it here
            // is honest. It lands on the row only when the account is created or saved.
            <AvatarPicker
              src={photo}
              initials={monogram}
              name={`${p.first} ${p.last}`.trim() || 'New account'}
              onChange={(v) => {
                setPhoto(v);
                setDirty(true);
              }}
              showToast={showToast}
            />
          ) : (
            <span className="flex items-center gap-3">
              <Avatar
                src={savedPhoto}
                initials={monogram}
                tone="bg-[#094777] text-white"
                box="w-16 h-16 text-base font-extrabold"
                name={displayName}
                onClick={viewPhoto ? () => setPhotoView(true) : undefined}
                title={viewPhoto ? 'View the full-size profile photo' : undefined}
              />
              <span className="text-[11px] text-slate-500 max-w-md">
                {savedPhoto
                  ? "Mirrored from the shopper's own storefront account. An administrator can open it but cannot replace it here - only the customer changes their profile picture."
                  : 'No photo on this account. The shopper sets one from their storefront profile; the console has no control that writes it.'}
              </span>
            </span>
          )}
        </Field>
      </div>
      <div className="mt-4">
        <Field label="Internal Backoffice Notes (Private to Admin)">
          <textarea
            value={p.notes}
            onChange={(e) => set('notes', e.target.value)}
            rows={4}
            placeholder="Add any internal notes about this user…"
            className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] resize-y"
          />
        </Field>
        <p className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-3">
          <Lock className="w-3 h-3" />
          Encrypted storage. Visible only to Customer Success and Logistics personnel.
        </p>
      </div>
    </Card>
  );

  // Access & Security: for invites just the tier picker and active switch; for saved users the full permission set -
  // tier with B2B gate, suspension switch, 2FA enrol/revoke, forced password rotation and the client API token.
  const accessCard = isNew ? (
    <Card title="Access & Security">
      <Field label="Assigned Authorization Tier / Role">
        <select value={tier} onChange={(e) => { setTier(e.target.value as TierKey); setDirty(true); }} className={`${T.select} w-full`}>
          <option value="">Select a role…</option>
          {TIER_KEYS.map((k) => (
            <option key={k} value={k}>
              {TIER_META[k].label}
            </option>
          ))}
        </select>
      </Field>
      <div className="mt-4">
        <SwitchRow
          on={active}
          onClick={() => {
            setNewActive((o) => !o);
            showToast(!newActive ? 'Account will be created active.' : 'Account will be created in a suspended state.');
          }}
          title="Account Active"
          body="Enabled by default for new users"
        />
      </div>
    </Card>
  ) : (
    <Card title="Access, Role & Security Permissions" sub="Manage role privileges, session enforcement, and authentication tokens." badge="SRS Compliant">
      <Field label="Assigned Authorization Tier / Role">
        <select
          value={tier}
          onChange={(e) => {
            const next = e.target.value as TierKey;
            setTier(next);
            setB2b(next === 'standard' ? false : b2b);
            setDirty(true);
          }}
          className={`${T.select} w-full`}
        >
          {TIER_KEYS.map((k) => (
            <option key={k} value={k}>
              {k === user?.tier ? `${TIER_META[k].label} (Current - ${TIER_META[k].program})` : `${TIER_META[k].label} · ${TIER_META[k].program}`}
            </option>
          ))}
        </select>
      </Field>
      <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
        <p className="text-[11px] text-slate-600 leading-relaxed">
          {tierMeta.perk}
        </p>
        <button
          onClick={() => {
            // B2B pricing is a VIP-only entitlement, so standard accounts cannot switch it on.
            if (tier === 'standard') {
              showToast('Wholesale / B2B entitlements require a VIP tier first.');
              return;
            }
            setB2b((o) => !o);
            setDirty(true);
            showToast(b2b ? 'Wholesale / B2B flag cleared · line-sheet pricing hidden.' : 'Wholesale / B2B flag set · line-sheet pricing enabled.');
          }}
          className="mt-2.5 flex items-center gap-1.5 text-[10px] font-bold text-slate-600 hover:text-[#094777] cursor-pointer"
        >
          <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${b2b ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-300 text-transparent'}`}>
            <Check className="w-2.5 h-2.5" />
          </span>
          Wholesale / B2B purchasing account
        </button>
      </div>

      <div className="mt-4">
        <SwitchRow
          on={active}
          chip={active ? 'Healthy' : 'Blocked'}
          chipTone={active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}
          title="Account Active"
          body="Allow user to authenticate, interact with storefront cart, and execute checkout transactions."
          onClick={() => {
            // The switch flips between active and suspended, patches the row and writes the matching ledger entry.
            const next: Lifecycle = active ? 'suspended' : 'active';
            onPatch(user!.id, { status: next });
            log({
              id: `${user!.id}-st-${Date.now()}`,
              title: next === 'suspended' ? 'Account Suspended' : 'Account Reactivated',
              body: next === 'suspended' ? 'All active web sessions terminated · checkout blocked by Administrator Marcus George' : 'Checkout and session issuance restored by Administrator Marcus George',
              time: nowStamp(),
              tone: next === 'suspended' ? 'rose' : 'emerald',
              icon: next === 'suspended' ? 'ban' : 'shield',
            });
            showToast(next === 'suspended' ? `${user!.name} suspended · sessions terminated.` : `${user!.name} reactivated · checkout unlocked.`);
          }}
        />
      </div>

      <div className="mt-4 grid sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-slate-900">Two-Factor Authentication (2FA)</p>
            <ShieldCheck className={`w-4 h-4 ${p.twoFactor ? 'text-emerald-600' : 'text-slate-300'}`} />
          </div>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">{p.twoFactor ? 'Enforced via TOTP Authenticator' : 'No authenticator enrolled'}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className={`text-[10px] font-bold ${p.twoFactor ? 'text-emerald-600' : 'text-slate-400'}`}>
              {p.twoFactor ? `Configured (${p.backupCodes} backup code${p.backupCodes === 1 ? '' : 's'} left)` : 'Enrolment required at next sign-in'}
            </span>
            {p.twoFactor ? (
              <button onClick={() => setRevoke2fa(true)} className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer">
                Revoke 2FA
              </button>
            ) : (
              <button
                onClick={() => {
                  setP((prev) => ({ ...prev, twoFactor: true, backupCodes: 6 }));
                  setDirty(true);
                  log({ id: `${user!.id}-2fa-${Date.now()}`, title: 'Two-Factor Enrolled', body: 'TOTP secret issued · 6 backup codes generated by Administrator Marcus George', time: nowStamp(), tone: 'emerald', icon: 'shield' });
                  showToast('TOTP enrolment pushed to the account.');
                }}
                className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer"
              >
                Enroll 2FA
              </button>
            )}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">Force Password Rotation</p>
              <button
                onClick={() => {
                  setP((prev) => ({ ...prev, rotation: !prev.rotation }));
                  setDirty(true);
                  log({ id: `${user!.id}-rot-${Date.now()}`, title: p.rotation ? 'Password Rotation Cleared' : 'Password Rotation Queued', body: p.rotation ? 'Credential prompt withdrawn' : 'Credentials must be updated upon next sign-in', time: nowStamp(), tone: 'slate', icon: 'key' });
                }}
                role="switch"
                aria-checked={p.rotation}
                aria-label="Force Password Rotation"
                className={`shrink-0 w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${p.rotation ? 'bg-[#094777]' : 'bg-slate-300'}`}
              >
                <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${p.rotation ? 'translate-x-5' : ''}`} />
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-snug">Prompt credentials update upon next sign-in</p>
          </div>
          <p className="text-[10px] text-slate-400 mt-3">{p.rotation ? 'Queued for the next authentication challenge.' : p.rotationAgo}</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200/70 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-900">Storefront Client API Access Token</p>
          <span className="text-[10px] font-bold text-slate-400">{p.tokenScope}</span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <code className="flex-1 min-w-[220px] text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 break-all">{p.token}</code>
          <CopyButton text={p.token} showToast={showToast} what="Access token" label="Copy" />
          <button
            onClick={() => {
              // Re-key off a fresh salt so revoking twice in a row yields two distinct tokens.
              const next = `${tokenFor(`${user!.id}-${tokenSalt + 1}`)}`;
              setTokenSalt((s) => s + 1);
              setP((prev) => ({ ...prev, token: next }));
              setDirty(true);
              log({ id: `${user!.id}-tok-${Date.now()}`, title: 'Client Access Token Revoked', body: 'Previous storefront token invalidated · new token issued', time: nowStamp(), tone: 'rose', icon: 'key' });
              showToast('Token revoked · the storefront must re-authenticate with the new key.');
            }}
            className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
          >
            Revoke
          </button>
        </div>
      </div>
    </Card>
  );

  // Commerce Summary: all-zero tiles for an invite, otherwise four MiniStats plus the latest-transaction panel.
  const commerce = (
    <Card
      title="Commerce Summary"
      badge={isNew ? 'New User' : order ? 'Top 5%' : 'Unconverted'}
    >
      {isNew ? (
        <div className="space-y-3">
          {[
            ['Lifetime Value', '$0.00'],
            ['Total Orders', '0 Orders'],
            ['Loyalty Balance', '0 pts'],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <span className={T.microLabel}>{label}</span>
              <span className="text-sm font-extrabold text-slate-900">{value}</span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <MiniStat label="Lifetime Value" value={usd2(user!.ltv)} sub={order ? `+${10 + (user!.orders % 9)}% vs avg VIP` : 'Awaiting first checkout'} tone="text-[#094777]" />
            <MiniStat label="Total Orders" value={`${fmtInt(user!.orders)} Orders`} sub={`AOV: ${usd2(aov(user!))}`} />
            <MiniStat label="Refund Rate" value={`${refundRate(user!).toFixed(1)}%`} sub={`${user!.disputes} dispute${user!.disputes === 1 ? '' : 's'} on record`} tone={user!.disputes ? 'text-rose-600' : 'text-emerald-600'} />
            <MiniStat label="Loyalty Balance" value={`${fmtInt(user!.loyalty)} pts`} sub={`${tierMeta.label} Multiplier`} />
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">{order ? 'Latest Transaction' : 'Checkout Activity'}</p>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${order ? 'bg-[#094777]/10 text-[#094777]' : 'bg-slate-200/70 text-slate-500'}`}>
                {order ? 'Processing' : 'Awaiting First Order'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {order ? `Order ${user!.orderNum} · ${joinedLabel(order.ts)}` : 'No checkout on record for this account yet'}
            </p>
            <button
              onClick={() => (order ? onOpenOrder(user!.orderId) : showToast('This account has no captured order to open.'))}
              className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-[#094777] hover:underline cursor-pointer"
            >
              View Order Details
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Saved items: what this shopper has asked to keep, mirrored read-only off the shared wishlist model. */}
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">Saved Items</p>
              <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded ${savedItems.length ? 'bg-[#094777]/10 text-[#094777]' : 'bg-slate-200/70 text-slate-500'}`}>
                {savedItems.length} saved
              </span>
            </div>
            {savedItems.length === 0 ? (
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">This shopper has nothing saved on their wishlist right now.</p>
            ) : (
              <ul className="mt-2.5 space-y-1.5">
                {savedItems.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-slate-700 min-w-0 truncate" title={e.productTitle}>{e.productTitle}</span>
                    <span className="text-slate-400 shrink-0 whitespace-nowrap">Saved {savedOn(e.savedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-start gap-1.5 text-[10px] text-slate-400 mt-3 leading-snug">
              <Lock className="w-3 h-3 mt-0.5 shrink-0" />
              Mirrored from the shopper's own storefront wishlist. The console reads this demand but adds and removes none of it - only the customer edits their saved items.
            </p>
          </div>
        </>
      )}
    </Card>
  );

  // Addresses on File: the profile's saved destinations, each with a make-default / remove action.
  const addresses = (
    <Card
      title="Addresses on File"
      actions={
        <button onClick={() => setAddressOpen(true)} className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer flex items-center gap-1">
          <Plus className="w-3 h-3" />
          Add Address
        </button>
      }
    >
      {p.addresses.length === 0 ? (
        <p className="text-[11px] text-slate-400 bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-3">No addresses added yet.</p>
      ) : (
        <div className="space-y-3">
          {p.addresses.map((a) => (
            <div key={a.id} className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
              <div className="flex items-start justify-between gap-2">
                <p className={T.microLabel}>{a.kind === 'shipping' ? 'Default Shipping' : 'Default Billing'}</p>
                {a.mirrors ? (
                  <span className="text-[10px] font-bold text-slate-500">Same as Shipping</span>
                ) : (
                  a.cass && (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                      <BadgeCheck className="w-3 h-3" /> USPS CASS
                    </span>
                  )
                )}
              </div>
              <p className="text-xs font-bold text-slate-900 mt-1.5">{a.name}</p>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                {a.line1}
                <br />
                {a.city}, {a.region} {a.postal}
                <br />
                {a.country}
              </p>
              {!a.mirrors && (
                <div className="mt-2.5 flex items-center gap-3">
                  <button
                    onClick={() => {
                      // Flip just this row's kind; the shipping and billing default slots effectively swap.
                      setP((prev) => ({ ...prev, addresses: prev.addresses.map((x) => (x.id === a.id ? { ...x, kind: x.kind === 'shipping' ? 'billing' : 'shipping' } : x)) }));
                      setDirty(true);
                      showToast(`${a.name} switched to ${a.kind === 'shipping' ? 'billing' : 'shipping'} default.`);
                    }}
                    className="text-[10px] font-bold text-[#094777] hover:underline cursor-pointer"
                  >
                    Make {a.kind === 'shipping' ? 'Billing' : 'Shipping'} Default
                  </button>
                  <button
                    onClick={() => {
                      setP((prev) => ({ ...prev, addresses: prev.addresses.filter((x) => x.id !== a.id) }));
                      setDirty(true);
                      showToast('Address removed from the account.');
                    }}
                    className="flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
          <p className="text-[10px] text-slate-400 leading-relaxed">
            {p.addresses.find((a) => a.mirrors) ? 'Mirrors primary shipping location for auto-reconciliation.' : 'Each address is CASS-validated before it reaches the courier manifest.'}
          </p>
        </div>
      )}
    </Card>
  );

  // Customer Segments: removable chips, an add-by-name field, and a one-click suggested-segment picker.
  const segments = (
    <Card
      title="Customer Segments"
      actions={<span className="text-[10px] font-bold text-slate-400">{p.segments.length} Assigned</span>}
    >
      {p.segments.length === 0 && isNew ? (
        <p className="text-[11px] text-slate-400 bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-3">No segments assigned.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {p.segments.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-full pl-2.5 pr-1.5 py-1">
                {s}
                <button onClick={() => toggleSegment(s)} title={`Remove ${s}`} className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {p.segments.length === 0 && <span className="text-[11px] text-slate-400">No segments assigned.</span>}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={segmentDraft}
              onChange={(e) => setSegmentDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const v = segmentDraft.trim();
                if (!v) return;
                if (p.segments.includes(v)) {
                  showToast(`“${v}” is already assigned.`);
                  return;
                }
                setP((prev) => ({ ...prev, segments: [...prev.segments, v] }));
                setDirty(true);
                setSegmentDraft('');
                showToast(`Added to “${v}”.`);
              }}
              placeholder="Type segment and press enter…"
              className={`${T.input} pl-3 flex-1`}
            />
            <button
              onClick={() => {
                // Add the first published segment not already assigned to this account.
                const next = SEGMENT_POOL.find((s) => !p.segments.includes(s));
                if (!next) {
                  showToast('Every published segment is already assigned.');
                  return;
                }
                toggleSegment(next);
              }}
              title="Add a suggested segment"
              className="w-9 h-9 rounded-xl border border-slate-200 text-slate-500 hover:text-[#094777] hover:border-[#094777]/40 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </Card>
  );

  // Danger Zone (saved users only): suspend / reactivate and the name-typed GDPR erasure flow.
  const danger = (
    <div className={`${T.card} p-5 sm:p-6 border-rose-200/70`}>
      <h3 className="text-sm font-bold text-rose-600 tracking-tight">Danger Zone</h3>
      <p className="text-[11px] text-slate-500 mt-1">Destructive operations affecting authentication &amp; legal records.</p>
      <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3.5">
        <p className="text-xs font-bold text-slate-900">Temporarily Suspend Account</p>
        <p className="text-[11px] text-slate-500 mt-1 leading-snug">Instantly terminates active web sessions and prevents checkout.</p>
        <button
          onClick={() => {
            // Mirrors the Access switch from this card: a suspended account reactivates, otherwise it suspends.
            if (user!.status === 'suspended') {
              onPatch(user!.id, { status: 'active' });
              log({ id: `${user!.id}-uns-${Date.now()}`, title: 'Account Reactivated', body: 'Checkout and session issuance restored by Administrator Marcus George', time: nowStamp(), tone: 'emerald', icon: 'shield' });
              showToast(`${user!.name} reactivated · checkout unlocked.`);
              return;
            }
            onPatch(user!.id, { status: 'suspended' });
            log({ id: `${user!.id}-sus-${Date.now()}`, title: 'Account Suspended', body: 'All active web sessions terminated · checkout blocked by Administrator Marcus George', time: nowStamp(), tone: 'rose', icon: 'ban' });
            showToast(`${user!.name} suspended · sessions terminated.`);
          }}
          className="mt-3 w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          {user?.status === 'suspended' ? `Reactivate ${user.name}` : `Suspend ${user?.name ?? 'this account'}`}
        </button>
      </div>
      <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5">
        <p className="text-xs font-bold text-rose-600">Permanent GDPR Erasure</p>
        <p className="text-[11px] text-slate-600 mt-1 leading-snug">Anonymize billing records, erase personal telemetry, and scrub account data permanently.</p>
        <button onClick={() => setEraseOpen(true)} className="mt-3 w-full px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer">
          Permanently Delete &amp; Anonymize
        </button>
      </div>
    </div>
  );

  // Audit ledger (saved users only): a query filter plus a client-side CSV export of every visible event.
  const audit = (
    <Card
      title="Activity & Cryptographic Audit Log"
      sub="Tamper-evident system ledger tracking authentication, administrative changes, and checkouts."
      actions={
        <button
          onClick={() => {
            // Quote and double-escape each cell, then join header + rows with newlines for the CSV blob.
            const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
            const csv = ['"Event","Detail","Timestamp (UTC)","Audit ID"', ...events.map((e) => [esc(e.title), esc(e.body), esc(e.time), esc(e.auditId ?? '')].join(','))].join('\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${user!.id}-audit-log.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showToast(`Exported ${fmtInt(events.length)} audit ${events.length === 1 ? 'entry' : 'entries'} as CSV.`);
          }}
          className={T.ghostBtn}
        >
          <Download className="w-3.5 h-3.5" />
          Export Audit Log (CSV)
        </button>
      }
    >
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={logQuery} onChange={(e) => setLogQuery(e.target.value)} placeholder="Filter ledger by audit ID, IP, or event type…" className={T.input} />
      </div>
      <div className="mt-4 space-y-2.5">
        {visibleEvents.map((e) => {
          const Icon = EVENT_ICON[e.icon];
          return (
            <div key={e.id} className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  e.tone === 'emerald' ? 'bg-emerald-100 text-emerald-700' : e.tone === 'rose' ? 'bg-rose-100 text-rose-700' : e.tone === 'navy' ? 'bg-[#094777]/10 text-[#094777]' : 'bg-slate-200/70 text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">{e.title}</p>
                  <span className="flex items-center gap-1 text-[10px] text-slate-400">
                    <Clock className="w-3 h-3" />
                    {e.time}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {e.body.split(' · ').map((part, i) =>
                    part.startsWith('Audit ID') ? (
                      <button key={i} onClick={() => setAuditFocus(e)} className="text-[#094777] font-semibold hover:underline cursor-pointer">
                        {part.replace('Audit ID ', '')}
                      </button>
                    ) : (
                      <span key={i}>{i > 0 && ' · '}{part}</span>
                    )
                  )}
                </p>
              </div>
            </div>
          );
        })}
        {visibleEvents.length === 0 && (
          <p className="text-[11px] text-slate-400 text-center py-6">No ledger entry matches “{logQuery}”.</p>
        )}
      </div>
    </Card>
  );

  // Two columns of panels below the header, then the action modals; each modal mounts only while its flag is set.
  return (
    <div className="space-y-6 pb-10">
      {header}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {profileCard}
          {accessCard}
          {!isNew && audit}
        </div>
        <div className="space-y-6">
          {commerce}
          {addresses}
          {segments}
          {!isNew && danger}
        </div>
      </div>

      {emailEdit && (
        <Modal title="Change Primary Email" sub="The new address must re-pass verification before transactional mail resumes." onClose={() => setEmailEdit(false)} width="max-w-lg">
          <Field label="New Email Address" required>
            <input value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} className={`${T.input} pl-3`} placeholder="name@domain.com" />
          </Field>
          <p className="text-[10px] text-slate-400 mt-2">Current address: {p.email}</p>
          <ModalFoot note="A verification challenge is dispatched immediately.">
            <CancelButton onClick={() => setEmailEdit(false)} />
            <button
              onClick={() => {
                const next = emailDraft.trim();
                if (!/^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$/.test(next)) {
                  showToast('That address is not a valid email · nothing changed.');
                  return;
                }
                if (isDuplicate(next)) {
                  showToast(`${next} already belongs to another directory record.`);
                  return;
                }
                set('email', next);
                if (user) {
                  onPatch(user.id, { verified: false });
                  log({ id: `${user.id}-em-${Date.now()}`, title: 'Primary Email Changed', body: `Address rewritten to ${next} · verification challenge dispatched by Administrator Marcus George`, time: nowStamp(), tone: 'amber', icon: 'mail' });
                }
                setEmailEdit(false);
                showToast(`${next} saved · verification pending.`);
              }}
              className={T.solidBtn}
            >
              Update Email
            </button>
          </ModalFoot>
        </Modal>
      )}

      {impersonate && (
        <Modal title="Impersonate Session" sub="Support impersonation opens a read-only storefront session that never captures payment." onClose={() => setImpersonate(false)} width="max-w-lg">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Every action taken inside <b>{p.email}</b>&apos;s session is written to the audit ledger with your operator ID. Cart contents and saved addresses are visible; card tokens are not.
            </p>
          </div>
          <ModalFoot note="Sessions expire after 30 minutes of inactivity.">
            <CancelButton onClick={() => setImpersonate(false)} />
            <button
              onClick={() => {
                setImpersonate(false);
                log({ id: `${user!.id}-imp-${Date.now()}`, title: 'Support Impersonation Started', body: 'Read-only storefront session issued to Administrator Marcus George · 30 minute lease', time: nowStamp(), tone: 'navy', icon: 'shield' });
                showToast(`Impersonation session opened for ${p.email}.`);
              }}
              className={T.solidBtn}
            >
              Start Impersonation
            </button>
          </ModalFoot>
        </Modal>
      )}

      {resetPw && (
        <Modal title="Reset Password" sub="Issue a single-use credential link and invalidate every existing session." onClose={() => setResetPw(false)} width="max-w-lg">
          <div className="space-y-2.5">
            {[
              ['Deliver To', p.email],
              ['Link Validity', '60 minutes · single use'],
              ['Sessions', 'All active tokens revoked'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 text-[11px] bg-slate-50 border border-slate-200/70 rounded-lg px-3.5 py-2.5">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[9px]">{k}</span>
                <span className="font-semibold text-slate-800 break-all text-right">{v}</span>
              </div>
            ))}
          </div>
          <ModalFoot note="The account keeps its current tier and loyalty balance.">
            <CancelButton onClick={() => setResetPw(false)} />
            <button
              onClick={() => {
                setResetPw(false);
                log({ id: `${user!.id}-rp-${Date.now()}`, title: 'Password Reset Dispatched', body: `Single-use credential link sent to ${p.email} · prior sessions revoked`, time: nowStamp(), tone: 'amber', icon: 'key' });
                showToast(`Reset link dispatched to ${p.email}.`);
              }}
              className={T.solidBtn}
            >
              Send Reset Link
            </button>
          </ModalFoot>
        </Modal>
      )}

      {revoke2fa && (
        <Modal title="Revoke Two-Factor Authentication" sub="The account will fall back to password-only sign-in until an authenticator is re-enrolled." onClose={() => setRevoke2fa(false)} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">{p.backupCodes} backup code{p.backupCodes === 1 ? '' : 's'} and the enrolled TOTP secret are destroyed. This action is recorded against your operator ID.</p>
          </div>
          <ModalFoot note="Required for regulated accounts before any checkout.">
            <CancelButton onClick={() => setRevoke2fa(false)} />
            <button
              onClick={() => {
                setP((prev) => ({ ...prev, twoFactor: false, backupCodes: 0 }));
                setDirty(true);
                setRevoke2fa(false);
                log({ id: `${user!.id}-2far-${Date.now()}`, title: 'Two-Factor Revoked', body: 'TOTP secret and backup codes destroyed by Administrator Marcus George', time: nowStamp(), tone: 'rose', icon: 'shield' });
                showToast('2FA revoked · password-only sign-in enforced.');
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-2"
            >
              Revoke 2FA
            </button>
          </ModalFoot>
        </Modal>
      )}

      {addressOpen && (
        <Modal title="Add Address" sub="Register a courier destination for this account." onClose={() => setAddressOpen(false)} width="max-w-xl">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Address Type">
              <select value={addr.kind} onChange={(e) => setAddr({ ...addr, kind: e.target.value })} className={`${T.select} w-full`}>
                <option value="shipping">Shipping</option>
                <option value="billing">Billing</option>
              </select>
            </Field>
            <Field label="Recipient">
              <input value={addr.name} onChange={(e) => setAddr({ ...addr, name: e.target.value })} placeholder={`${p.first} ${p.last}`.trim() || 'Full name'} className={`${T.input} pl-3`} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Street Address" required>
                <input value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} placeholder="742 Evergreen Terrace" className={`${T.input} pl-3`} />
              </Field>
            </div>
            <Field label="City" required>
              <input value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} placeholder="Springfield" className={`${T.input} pl-3`} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Region">
                <input value={addr.region} onChange={(e) => setAddr({ ...addr, region: e.target.value })} placeholder="OR" className={`${T.input} pl-3`} />
              </Field>
              <Field label="Postal">
                <input value={addr.postal} onChange={(e) => setAddr({ ...addr, postal: e.target.value })} placeholder="97477" className={`${T.input} pl-3`} />
              </Field>
            </div>
          </div>
          <ModalFoot note="Addresses are CASS-validated before they reach the courier manifest.">
            <CancelButton onClick={() => setAddressOpen(false)} />
            <button onClick={addAddress} className={T.solidBtn}>
              <Plus className="w-3.5 h-3.5" />
              Save Address
            </button>
          </ModalFoot>
        </Modal>
      )}

      {eraseOpen && (
        <Modal title="Permanent GDPR Erasure" sub="Anonymize billing records, erase telemetry, and scrub this account from every system." onClose={() => { setEraseOpen(false); setEraseText(''); }} width="max-w-lg">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {fmtInt(user!.orders)} historical order{user!.orders === 1 ? '' : 's'} totalling {usd2(user!.ltv)} will be detached from <b>{user!.name}</b>. Financial ledgers keep an anonymized row for statutory retention. This cannot be undone.
            </p>
          </div>
          <div className="mt-4">
            <Field label={`Type “${user!.name}” to confirm`} required>
              <input value={eraseText} onChange={(e) => setEraseText(e.target.value)} placeholder={user!.name} className={`${T.input} pl-3`} />
            </Field>
          </div>
          <ModalFoot note="Operator ID and timestamp are written to the compliance ledger.">
            <CancelButton onClick={() => { setEraseOpen(false); setEraseText(''); }} />
            <button
              disabled={eraseText.trim().toLowerCase() !== user!.name.toLowerCase()}
              onClick={() => {
                const name = user!.name;
                setEraseOpen(false);
                setEraseText('');
                onDelete(user!.id);
                showToast(`${name} anonymized and removed · ${fmtInt(user!.orders)} order${user!.orders === 1 ? '' : 's'} detached from the ledger.`);
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              Permanently Delete &amp; Anonymize
            </button>
          </ModalFoot>
        </Modal>
      )}

      {auditFocus && (
        <Modal title="Ledger Record" sub="Tamper-evident entry as written to the cryptographic audit chain." onClose={() => setAuditFocus(null)} width="max-w-lg">
          <div className="space-y-2.5">
            {[
              ['Audit ID', auditFocus.auditId ?? auditFocus.id],
              ['Event', auditFocus.title],
              ['Recorded', auditFocus.time],
              ['Actor', 'Marcus George · Super Admin'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 text-[11px] bg-slate-50 border border-slate-200/70 rounded-lg px-3.5 py-2.5">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[9px]">{k}</span>
                <span className="font-semibold text-slate-800 text-right break-all">{v}</span>
              </div>
            ))}
            <div className="rounded-lg bg-slate-900 text-slate-100 px-3.5 py-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Payload Hash</p>
              <code className="text-[10px] font-mono break-all leading-relaxed">{tokenFor(auditFocus.id)}</code>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{auditFocus.body}</p>
          </div>
          <ModalFoot note="Entries are append-only and verified hourly against the relay signature.">
            <button
              onClick={() => {
                const url = URL.createObjectURL(new Blob([JSON.stringify(auditFocus, null, 2)], { type: 'application/json' }));
                const a = document.createElement('a');
                a.href = url;
                a.download = `${auditFocus.auditId ?? auditFocus.id}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast('Ledger record downloaded.');
              }}
              className={T.ghostBtn}
            >
              <Download className="w-3.5 h-3.5" />
              Download Record
            </button>
            <button
              onClick={() => {
                try {
                  navigator.clipboard?.writeText(`${auditFocus.time} · ${auditFocus.title} · ${auditFocus.body}`);
                } catch {
                  /* clipboard blocked */
                }
                showToast('Ledger entry copied to clipboard.');
              }}
              className={T.outlineBtn}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Entry
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* Same viewer for both ownership cases; only the caption changes, since a mirrored picture and a console-staged
          one are different promises about who can replace it. */}
      {photoView && shownPhoto !== '' && (
        <Modal title="Profile Photo" sub={`${displayName}${isNew ? '' : ` · ${p.email}`}`} onClose={() => setPhotoView(false)} width="max-w-md">
          <div className="flex flex-col items-center gap-4 py-2">
            <img src={shownPhoto} alt={`${displayName} profile photo`} className="w-44 h-44 rounded-full object-cover border border-slate-200" />
            <p className="text-[11px] text-slate-500 text-center max-w-sm">
              {editable
                ? 'Staged by the console while this account was set up. Replace or remove it from the Profile Photo field; nothing lands on the account until the record is saved.'
                : "Read-only mirror of the picture on the customer's own storefront account. Replacing it here would overwrite a choice the customer made, so the console offers no control that does."}
            </p>
          </div>
          <ModalFoot note={editable ? 'The photo is written with the account when you save.' : 'The account keeps whatever photo the storefront holds.'}>
            <button onClick={() => setPhotoView(false)} className={T.solidBtn}>
              <Check className="w-3.5 h-3.5" />
              Close
            </button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
