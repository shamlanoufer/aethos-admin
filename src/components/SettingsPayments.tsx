// Payment Gateways panel: the CONFIGURATION GROUP > Payment Gateways entry of the Settings screen.
// Cloned from the supplied mock: one card per wired processor rail carrying its credentials, supported payment
// methods, settlement route and integration footer, above the "Integrations Status" strip.
// Two rules keep this honest rather than decorative. Credentials are machine-issued, so nothing on these cards is
// typeable: the only mutation is Rotate, which mints a new key and keeps the previous one live for a 120-second
// grace window before revoking it — which is exactly what the audit ledger records. And switching a rail offline is
// never silent: the console works out which currencies and card networks no other live rail covers and shows them
// in the confirmation, because "turn this off" really means "these checkouts stop being payable".
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  PauseCircle,
  PlayCircle,
  PlugZap,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { CancelButton, CopyButton, Modal, ModalFoot, Switch, T } from './ui';
import { BODY, Field, HINT, type LogEvent, Meter, NAVY_BTN, ROSE_BTN, WHITE_BTN } from './SettingsKit';
import { genKey, maskKey, type Credential, type Rail } from './settingsData';

interface PaymentsPanelProps {
  rails: Rail[];
  setRails: (updater: (prev: Rail[]) => Rail[]) => void;
  logEvent: LogEvent;
  showToast: (m: string) => void;
  onGo: (nav: string) => void;
}

/** How long a rotated key keeps working. The seeded ledger entry quotes the same window. */
const GRACE_SEC = 120;

/** One key inside its grace window: the previous secret still clears while the new one propagates. */
interface Grace {
  id: string;
  rail: string;
  label: string;
  oldKey: string;
  left: number;
}

/** Processor key families keep their own prefix so a rotated secret still reads as the same kind of credential. */
const keyPrefix = (v: string): string => (/^pk_/.test(v) ? 'pk_live_' : /^sk_/.test(v) ? 'sk_live_' : /^whsec_/.test(v) ? 'whsec_' : '');

/** What the checkout would lose if `target` went offline, i.e. what no other live rail provides. */
const lostCoverage = (rails: Rail[], target: Rail) => {
  const live = rails.filter((r) => r.enabled && r.id !== target.id);
  const currencies = new Set(live.flatMap((r) => r.currencies));
  const methods = new Set(live.flatMap((r) => r.methods));
  return {
    currencies: target.currencies.filter((c) => !currencies.has(c)),
    methods: target.methods.filter((m) => !methods.has(m)),
    lastRail: live.length === 0,
  };
};

