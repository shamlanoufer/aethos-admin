// 'Create New Admin User' page of the Aethos admin console, opened from the Roles directory when the
// header's Create New User button is pressed. It replaces the whole list (a page swap, not a modal),
// pins its own trail through useCrumbs, and validates the invite form before handing a finished Staff
// record back to Roles.tsx via onCreate. Every field is local state - nothing is persisted and no mail
// is sent; the temporary password only ever lives in this component.
import React, { useState } from 'react';
import { Check, Eye, EyeOff, Send } from 'lucide-react';
import { AvatarPicker, CancelButton, FormField, FormSection, PageHeader, T, Toggle, fmtInt } from './ui';
import { useCrumbs } from './Crumbs';
import {
  JOB_ROLES,
  PERMISSIONS,
  ROLES_NOW,
  SCOPES,
  STATUS_KEYS,
  STATUS_META,
  Staff,
  StaffStatus,
  TIERS,
  TierKey,
  initialsOf,
  phoneOk,
  scopeOf,
} from './rolesData';

// ------------------------------------------------------------------ props

interface Props {
  showToast: (msg: string) => void;
  /** Returns to the roster list; also wired to the first crumb and the Cancel button. */
  onCancel: () => void;
  /** Roster email probe so an invite cannot shadow an existing login. */
  isDuplicate: (email: string) => boolean;
  nextId: string;
  nextBadge: string;
  onCreate: (s: Staff) => void;
}

// ------------------------------------------------------------------ blank record and validation

/** The invite starts empty; only the scope (HQ master), status (active) and badge carry mock defaults. */
const EMPTY = {
  name: '',
  email: '',
  username: '',
  password: '',
  job: '',
  phone: '',
  badge: '',
  avatar: '',
  role: '' as '' | TierKey,
  status: 'active' as StaffStatus,
  scope: 'hq',
};

/** Mock rule: at least 8 characters and one digit. */
const passwordOk = (v: string) => v.length >= 8 && /[0-9]/.test(v);
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// ------------------------------------------------------------------ page

