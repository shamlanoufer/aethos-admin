// Security & Access Control panel: the CONFIGURATION GROUP > Security & Access Control entry of the Settings screen.
// Cloned from the supplied mock: the authentication-enforcement card, the edge allowlist with its CIDR table and
// geo-fence tiles, the secrets-lifecycle card, and the compliance footer that saves the policy set.
// Honesty rules, in the order they bite:
//  1. A stricter rule cannot stand on its own. FIDO2-only is a subset of mandatory MFA, and the session cap needs
//     the limit switched on before it accepts a number, so those controls disable rather than lie.
//  2. The CIDR table is validated, not decorated: a block must be a network address, and one that overlaps an
//     existing route is refused, because two edge routes for the same range resolve non-deterministically.
//  3. Dropping the primary allowlist entry is the one action that can lock the operator out of this screen, so it
//     is the one action that has to be typed out.
//  4. "Download Audit Report (PDF)" produces a real PDF, built inline, rather than a toast that claims it did.
import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  Fingerprint,
  Globe,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { CancelButton, Chip, Modal, ModalFoot, Switch, T } from './ui';
import { BODY, CheckTile, Field, GreySelect, GREY_INPUT, HINT, NAVY_BTN, ROSE_BTN, type LogEvent, Meter, TileKV, WHITE_BTN } from './SettingsKit';
import {
  ACCESS_LEVELS,
  GEO_REGIONS,
  GRACE_PERIODS,
  ROTATIONS,
  STAFF_IDLE,
  SUPER_IDLE,
  validateCidr,
  type CidrRule,
  type SecPolicy,
} from './settingsData';

interface SecurityPanelProps {
  sec: SecPolicy;
  patch: (p: Partial<SecPolicy>) => void;
  dirty: boolean;
  onApply: () => void;
  onDiscard: () => void;
  cidrs: CidrRule[];
  setCidrs: (updater: (prev: CidrRule[]) => CidrRule[]) => void;
  /** Shared with the SMS feature flag: a closed gateway already kills the SMS 2FA fallback. */
  smsOn: boolean;
  logEvent: LogEvent;
  showToast: (m: string) => void;
  onGo: (nav: string) => void;
}

// ------------------------------------------------------------------ report export

/**
 * A genuine single-page PDF. A text-only page needs five objects and a byte-accurate xref table, which is cheaper
 * to write once than to pull a PDF library into the bundle for one button.
 */
const buildPdf = (title: string, lines: string[]): Blob => {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, ' ');
  const content = ['BT', '/F1 13 Tf', '54 790 Td', '16 TL', `(${esc(title)}) Tj`, '/F1 9 Tf', ...lines.map((l) => `T* (${esc(l)}) Tj`), 'ET'].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
};

const download = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

// ------------------------------------------------------------------ CIDR editor

/** Shape the add/edit dialog works in; the stored rule adds an id and a status. */
interface Draft {
  alias: string;
  cidr: string;
  region: string;
  access: string;
}

// A new block starts at the lowest ceiling the edge offers; raising it is a deliberate act, not a default.
const emptyDraft: Draft = { alias: '', cidr: '', region: GEO_REGIONS[0].pop, access: 'Read-Only Health Check' };