/** One credential row: grey tile, mono value, reveal/copy, and Rotate on the secrets. */
function CredRow({
  rail,
  cred,
  revealed,
  onReveal,
  onRotate,
  graceLeft,
  busy,
  showToast,
}: {
  rail: Rail;
  cred: Credential;
  revealed: boolean;
  onReveal: () => void;
  onRotate: () => void;
  graceLeft: number;
  busy: boolean;
  showToast: (m: string) => void;
}) {
  const shown = cred.secret && !revealed ? `${'•'.repeat(20)}${cred.value.slice(-4)}` : cred.value;
  return (
    <Field label={cred.label} aside={cred.aside} hint={cred.hint ?? (cred.secret ? 'Machine-issued · type nothing here, rotate it instead.' : 'Read-only identity the processor issued to this merchant.')}>
      <span className="relative block">
        <input
          value={shown}
          readOnly
          title={cred.secret ? 'Reveal to read this credential' : cred.label}
          className="w-full py-3 pl-4 pr-20 bg-slate-100/80 border border-transparent rounded-lg font-mono text-[12.5px] font-semibold text-slate-800 outline-none cursor-default"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
          {cred.secret && (
            <button onClick={onReveal} title={revealed ? 'Hide the credential again' : 'Reveal the credential'} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
          <CopyButton text={cred.value} what={cred.label} showToast={showToast} />
        </span>
      </span>

      {/* A secret is only ever changed by rotation, and one rotation cannot start while the last is still in its grace window. */}
      {cred.secret && (
        <span className="flex items-center justify-between gap-3 mt-2">
          <span className="text-[11px] text-slate-400">
            {graceLeft > 0 ? (
              <span className="text-amber-800 font-bold">Previous key revokes in {graceLeft}s</span>
            ) : busy ? (
              'Minting a new key at the processor…'
            ) : (
              'In-flight charges keep clearing on the old key until it expires.'
            )}
          </span>
          <button
            onClick={onRotate}
            disabled={busy || graceLeft > 0}
            title={graceLeft > 0 ? 'Finish the current grace window before rotating again' : `Issue a new ${cred.label.toLowerCase()} on ${rail.name}`}
            className={`${WHITE_BTN} !py-1.5 !px-2.5 !text-[10.5px]`}
          >
            <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
            Rotate
          </button>
        </span>
      )}
      {cred.secret && graceLeft > 0 && <span className="block mt-2"><Meter pct={(graceLeft / GRACE_SEC) * 100} tone="amber" /></span>}
    </Field>
  );
}

/** The delivery group: relay configuration, secondary pipelines and telemetry. */
export default function PaymentsPanel(p: PaymentsPanelProps) {
  const { rails, setRails, logEvent, showToast, onGo } = p;
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [graces, setGraces] = useState<Grace[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState<Rail | null>(null);
  const rotSeq = useRef(0);
  const gracesRef = useRef(graces);
  useEffect(() => {
    gracesRef.current = graces;
  }, [graces]);

  // The grace window is a real countdown: when it lands on zero the previous key is revoked, and that is logged.
  useEffect(() => {
    if (!graces.length) return;
    const t = setInterval(() => {
      const due = gracesRef.current.filter((g) => g.left <= 1);
      setGraces((prev) => prev.map((g) => ({ ...g, left: g.left - 1 })).filter((g) => g.left > 0));
      due.forEach((g) =>
        logEvent(
          'PAYMENT_GATEWAY_KEY_REVOKED',
          `Grace window closed · previous ${g.rail} ${g.label.toLowerCase()} ${maskKey(g.oldKey)} revoked at the processor.`,
          'info',
          'completed',
          { category: 'payments', scope: `Rail: ${g.rail}` },
        ),
      );
    }, 1000);
    return () => clearInterval(t);
  }, [graces.length, logEvent]);

  const graceOf = (railId: string, key: string) => graces.find((g) => g.id === `${railId}:${key}`)?.left ?? 0;

  const rotate = (rail: Rail, c: Credential) => {
    const id = `${rail.id}:${c.key}`;
    setBusy(id);
    setTimeout(() => {
      const seed = ++rotSeq.current;
      const fresh = genKey(keyPrefix(c.value), seed);
      setRails((prev) =>
        prev.map((r) => (r.id === rail.id ? { ...r, credentials: r.credentials.map((x) => (x.key === c.key ? { ...x, value: fresh } : x)) } : r)),
      );
      setGraces((g) => [...g, { id, rail: rail.name, label: c.label, oldKey: c.value, left: GRACE_SEC }]);
      logEvent(
        'PAYMENT_GATEWAY_CREDENTIAL_UPDATE',
        `Live ${c.label.toLowerCase()} rotated on ${rail.name} · previous ${maskKey(c.value)} kept for a ${GRACE_SEC}s grace window.`,
        'warning',
        'verified',
        { category: 'payments', scope: `Rail: ${rail.name}`, scopeValue: maskKey(fresh) },
      );
      showToast(`New ${c.label.toLowerCase()} issued · the previous key expires in ${GRACE_SEC}s.`);
      setBusy(null);
    }, 1100);
  };

  const setEnabled = (rail: Rail, next: boolean) => {
    setRails((prev) => prev.map((r) => (r.id === rail.id ? { ...r, enabled: next } : r)));
    logEvent(
      next ? 'PAYMENT_GATEWAY_ENABLED' : 'PAYMENT_GATEWAY_DISABLED',
      next
        ? `${rail.name} brought back online · its methods are offered at checkout again.`
        : `${rail.name} taken offline · new checkouts will not offer ${rail.methods.join(', ')}.`,
      next ? 'info' : 'warning',
      'verified',
      { category: 'payments', scope: `Rail: ${rail.name}` },
    );
    showToast(next ? `${rail.name} is live again.` : `${rail.name} is offline · in-flight charges still settle.`);
  };

  const toggle = (rail: Rail) => {
    if (rail.enabled) setConfirmOff(rail);
    else setEnabled(rail, true);
  };

  const lost = confirmOff ? lostCoverage(rails, confirmOff) : null;
  const live = rails.filter((r) => r.enabled);
  const offline = rails.filter((r) => !r.enabled);

  return (
    <>
      {/* ------------------------------------------------------------------ one card per rail */}
      {rails.map((rail) => (
        <section key={rail.id} className={T.card}>
          <div className={BODY}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight">{rail.name}</h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed max-w-sm">{rail.blurb}</p>
              </div>
              <Switch
                on={rail.enabled}
                onClick={() => toggle(rail)}
                title={rail.enabled ? `Take ${rail.name} offline for new checkouts` : `Bring ${rail.name} back online`}
              />
            </div>

            {!rail.enabled && (
              <p className="flex items-start gap-2 text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 leading-snug">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-px" />
                This rail is offline. Charges already authorised against it still settle, but checkout no longer offers{' '}
                {rail.methods.join(', ')}.
              </p>
            )}

            <div className="grid grid-cols-1 gap-5">
              {rail.credentials.map((c) => (
                <CredRow
                  key={c.key}
                  rail={rail}
                  cred={c}
                  revealed={!!reveal[`${rail.id}:${c.key}`]}
                  onReveal={() => {
                    const on = !reveal[`${rail.id}:${c.key}`];
                    setReveal((r) => ({ ...r, [`${rail.id}:${c.key}`]: on }));
                    // Reading a live secret off the vault is itself a security event, so the log says so.
                    if (on)
                      logEvent('CREDENTIAL_REVEALED', `${c.label} on ${rail.name} was displayed in the console.`, 'warning', 'verified', {
                        category: 'security',
                        scope: `Rail: ${rail.name}`,
                      });
                  }}
                  onRotate={() => rotate(rail, c)}
                  graceLeft={graceOf(rail.id, c.key)}
                  busy={busy === `${rail.id}:${c.key}`}
                  showToast={showToast}
                />
              ))}

              {rail.route && (
                <div className="bg-slate-50 rounded-xl px-4 py-3.5">
                  <p className={T.microLabel}>{rail.route.title}</p>
                  <p className="flex items-start gap-2 text-[12px] text-slate-600 mt-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                    <span>
                      <span className="font-bold text-slate-900">{rail.currencies.join(', ')} transactions</span> {rail.route.text}
                    </span>
                  </p>
                </div>
              )}

              <div>
                <p className={T.microLabel}>Supported payment methods</p>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {rail.methods.map((m) => (
                    <span
                      key={m}
                      title={rail.enabled ? `${m} clears through ${rail.name}` : `${m} is unavailable while ${rail.name} is offline`}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-bold ${
                        rail.enabled ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-white border-dashed border-slate-200 text-slate-400'
                      }`}
                    >
                      {rail.enabled ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <PauseCircle className="w-3.5 h-3.5" />}
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {rail.footer && (
            <div className="border-t border-slate-100 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-slate-50/40">
              <span className="flex items-center gap-2 text-[12px] font-semibold text-slate-700 min-w-0">
                <PlugZap className={`w-4 h-4 shrink-0 ${rail.enabled ? 'text-orange-500' : 'text-slate-300'}`} />
                <span className="truncate">{rail.footer.text}</span>
              </span>
              {rail.footer.chip && (
                <span className="px-2 py-1 rounded-md bg-slate-100 font-mono text-[10.5px] font-bold text-slate-600 shrink-0">
                  {rail.footer.chip}
                </span>
              )}
            </div>
          )}
        </section>
      ))}

      {/* ------------------------------------------------------------------ integration status */}
      <section className={T.card}>
        <div className={`${BODY} space-y-0`}>
          <h3 className="text-[14px] font-extrabold text-slate-900 tracking-tight">
            Integrations Status:{' '}
            {offline.length === 0 ? (
              <span className="text-emerald-700">All Systems Operational</span>
            ) : (
              <span className="text-rose-700">{offline.length} Rail{offline.length > 1 ? 's' : ''} Offline</span>
            )}
          </h3>
          <p className="text-[11.5px] text-slate-500 mt-1.5 leading-relaxed">
            {offline.length === 0
              ? 'Postmark SMTP relay and Stripe Webhook receiver report 100% deliverability over the past 48 hours.'
              : `${live.length} of ${rails.length} rails are live · ${offline.map((r) => r.name).join(', ')} ${offline.length > 1 ? 'are' : 'is'} not accepting new authorisations.`}
          </p>
          <div className="flex items-center gap-4 mt-3 flex-wrap">
            {rails.map((r) => (
              <span key={r.id} className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                <span className={`w-1.5 h-1.5 rounded-full ${r.enabled ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                {r.name}
              </span>
            ))}
            <button onClick={() => onGo('transactions')} title="Open the settlement ledger these rails write into" className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer ml-auto">
              View settlement ledger
            </button>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ offline confirmation */}
      {confirmOff && lost && (
        <Modal
          title={`Take ${confirmOff.name} offline?`}
          sub="In-flight charges still settle. New checkouts stop being payable through this rail the moment it goes dark."
          onClose={() => setConfirmOff(null)}
          width="max-w-xl"
        >
          <div className="space-y-4">
            {lost.lastRail ? (
              <p className="flex items-start gap-2.5 text-[12px] text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This is the only live rail. Confirming leaves checkout with <span className="font-bold">no way to take payment</span> in any
                  currency.
                </span>
              </p>
            ) : (
              <div className="bg-slate-50 rounded-xl px-4 py-3.5 space-y-2.5">
                <p className={T.microLabel}>What stops working</p>
                <p className="text-[12px] text-slate-600 leading-relaxed">
                  Currencies: <span className="font-bold text-slate-900">{lost.currencies.length ? lost.currencies.join(', ') : 'none — another rail settles all of them'}</span>
                </p>
                <p className="text-[12px] text-slate-600 leading-relaxed">
                  Methods: <span className="font-bold text-slate-900">{lost.methods.length ? lost.methods.join(', ') : 'none — another rail clears all of them'}</span>
                </p>
              </div>
            )}
            <p className={HINT}>
              The change is written to the cryptographic audit log, and the webhook receiver keeps answering for events already queued on
              this rail.
            </p>
          </div>
          <ModalFoot note={`${confirmOff.currencies.join(', ')} · ${confirmOff.methods.length} methods`}>
            <CancelButton onClick={() => setConfirmOff(null)} label="Keep it online" />
            <button
              onClick={() => {
                setEnabled(confirmOff, false);
                setConfirmOff(null);
              }}
              className={ROSE_BTN}
            >
              <PauseCircle className="w-3.5 h-3.5" />
              Take rail offline
            </button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );
}