export default function RoleCreate({ showToast, onCancel, isDuplicate, nextId, nextBadge, onCreate }: Props) {
  useCrumbs([{ label: 'Roles & Permissions', onClick: onCancel }, { label: 'Create New Admin User' }]);

  // The badge number is issued up-front so the operator can write it onto the physical card.
  const [form, setForm] = useState({ ...EMPTY, badge: nextBadge });
  const [permissions, setPermissions] = useState<string[]>([]);
  const [mfa, setMfa] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [touched, setTouched] = useState(false);

  // One writer for every text/select field so the JSX below stays a plain mapping of the EMPTY shape.
  const set = (key: keyof typeof EMPTY, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const scope = scopeOf(form.scope);
  const tier = form.role ? TIERS.find((t) => t.key === form.role)! : null;
  // Privileges outside the chosen tier's ceiling are locked, so the panel narrows as the role changes.
  const ceiling = tier?.ceiling ?? [];
  const granted = permissions.filter((k) => ceiling.includes(k));

  const errors = {
    name: form.name.trim() ? '' : 'Full legal name is required.',
    email: !form.email.trim()
      ? 'Email address is required.'
      : !emailOk(form.email.trim())
      ? 'Enter a valid email address.'
      : isDuplicate(form.email.trim())
      ? 'Another roster record already uses this email.'
      : '',
    username: form.username.trim() ? '' : 'Username is required.',
    password: !form.password ? 'Temporary password is required.' : !passwordOk(form.password) ? 'Use at least 8 characters and 1 number.' : '',
    job: form.job ? '' : 'Select a job title.',
    phone: !form.phone.trim() ? 'Phone number is required.' : !phoneOk(form.phone.trim()) ? 'Enter at least 7 digits, e.g. +1 (212) 555-0100.' : '',
    badge: form.badge.trim() ? '' : 'Badge ID is required.',
    role: tier ? '' : 'Select a clearance role.',
  };
  const valid = !errors.name && !errors.email && !errors.username && !errors.password && !errors.job && !errors.phone && !errors.badge && !errors.role;

  const togglePerm = (key: string) => setPermissions((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  // "Select Recommended Defaults" copies the tier's recommended list, filtered to what its ceiling allows.
  const applyRecommended = () => {
    if (!tier) return;
    setPermissions(tier.recommended.filter((k) => tier.ceiling.includes(k)));
    showToast(`Applied ${tier.short} recommended defaults · ${fmtInt(tier.recommended.length)} privileges selected.`);
  };

  const submit = () => {
    setTouched(true);
    if (!valid || !tier) return;
    onCreate({
      id: nextId,
      name: form.name.trim(),
      email: form.email.trim(),
      username: form.username.trim(),
      role: form.job,
      tier: tier.key,
      store: scope.label,
      phone: form.phone.trim(),
      badge: form.badge.trim(),
      status: form.status,
      verified: false,
      permissions: granted,
      mfa,
      lastActive: ROLES_NOW,
      // The picked photo is a base64 data URL held in this record only - no storage backend is involved.
      avatar: form.avatar,
    });
  };

  return (
    <div className="space-y-6 pb-10">
      {/* ------------------------------------------------------------------ header with the commit/cancel pair */}
      <PageHeader
        title="Create New Admin User"
        sub="Invite an operator to the console, set their clearance tier, and scope them to a store or region."
        actions={
          <>
            <CancelButton onClick={onCancel} label="Cancel" />
            <button onClick={submit} className={T.solidBtn}>
              <Send className="w-3.5 h-3.5" />
              Create User
            </button>
          </>
        }
      />

      {/* ------------------------------------------------------------------ invite form card */}
      <div className={`${T.card} p-5 sm:p-6`}>
        <div className="space-y-5">
          <FormSection title="Account">
            <FormField label="Full Legal Name" required error={touched ? errors.name : ''}>
              <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Alexander Vance" className={`${T.input} pl-3`} />
            </FormField>

            <FormField label="Email Address" required error={touched ? errors.email : ''}>
              <input value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="e.g. a.vance@aethos.com" className={`${T.input} pl-3`} />
            </FormField>

            <FormField label="Username" required error={touched ? errors.username : ''}>
              <input value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="e.g. avance" className={`${T.input} pl-3`} />
            </FormField>

            <FormField label="Temporary Password" required error={touched ? errors.password : ''} hint="Min. 8 chars with at least 1 number">
              <span className="relative block">
                <input
                  type={reveal ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                  className={`${T.input} pr-11`}
                />
                {/* Eye toggles the same input's type; it never logs or copies the value. */}
                <button
                  onClick={() => setReveal((o) => !o)}
                  title={reveal ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-[#094777] flex items-center justify-center cursor-pointer"
                >
                  {reveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </span>
            </FormField>
          </FormSection>

          <FormSection title="Employment">
            {/* Not a FormField: a <label> would forward every click to the picker's hidden file input. */}
            <div className="sm:col-span-2 flex items-center gap-4">
              <span className="text-[11px] font-bold text-slate-700 w-[84px] shrink-0">Profile Photo</span>
              <AvatarPicker
                src={form.avatar}
                initials={initialsOf(form.name)}
                name={form.name.trim() || 'New operator'}
                onChange={(next) => set('avatar', next)}
                showToast={showToast}
              />
            </div>

            <FormField label="Job Title" required error={touched ? errors.job : ''}>
              <select value={form.job} onChange={(e) => set('job', e.target.value)} className={T.select}>
                <option value="">Select Job Title</option>
                {JOB_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Phone Number" required error={touched ? errors.phone : ''} hint="Store switchboard or direct line">
              <input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+1 (212) 555-0100" className={`${T.input} pl-3`} />
            </FormField>

            <FormField label="Badge ID" required error={touched ? errors.badge : ''} hint="Printed on the access card issued at onboarding">
              <input value={form.badge} onChange={(e) => set('badge', e.target.value)} className={`${T.input} pl-3 font-mono`} />
            </FormField>

            {/* The two scope chips ride inside the field so the band grid stays aligned. */}
            <FormField label="Store / Scope Assignment" required>
              <select value={form.scope} onChange={(e) => set('scope', e.target.value)} className={T.select}>
                {SCOPES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span className="flex flex-wrap items-center gap-2 mt-2">
                <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">{scope.badge}</span>
                <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">{fmtInt(scope.nodes)} Sub-Nodes</span>
              </span>
            </FormField>
          </FormSection>

          <FormSection title="Access control">
            <FormField label="System Clearance Role" required error={touched ? errors.role : ''} hint={tier ? `Ceiling: ${fmtInt(ceiling.length)} of ${fmtInt(PERMISSIONS.length)} privileges` : undefined}>
              <select value={form.role} onChange={(e) => set('role', e.target.value)} className={T.select}>
                <option value="">Select Clearance Role</option>
                {TIERS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Initial Account Status">
              <select value={form.status} onChange={(e) => set('status', e.target.value)} className={T.select}>
                {STATUS_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {STATUS_META[k].label}
                  </option>
                ))}
              </select>
            </FormField>

            {/* ------------------------------------------------------------------ privilege panel */}
            <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={T.microLabel}>Access Control Privileges</span>
                <button
                  onClick={applyRecommended}
                  disabled={!tier}
                  className="text-[11px] font-bold text-[#f49320] hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline"
                >
                  Select Recommended Defaults
                </button>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PERMISSIONS.map((p) => {
                  const locked = !ceiling.includes(p.key);
                  return (
                    <span
                      key={p.key}
                      className={`rounded-xl border px-3.5 py-3 ${
                        granted.includes(p.key) ? 'border-[#094777]/40 bg-[#094777]/[0.04]' : 'border-slate-200 bg-white'
                      } ${locked ? 'opacity-50' : ''}`}
                    >
                      {/* Checked state reads `granted`, so switching to a narrower tier visibly clears what it cannot hold. */}
                      <Toggle
                        label={p.label}
                        hint={locked ? `Above ${tier ? tier.short.toLowerCase() : 'unassigned'} ceiling` : p.hint}
                        on={granted.includes(p.key)}
                        onChange={() => {
                          if (locked) {
                            showToast(`${p.label} is above this clearance tier's ceiling.`);
                            return;
                          }
                          togglePerm(p.key);
                        }}
                      />
                    </span>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-500 mt-3">
                {tier ? (
                  <>
                    {fmtInt(granted.length)} of {fmtInt(ceiling.length)} {tier.short} privileges selected.
                  </>
                ) : (
                  'Choose a clearance role to unlock the privilege list.'
                )}
              </p>
            </div>

            {/* ------------------------------------------------------------------ onboarding security row */}
            <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3">
              <Toggle
                label="Require password reset & mandatory MFA onboarding on first login"
                on={mfa}
                onChange={() => setMfa((o) => !o)}
              />
            </div>
          </FormSection>
        </div>
      </div>

      {/* ------------------------------------------------------------------ commit state note */}
      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        {valid ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            Ready to invite · the operator receives a first-login link at the address above.
          </>
        ) : (
          'Complete the required fields to enable the invite.'
        )}
      </p>
    </div>
  );
}