function CidrModal({
  rule,
  cidrs,
  onClose,
  onSave,
}: {
  rule?: CidrRule;
  cidrs: CidrRule[];
  onClose: () => void;
  onSave: (d: Draft) => void;
}) {
  const [d, setD] = useState<Draft>(rule ? { alias: rule.alias, cidr: rule.cidr, region: rule.region, access: rule.access } : emptyDraft);
  const [touched, setTouched] = useState(false);
  // Re-validating on every keystroke keeps the Save button honest about why it is disabled.
  const fault = !d.alias.trim()
    ? 'Give the block an alias; an unnamed edge rule cannot be reviewed later.'
    : validateCidr(d.cidr, cidrs.filter((r) => r.id !== rule?.id));
  const unchanged = !!rule && d.alias === rule.alias && d.cidr === rule.cidr && d.region === rule.region && d.access === rule.access;
  // Save is disabled while the draft is at fault, so a click can never surface the reason: reveal the fault as
  // soon as the operator has typed anything into either required field.
  const engaged = touched || !!d.alias.trim() || !!d.cidr.trim();
  // A seeded rule can carry a scope no geo-fence country covers (the internal VPC). Keeping it listed stops
  // an edit of any other field from silently re-scoping the block to Colombo.
  const regionOptions = [
    ...GEO_REGIONS.map((g) => ({ value: g.pop, label: g.label })),
    ...(GEO_REGIONS.some((g) => g.pop === d.region) ? [] : [{ value: d.region, label: `${d.region} (recorded scope)` }]),
  ];

  return (
    <Modal
      title={rule ? 'Edit edge firewall rule' : 'Add Allowed CIDR Block'}
      sub="The edge firewall admits these ranges before the identity layer is consulted, so a mistake here is a perimeter mistake."
      onClose={onClose}
      width="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
          <Field label="Alias" required hint="Shown in the allowlist and quoted in the audit log.">
            <input
              value={d.alias}
              onChange={(e) => setD({ ...d, alias: e.target.value })}
              onBlur={() => setTouched(true)}
              placeholder="Regional Office Link"
              className={GREY_INPUT}
            />
          </Field>
          <Field label="CIDR Block" required hint="Network address plus prefix, e.g. 10.244.0.0/16.">
            <input
              value={d.cidr}
              onChange={(e) => setD({ ...d, cidr: e.target.value.replace(/[^\d./]/g, '') })}
              onBlur={() => setTouched(true)}
              placeholder="10.0.0.0/8"
              className={`${GREY_INPUT} font-mono`}
            />
          </Field>
          <Field label="Assigned Region" hint="Where the traffic originates; the geo-fence has to permit it.">
            <GreySelect
              value={d.region}
              onChange={(v) => setD({ ...d, region: v })}
              options={regionOptions}
              title="Origin of this range"
            />
          </Field>
          <Field label="Access Level" hint="The ceiling every identity arriving through this block inherits.">
            <GreySelect
              value={d.access}
              onChange={(v) => setD({ ...d, access: v })}
              options={ACCESS_LEVELS.map((a) => ({ value: a, label: a }))}
              title="Privilege ceiling for this range"
            />
          </Field>
        </div>

        {engaged && fault && (
          <p className="flex items-start gap-2 text-[11.5px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 leading-snug">
            <TriangleAlert className="w-4 h-4 shrink-0 mt-px" />
            {fault}
          </p>
        )}
        {!fault && (
          <p className={HINT}>
            Adding a block admits it immediately at the edge; the console writes the rule and the identity tier it
            carries to the cryptographic log.
          </p>
        )}
      </div>
      <ModalFoot note={rule ? `Existing rule ${rule.cidr}` : 'Nothing is written until you save.'}>
        <CancelButton onClick={onClose} />
        <button onClick={() => onSave(d)} disabled={!!fault || unchanged} className={NAVY_BTN}>
          <Check className="w-3.5 h-3.5" />
          {rule ? 'Save Rule' : 'Add Allowed Block'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ panel

/** The access-control group: authentication policy, edge allowlist, secrets lifecycle and compliance footer. */
export default function SecurityPanel(p: SecurityPanelProps) {
  const { sec, patch, dirty, onApply, onDiscard, cidrs, setCidrs, smsOn, logEvent, showToast, onGo } = p;
  const [menu, setMenu] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ rule?: CidrRule } | null>(null);
  const [removing, setRemoving] = useState<CidrRule | null>(null);
  const [typed, setTyped] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!editor || !removing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setEditor(null);
      setRemoving(null);
      setTyped('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor, removing]);

  const saveRule = (d: Draft) => {
    if (editor?.rule) {
      const before = editor.rule;
      setCidrs((prev) => prev.map((r) => (r.id === before.id ? { ...r, alias: d.alias.trim(), cidr: d.cidr.trim(), region: d.region, access: d.access } : r)));
      logEvent(
        'FIREWALL_RULE_AMENDED',
        `${before.cidr} re-scoped to ${d.cidr.trim()} at ${d.access} · previous grant superseded at the edge.`,
        'warning',
        'verified',
        { category: 'security', scope: `CIDR: ${d.cidr.trim()}` },
      );
      showToast('Edge rule updated · the firewall re-resolved its routes.');
    } else {
      const id = `cidr-${cidrs.length + 1}-${Date.now() % 1000}`;
      setCidrs((prev) => [...prev, { id, alias: d.alias.trim(), cidr: d.cidr.trim(), region: d.region, access: d.access, status: 'active' }]);
      logEvent(
        'FIREWALL_CIDR_ALLOWED',
        `${d.cidr.trim()} (${d.alias.trim()}) admitted at ${d.access} · geo-fence region ${d.region}.`,
        'warning',
        'verified',
        { category: 'security', scope: `CIDR: ${d.cidr.trim()}` },
      );
      showToast(`${d.cidr.trim()} added to the edge allowlist.`);
    }
    setEditor(null);
  };

  const dropRule = () => {
    if (!removing) return;
    setCidrs((prev) => prev.filter((r) => r.id !== removing.id));
    logEvent(
      'FIREWALL_CIDR_WITHDRAWN',
      `${removing.cidr} (${removing.alias}) withdrawn from the edge allowlist · ${removing.status === 'primary' ? 'the operator route was dropped, so any new session must come from a listed range.' : 'sessions already inside it were left running.'}`,
      'critical',
      'verified',
      { category: 'security', scope: `CIDR: ${removing.cidr}` },
    );
    showToast(`${removing.cidr} removed from the allowlist.`);
    setRemoving(null);
    setTyped('');
  };

  /** The PDF quotes the policy as it currently stands, so an unsaved draft is labelled as one. */
  const exportReport = () => {
    setExporting(true);
    const lines = [
      `Generated 2026-10-13 20:06 (Asia/Colombo)${dirty ? '  [DRAFT POLICY - NOT YET APPLIED]' : ''}`,
      '',
      'AUTHENTICATION',
      `  Mandatory MFA ................ ${sec.mandatoryMfa ? 'enforced' : 'not enforced'}`,
      `  FIDO2 hardware only .......... ${sec.fido2Only ? 'enforced' : 'software factors permitted'}`,
      `  SMS 2FA fallback ............. ${sec.smsFallbackOff ? 'disabled' : 'permitted'}`,
      '',
      'SESSIONS',
      `  Super admin idle timeout ..... ${sec.superIdle} minutes`,
      `  Staff idle timeout ........... ${sec.staffIdle} minutes`,
      `  Grace period ................. ${sec.gracePeriod}`,
      `  Concurrent devices per user .. ${sec.concurrent ? sec.concurrentMax : 'unlimited'}`,
      '',
      'EDGE PERIMETER',
      ...cidrs.map((r) => `  ${r.cidr.padEnd(18)} ${r.access.padEnd(26)} ${r.status === 'primary' ? 'ACTIVE PRIMARY' : 'ACTIVE'}   ${r.region}`),
      `  Tor exit & proxy shield ...... ${sec.torShield ? 'on' : 'off'}`,
      `  Geo-fence .................... ${sec.geoFence ? `on (${GEO_REGIONS.map((g) => g.code).join(' ')})` : 'off'}`,
      '',
      'SECRETS & ENTROPY',
      ...ROTATIONS.map((r) => `  ${r.label.padEnd(24)} every ${r.everyDays}d, next in ${r.nextInDays}d`),
      `  Minimum password length ...... ${sec.minLength} characters`,
      `  Special symbols required ..... ${sec.specialSymbols ? 'yes' : 'no'}`,
      `  HaveIBeenPwned check ......... ${sec.pwnedCheck ? 'active' : 'off'}`,
      `  Lockout ...................... ${sec.lockoutThreshold} attempts for ${sec.lockoutMinutes} minutes`,
      `  Bot challenge ................ Turnstile at ${sec.botChallenge} attempts`,
    ];
    setTimeout(() => {
      download('aethos-security-posture-2026-10-13.pdf', buildPdf('Aethos - Security Posture Report', lines));
      logEvent(
        'SECURITY_REPORT_EXPORTED',
        'Security posture report rendered to PDF and downloaded · the exported policy set is stamped in the document.',
        'info',
        'verified',
        { category: 'security', scope: 'Report: posture snapshot' },
      );
      showToast('Audit report downloaded · a real one-page PDF.');
      setExporting(false);
    }, 500);
  };

  const appliedNote = 'Security posture verified against SOC-2 Type II and ISO/IEC 27001 continuous compliance standards.';

  return (
    <>
      {/* ------------------------------------------------------------------ authentication */}
      <section className={T.card}>
        <div className={BODY}>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <span className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Fingerprint className="w-5 h-5 text-[#094777]" />
              </span>
              <span className="min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight">Security &amp; Authentication Enforcement</h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Global clearance rules and identity federation bounds</p>
              </span>
            </span>
            <Chip chip="bg-[#094777]/10 text-[#094777]" dot="bg-[#094777]">
              HSM Active — Level 4 Enforced
            </Chip>
          </div>

          <div>
            <p className={T.microLabel}>Multi-Factor Authentication (MFA) Policy</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-2.5">
              <CheckTile
                title="Mandatory MFA"
                sub="Enforce for all staff & operational admin accounts across all stores."
                on={sec.mandatoryMfa}
                onClick={() => {
                  // Dropping the parent rule has to drop the child rule with it, or the tile would claim a
                  // hardware-only mandate the edge is no longer enforcing.
                  const next = !sec.mandatoryMfa;
                  patch(next ? { mandatoryMfa: next } : { mandatoryMfa: next, fido2Only: false });
                }}
              />
              {/* Hardware-only is a stricter subset of mandatory, so it cannot survive on its own. */}
              <CheckTile
                title="FIDO2 Hardware Only"
                sub="YubiKey & WebAuthn biometric strictly required for Super Admin roles."
                on={sec.fido2Only}
                disabled={!sec.mandatoryMfa}
                onClick={() => patch({ fido2Only: !sec.fido2Only })}
              />
              {/* With the channel closed the fallback cannot deliver, so the tile reports the effective state and refuses clicks. */}
              <CheckTile
                title="SMS Fallback Control"
                sub={smsOn ? 'Disable carrier SMS 2FA fallback to protect against SIM-swap vectors.' : 'Already closed upstream: the SMS gateway itself is switched off.'}
                on={smsOn ? sec.smsFallbackOff : true}
                disabled={!smsOn}
                disabledHint="The SMS module flag is off, so no carrier fallback exists to switch."
                onClick={() => patch({ smsFallbackOff: !sec.smsFallbackOff })}
              />
            </div>
            {/* One caption always speaks to the MFA block's real posture, so the tiles are never left to imply it. */}
            {sec.mandatoryMfa ? (
              !sec.fido2Only && (
                <p className={HINT}>Software factors are still accepted for Super Admins while FIDO2-only is off.</p>
              )
            ) : (
              <p className="block text-[11px] text-rose-600 font-bold mt-2 leading-relaxed">
                Second factor is not enforced: staff and Super Admins alike sign in with a password alone.
              </p>
            )}
          </div>

          <div>
            <span className="flex items-end justify-between gap-3 flex-wrap">
              <p className={T.microLabel}>Session Security &amp; Inactivity Controls</p>
              <span className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Grace period</span>
                <GreySelect
                  value={sec.gracePeriod}
                  onChange={(v) => patch({ gracePeriod: v })}
                  options={GRACE_PERIODS.map((g) => ({ value: g, label: g }))}
                  title="How long a revoked token is still honoured at the edge"
                />
              </span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 mt-3">
              <Field label="Super Admin Idle Timeout" hint="A dormant elevated session is the cheapest way into the ledger.">
                <GreySelect value={sec.superIdle} onChange={(v) => patch({ superIdle: v })} options={SUPER_IDLE.map((o) => ({ value: o.key, label: o.label }))} title="Minutes before an elevated session drops" />
              </Field>
              <Field label="Standard Staff Idle Timeout" hint="Retail floor shifts tolerate a longer window than the back office.">
                <GreySelect value={sec.staffIdle} onChange={(v) => patch({ staffIdle: v })} options={STAFF_IDLE.map((o) => ({ value: o.key, label: o.label }))} title="Minutes before a staff session drops" />
              </Field>
            </div>

            <div className="bg-slate-50 rounded-xl px-4 py-3.5 mt-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-slate-800">Concurrent Session Limit</p>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {sec.concurrent
                    ? `Restricts each user identity to max ${sec.concurrentMax} simultaneous active terminal devices.`
                    : 'Unlimited: one identity can hold sessions on every terminal at once.'}
                </p>
              </div>
              <span className="flex items-center gap-3 shrink-0">
                {sec.concurrent && (
                  <span className="relative">
                    <select
                      value={String(sec.concurrentMax)}
                      onChange={(e) => patch({ concurrentMax: Number(e.target.value) })}
                      title="Devices one identity may hold at once"
                      className="appearance-none pl-3 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer"
                    >
                      {[1, 2, 3, 5].map((n) => (
                        <option key={n} value={n}>
                          max {n}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </span>
                )}
                <Switch on={sec.concurrent} onClick={() => patch({ concurrent: !sec.concurrent })} title="Cap how many devices one identity may hold" />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ edge perimeter */}
      <section className={T.card}>
        <div className={BODY}>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight">IP Allowlist &amp; Geographic Access Restrictions</h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Edge firewall CIDR rules and geo-perimeter boundaries</p>
            </div>
            <button onClick={() => setEditor({})} title="Admit another range at the edge" className={NAVY_BTN}>
              <Plus className="w-3.5 h-3.5" />
              Add Allowed CIDR Block
            </button>
          </div>

          <div className={T.scroll}>
            <table className={T.table}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.th}>Subnet &amp; Alias</th>
                  <th className={T.th}>Assigned Region</th>
                  <th className={T.th}>Access Level</th>
                  <th className={T.th}>Status</th>
                  <th className={`${T.th} w-10`}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {cidrs.map((r) => (
                  <tr key={r.id} className={T.row}>
                    <td className={T.tdLead}>
                      <p className="text-[12.5px] font-bold text-slate-900">{r.alias}</p>
                      <p className="font-mono text-[11px] text-slate-500 mt-0.5">{r.cidr}</p>
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-1.5 text-[11.5px] text-slate-600">
                        {r.cloud ? <Cloud className="w-4 h-4 text-slate-400 shrink-0" /> : <MapPin className="w-4 h-4 text-slate-400 shrink-0" />}
                        {r.region}
                      </span>
                    </td>
                    <td className={T.td}>
                      <span className="text-[11.5px] font-semibold text-slate-700">{r.access}</span>
                    </td>
                    <td className={T.td}>
                      <span className={`flex items-center gap-1.5 text-[11px] font-bold ${r.status === 'primary' ? 'text-[#094777]' : 'text-slate-600'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${r.status === 'primary' ? 'bg-[#094777]' : 'bg-emerald-500'}`} />
                        {r.status === 'primary' ? 'Active Primary' : 'Active'}
                      </span>
                    </td>
                    <td className={`${T.td} relative`}>
                      <button onClick={() => setMenu(menu === r.id ? null : r.id)} title="Rule actions" className="p-1 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {menu === r.id && (
                        <>
                          <span className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                          <span className="absolute right-0 top-8 z-20 w-52 bg-white border border-slate-200 rounded-xl shadow-lg py-1">
                            {[
                              { label: 'Copy subnet', icon: Copy, run: () => { try { navigator.clipboard?.writeText(r.cidr); } catch { /* clipboard blocked */ } showToast(`${r.cidr} copied to clipboard.`); } },
                              { label: 'Edit rule', icon: Pencil, run: () => setEditor({ rule: r }) },
                            ].map((a) => (
                              <button
                                key={a.label}
                                onClick={() => {
                                  a.run();
                                  setMenu(null);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <a.icon className="w-3.5 h-3.5 text-slate-400" />
                                {a.label}
                              </button>
                            ))}
                            <button
                              onClick={() => {
                                setRemoving(r);
                                setTyped('');
                                setMenu(null);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 text-[11.5px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Withdraw block
                            </button>
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {cidrs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center">
                      <p className="text-[13px] font-bold text-slate-700">No range is admitted at the edge</p>
                      <p className="text-[11px] text-slate-500 mt-1">Every admin session will be refused, including yours. Add a block before the next shift.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CheckTile
              title={
                <span className="flex items-center gap-2">
                  <Ban className="w-4 h-4 text-rose-600 shrink-0" />
                  Tor Exit &amp; Proxy Shield
                </span>
              }
              sub="Block Tor exit nodes & high-risk commercial VPN proxies automatically."
              on={sec.torShield}
              onClick={() => patch({ torShield: !sec.torShield })}
            />
            <CheckTile
              title={
                <span className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#094777] shrink-0" />
                  Geo-Fence Operating Regions
                </span>
              }
              sub={`Confine admin portal access strictly to ${GEO_REGIONS.map((g) => `${g.label.split(' (')[0]} (${g.code})`).join(', ')}.`}
              on={sec.geoFence}
              onClick={() => patch({ geoFence: !sec.geoFence })}
            />
          </div>
          {!sec.geoFence && (
            <p className="flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 leading-snug">
              <TriangleAlert className="w-4 h-4 shrink-0 mt-px" />
              The perimeter is open to every country. The allowlist above is the only thing left between an anonymous address and a sign-in
              form.
            </p>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ secrets lifecycle */}
      <section className={T.card}>
        <div className={BODY}>
          <div>
            <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight">API Tokens, Credential Rotation &amp; Audit Policies</h3>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Zero-knowledge secrets lifecycle and entropy enforcement</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 rounded-xl px-4 py-4">
              <p className={T.microLabel}>Automated Secret Rotation</p>
              <div className="space-y-4 mt-3">
                {ROTATIONS.map((r) => (
                  <div key={r.key}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[12px] font-bold text-slate-800">{r.label}</span>
                      <span className="text-[11px] font-bold text-slate-700">Every {r.everyDays}d</span>
                    </span>
                    {/* The bar is elapsed time against the ladder, so a long-due rotation would read as nearly full. */}
                    <span className="block mt-2">
                      <Meter pct={((r.everyDays - r.nextInDays) / r.everyDays) * 100} tone={r.nextInDays <= 21 ? 'amber' : 'navy'} />
                    </span>
                    <p className="text-[10.5px] text-slate-500 mt-1.5">Next rotation in {r.nextInDays} days</p>
                  </div>
                ))}
              </div>
              <p className={HINT}>The daemon rotates these; the console only records when it does.</p>
            </div>

            <div className="bg-slate-50 rounded-xl px-4 py-4">
              <p className={T.microLabel}>Password &amp; Entropy Policy</p>
              <div className="space-y-2.5 mt-3">
                <TileKV label="Min Length" value={`${sec.minLength} Characters`} />
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[11px] text-slate-500">Special Symbols</span>
                  <button
                    onClick={() => patch({ specialSymbols: !sec.specialSymbols })}
                    title="Require at least one non-alphanumeric character"
                    className="cursor-pointer"
                  >
                    {sec.specialSymbols ? <Check className="w-4 h-4 text-slate-800 ml-auto" /> : <span className="w-4 h-4 rounded-[5px] border border-slate-300 bg-white inline-block" />}
                  </button>
                </span>
                <TileKV label="HaveIBeenPwned API" value={sec.pwnedCheck ? 'Active Check' : 'Not Checked'} tone={sec.pwnedCheck ? 'text-slate-800' : 'text-rose-700'} />
              </div>
              <p className={HINT}>
                {sec.pwnedCheck ? 'Rejects 100K+ common passwords and known breached enterprise dictionary entries.' : 'Breached-password screening is off, so a leaked credential passes.'}
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl px-4 py-4">
              <p className={T.microLabel}>Lockout &amp; Rate Limiting</p>
              <div className="space-y-2.5 mt-3">
                <TileKV label="Lockout Threshold" value={`${sec.lockoutThreshold} Attempts`} tone="text-rose-600" />
                <TileKV label="Lockout Duration" value={`${sec.lockoutMinutes} Minutes`} />
                <TileKV label="Bot Challenge" value={`Turnstile @ ${sec.botChallenge}`} />
              </div>
              {/* Withdrawing the last primary range really does strand the override, so the caption follows the list. */}
              <p
                className={`flex items-start gap-1.5 text-[10.5px] mt-3 leading-relaxed ${
                  cidrs.some((c) => c.status === 'primary') ? 'text-slate-500' : 'text-rose-700 font-bold'
                }`}
              >
                {cidrs.some((c) => c.status === 'primary') ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
                    Super Admin override available — only from a listed primary range.
                  </>
                ) : (
                  <>
                    <TriangleAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
                    No listed range is marked primary, so the Super Admin override has nowhere to terminate from.
                  </>
                )}
              </p>
              <button onClick={() => onGo('roles')} title="Clearance tiers live on the Roles & Permissions screen" className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer mt-2">
                Manage clearance tiers
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ compliance footer */}
      <section className={T.card}>
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-[11px] text-slate-500 leading-relaxed max-w-md">
            {appliedNote}
            {dirty && <span className="block font-bold text-amber-800 mt-1">The policy above is a draft · the edge is still running what was last saved.</span>}
          </p>
          <span className="flex items-center gap-3 shrink-0 flex-wrap">
            {dirty && (
              <button
                onClick={() => {
                  onDiscard();
                  showToast('Policy discarded · the edge is back on the saved rules.');
                }}
                className={WHITE_BTN}
              >
                Discard
              </button>
            )}
            <button onClick={exportReport} disabled={exporting} title="Render the current posture as a one-page PDF" className={WHITE_BTN}>
              <Download className={`w-3.5 h-3.5 ${exporting ? 'animate-pulse' : ''}`} />
              Download Audit Report (PDF)
            </button>
            <button
              onClick={() => {
                onApply();
                logEvent(
                  'SECURITY_POLICY_APPLIED',
                  `Clearance policy saved · MFA ${sec.mandatoryMfa ? 'mandatory' : 'optional'}, idle ${sec.superIdle}/${sec.staffIdle} min, lockout at ${sec.lockoutThreshold} attempts, geo-fence ${sec.geoFence ? 'on' : 'off'}.`,
                  'warning',
                  'verified',
                  { category: 'security', scope: 'Policy: access control' },
                );
                showToast('Security policies pushed to the edge · the change is in the audit log.');
              }}
              disabled={!dirty}
              className={NAVY_BTN}
            >
              <Check className="w-3.5 h-3.5" />
              Save Security Policies
            </button>
          </span>
        </div>
      </section>

      {/* ------------------------------------------------------------------ dialogs */}
      {editor && <CidrModal rule={editor.rule} cidrs={cidrs} onClose={() => setEditor(null)} onSave={saveRule} />}
      {removing && (
        <Modal
          title={`Withdraw ${removing.cidr}?`}
          sub="The edge stops admitting this range the moment the rule is dropped. Sessions already inside it are left running until they expire."
          onClose={() => {
            setRemoving(null);
            setTyped('');
          }}
          width="max-w-xl"
        >
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl px-4 py-3.5 space-y-2.5">
              <TileKV label="Alias" value={removing.alias} />
              <TileKV label="Access level it carries" value={removing.access} />
              <TileKV label="Region" value={removing.region} />
            </div>
            {removing.status === 'primary' ? (
              <>
                <p className="flex items-start gap-2.5 text-[12px] text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3.5 leading-relaxed">
                  <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    This is the <span className="font-bold">primary</span> route — the address this console is being served from. Withdrawing
                    it locks every Super Admin out unless another listed range covers them.
                  </span>
                </p>
                <Field label="Type WITHDRAW to confirm" required hint="The lockout is recoverable only from another allowed range.">
                  <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="WITHDRAW" className={`${GREY_INPUT} font-mono uppercase`} />
                </Field>
              </>
            ) : (
              <p className={HINT}>
                No other rule covers {removing.cidr}, so anything reaching the console from that range will be refused at the firewall.
              </p>
            )}
          </div>
          <ModalFoot note="The withdrawal is written to the cryptographic log.">
            <CancelButton onClick={() => { setRemoving(null); setTyped(''); }} />
            <button onClick={dropRule} disabled={removing.status === 'primary' && typed.trim().toUpperCase() !== 'WITHDRAW'} className={ROSE_BTN}>
              <Trash2 className="w-3.5 h-3.5" />
              Withdraw block
            </button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );
}
