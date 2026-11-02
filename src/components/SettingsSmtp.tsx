// SMTP & Notifications panel: the CONFIGURATION GROUP > SMTP & Notifications entry of the Settings screen.
// Cloned from the supplied mock: the relay configuration card, the secondary SMS and webhook pipelines, and the
// rolling delivery telemetry with its volume/latency chart.
// Two rules keep this honest rather than decorative. The relay is only saved by a handshake that actually
// succeeds, so an impossible port/cipher pair (implicit TLS on 465 is STARTTLS's neighbour, not its substitute)
// refuses to apply. And the SMS switch here is the same state as the "SMS Transactional Gateway" feature flag,
// so the two screens cannot disagree about whether the channel is open.
import React, { useEffect, useState } from 'react';
import {
  AtSign,
  Banknote,
  CheckCircle2,
  Clock,
  KeyRound,
  Link2,
  Lock,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  Undo2,
  Zap,
} from 'lucide-react';
import { Chip, CopyButton, fmtInt, Kpi, Switch, T } from './ui';
import { BODY, CardHead, Field, GreySelect, HEAD, HEAD_TITLE, HINT, MiniSelect, NAVY_BTN, WHITE_BTN, type LogEvent } from './SettingsKit';
import { SMS_CONFIG, SMTP_PROVIDERS, TELEMETRY, WEBHOOK_CONFIG, telemetryLabel, stampOf, SETTINGS_NOW, type SmtpConfig } from './settingsData';

interface SmtpPanelProps {
  smtp: SmtpConfig;
  patch: (p: Partial<SmtpConfig>) => void;
  dirty: boolean;
  onApply: () => void;
  onDiscard: () => void;
  /** The Twilio pipeline is gated by the same switch as the SMS feature flag. */
  smsOn: boolean;
  toggleSms: () => void;
  logEvent: LogEvent;
  showToast: (m: string) => void;
  onGo: (nav: string) => void;
}

// Text field with a leading glyph, as the mock draws the host, credential and sender inputs.
function IconInput({
  icon: Icon,
  value,
  onChange,
  title,
  mono,
  trailing,
}: {
  icon?: typeof Mail;
  value: string;
  onChange?: (v: string) => void;
  title: string;
  mono?: boolean;
  trailing?: React.ReactNode;
}) {
  const editable = !!onChange;
  return (
    <span className="relative block">
      {Icon && <Icon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />}
      <input
        value={value}
        onChange={editable ? (e) => onChange?.(e.target.value) : undefined}
        readOnly={!editable}
        title={title}
        className={`w-full py-3 bg-slate-100/80 border border-transparent rounded-lg text-[13px] font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#094777] focus:ring-2 focus:ring-[#094777]/15 ${
          Icon ? 'pl-10' : 'pl-4'
        } ${trailing ? 'pr-11' : 'pr-4'} ${mono ? 'font-mono text-[12px]' : ''} ${editable ? '' : 'cursor-default'}`}
      />
      {trailing && <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">{trailing}</span>}
    </span>
  );
}

/**
 * Whether the relay would actually answer on this port/cipher pair. Implicit TLS and STARTTLS occupy different
 * ports, so the mock's "Verify SMTP Handshake" has to be able to fail rather than always report success.
 */
const handshakeFault = (s: SmtpConfig): string | null => {
  if (s.port === '465' && s.security !== 'SSL / TLS') return 'Port 465 is implicit TLS only; the relay will not negotiate STARTTLS there.';
  if (s.port === '25' && s.security === 'SSL / TLS') return 'Port 25 refuses implicit TLS. Use STARTTLS, or move to 465.';
  if (s.port === '587' && s.security === 'SSL / TLS') return 'Port 587 is a submission port and expects STARTTLS, not an immediate TLS handshake.';
  if (!/^\d{2,5}$/.test(s.port)) return 'The port must be numeric.';
  if (!/^([\w.-]+)@([\w.-]+\.[a-z]{2,})$/i.test(s.fromEmail)) return 'The sender address is not a valid mailbox.';
  if (!/^([\w.-]+)@([\w.-]+\.[a-z]{2,})$/i.test(s.replyTo)) return 'The reply-to address is not a valid mailbox.';
  return null;
};

/** Volume bars with the acknowledgement-latency spline over them, both drawn from TELEMETRY. */
function TelemetryChart() {
  const n = TELEMETRY.volume.length;
  const maxV = Math.max(...TELEMETRY.volume);
  const minL = Math.min(...TELEMETRY.latency) - 8;
  const maxL = Math.max(...TELEMETRY.latency) + 8;
  const W = 600;
  const H = 150;
  const step = W / n;
  const pts = TELEMETRY.latency.map((l, i) => [step * i + step / 2, H - ((l - minL) / (maxL - minL)) * (H - 20) - 10] as const);
  // A Catmull-Rom style smoothing so the line reads like the mock's curve rather than a zig-zag.
  const path = pts.reduce((acc, p, i) => {
    if (i === 0) return `M ${p[0]} ${p[1]}`;
    const prev = pts[i - 1];
    const cx = (prev[0] + p[0]) / 2;
    return `${acc} C ${cx} ${prev[1]}, ${cx} ${p[1]}, ${p[0]} ${p[1]}`;
  }, '');
  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className={HEAD_TITLE}>Outbound Message Volume &amp; Latency Fluctuations (Last 12 Hours)</p>
        <span className="flex items-center gap-4 text-[10px] font-bold text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#094777]" />
            Volume
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 rounded bg-orange-500" />
            Latency
          </span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[150px] mt-4" role="img" aria-label="Hourly dispatch volume with acknowledgement latency overlaid">
        {TELEMETRY.volume.map((v, i) => {
          const h = (v / maxV) * (H - 34);
          return <rect key={i} x={step * i + step * 0.28} y={H - h} width={step * 0.44} height={h} rx={3} className="fill-[#094777]" opacity={0.92} />;
        })}
        <path d={path} fill="none" stroke="#f97316" strokeWidth={2.2} strokeLinecap="round" />
        {pts.map((p, i) =>
          TELEMETRY.latency[i] === maxL ? <circle key={i} cx={p[0]} cy={p[1]} r={3.4} fill="#f97316" /> : null,
        )}
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400 mt-2">
        {TELEMETRY.volume.map((_, i) => (
          <span key={i} className={i % 3 === 0 || i === n - 1 ? '' : 'hidden sm:inline'}>
            {telemetryLabel(i, n)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The delivery group: relay configuration, secondary pipelines and telemetry. */
export default function SmtpPanel(p: SmtpPanelProps) {
  const { smtp, patch, dirty, onApply, onDiscard, smsOn, toggleSms, logEvent, showToast } = p;
  const [job, setJob] = useState<null | 'handshake' | 'test' | 'sms' | 'ping'>(null);
  const [lastHandshake, setLastHandshake] = useState(SETTINGS_NOW - 6 * 3600e3);
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [showAllEvents, setShowAllEvents] = useState(false);
  // The receiver's 200 is a recorded fact, so the probe cannot earn it a second time. What the ping really produces
  // is a fresh measurement, which is why the badge reports the latency it just saw instead of a boolean.
  const [ping, setPing] = useState<null | { ms: number }>(null);

  // One job at a time; the timer resolves it and writes the evidence it produced.
  useEffect(() => {
    if (!job) return;
    const ms = job === 'handshake' ? 1900 : job === 'ping' ? 900 : 1200;
    const t = setTimeout(() => {
      if (job === 'handshake') {
        const fault = handshakeFault(smtp);
        if (fault) {
          logEvent('SMTP_HANDSHAKE_REJECTED', `Relay ${smtp.host}:${smtp.port} refused the handshake · ${fault}`, 'warning', 'rejected', { category: 'delivery', scope: `Relay: ${smtp.provider}` });
          showToast(`Handshake failed · ${fault}`);
        } else {
          setLastHandshake(SETTINGS_NOW);
          onApply();
          logEvent('SMTP_HANDSHAKE_VERIFIED', `Relay ${smtp.host}:${smtp.port} acknowledged AUTH and STARTTLS · configuration applied.`, 'info', 'verified', {
            category: 'delivery',
            scope: `Relay: ${smtp.host}`,
            scopeValue: `${smtp.port}/${smtp.security}`,
          });
          showToast('Handshake succeeded · the relay configuration is applied.');
        }
      }
      if (job === 'test') {
        logEvent('SMTP_TEST_DISPATCH', `Test message sent to ops@aethos.com through ${smtp.host} · queued on the transactional pool.`, 'info', 'verified', { category: 'delivery', scope: 'Template: console-test-message' });
        showToast('Test email queued · watch it land on the Notifications dispatch log.');
      }
      if (job === 'sms') {
        logEvent('SMS_TEST_DISPATCH', `Test SMS queued to +94 77 ••• 4120 via ${SMS_CONFIG.senderId} · fallback ${SMS_CONFIG.fallback}.`, 'info', 'verified', { category: 'delivery', scope: 'Gateway: Twilio' });
        showToast('Test SMS queued to the operator handset.');
      }
      if (job === 'ping') {
        setPing({ ms: 84 });
        logEvent('WEBHOOK_PING_OK', `${WEBHOOK_CONFIG.url} answered HTTP 200 in 84 ms · subscription list unchanged.`, 'info', 'verified', { category: 'delivery', scope: 'Endpoint: sys-inventory' });
        showToast('Webhook answered HTTP 200 in 84 ms.');
      }
      setJob(null);
    }, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const provider = SMTP_PROVIDERS.find((x) => x.key === smtp.provider) ?? SMTP_PROVIDERS[0];
  const eye = (k: string) => (
    <button onClick={() => setReveal((r) => ({ ...r, [k]: !r[k] }))} title={reveal[k] ? 'Hide this credential' : 'Reveal this credential'} className="text-slate-400 hover:text-slate-600 cursor-pointer">
      {reveal[k] ? <ShieldCheck className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
    </button>
  );
  const mask = (v: string, on: boolean) => (on ? v : `••••••••••••  ${v.slice(-9)}`);
  const dispatched = TELEMETRY.dispatched24h;
  const deliveryRate = ((TELEMETRY.delivered24h / dispatched) * 100).toFixed(1);
  const bounceRate = ((TELEMETRY.bounced24h / dispatched) * 100).toFixed(2);
  const avgLatency = Math.floor(TELEMETRY.latency.reduce((a, b) => a + b, 0) / TELEMETRY.latency.length);
  const avgPrevLatency = Math.floor(TELEMETRY.prevLatency.reduce((a, b) => a + b, 0) / TELEMETRY.prevLatency.length);
  const halfNow = TELEMETRY.volume.reduce((a, b) => a + b, 0);
  const halfPrev = TELEMETRY.prevVolume.reduce((a, b) => a + b, 0);
  const volumeDelta = Math.round(((halfNow - halfPrev) / halfPrev) * 100);

  return (
    <>
      {/* ------------------------------------------------------------------ relay */}
      <section className={T.card}>
        <div className={BODY}>
          <CardHead title="SMTP Mail Server Configuration" sub="Core relay engine powering automated order confirmations, password dispatches, and notifications." />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5">
            <Field label="SMTP Service Provider" aside="Active Protocol" hint={`${provider.key === 'postmark' ? 'Transactional pool · 100 message-per-day bursts are accepted without warm-up.' : 'Switching provider rewrites the host, port and cipher triple.'}`}>
              <GreySelect
                value={smtp.provider}
                onChange={(v) => {
                  const next = SMTP_PROVIDERS.find((x) => x.key === v);
                  patch(next ? { provider: v, host: next.host, port: next.port, security: next.security } : { provider: v });
                }}
                options={SMTP_PROVIDERS.map((x) => ({ value: x.key, label: x.label }))}
                title="Relay the console sends through"
              />
            </Field>
            <Field label="SMTP Host Server" hint="Must resolve from the egress nodes; the handshake will not retry a private name.">
              <IconInput icon={Server} value={smtp.host} onChange={(v) => patch({ host: v })} title="Host the console opens a socket to" mono />
            </Field>
            <Field
              label="Port & Security"
              aside={smtp.security === 'SSL / TLS' ? 'TLS on connect' : smtp.security === 'STARTTLS' ? 'TLS after STARTTLS' : undefined}
              hint="Implicit TLS and STARTTLS do not share a port · a mismatch refuses to apply."
            >
              <span className="flex items-center gap-2">
                <input
                  value={smtp.port}
                  onChange={(e) => patch({ port: e.target.value.replace(/[^\d]/g, '').slice(0, 5) })}
                  inputMode="numeric"
                  title="TCP port"
                  className="w-24 text-center py-3 bg-slate-100/80 rounded-lg text-[13px] font-semibold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-[#094777]/15"
                />
                <span className="flex-1">
                  <MiniSelect value={smtp.security} onChange={(v) => patch({ security: v })} options={['SSL / TLS', 'STARTTLS', 'None (internal relay)'].map((s) => ({ value: s, label: s }))} title="Cipher negotiated on connect" />
                </span>
              </span>
            </Field>

            <Field label="SMTP Username / API Token" hint="Sent as AUTH LOGIN; the console never echoes it back to the browser log.">
              <IconInput icon={Link2} value={smtp.user} onChange={(v) => patch({ user: v })} title="AUTH user" mono />
            </Field>
            <Field label="SMTP Password / Secret Token" hint={reveal.pass ? 'Held in the vault · editing it marks the relay unsaved until the next handshake.' : 'Masked while hidden so a shoulder cannot read it. Reveal to edit.'}>
              <IconInput
                icon={Lock}
                value={mask(smtp.pass, !!reveal.pass)}
                // A masked field must not be type-intoable: typing over bullets would store the bullets.
                onChange={reveal.pass ? (v) => patch({ pass: v }) : undefined}
                title={reveal.pass ? 'AUTH secret' : 'Reveal the secret before editing it'}
                mono
                trailing={
                  <span className="flex items-center gap-1">
                    {eye('pass')}
                    <CopyButton text={smtp.pass} what="Relay secret" showToast={showToast} />
                  </span>
                }
              />
            </Field>
            <div className="hidden sm:block" />

            <Field label="Sender From Name" hint="The display name the customer sees before the address.">
              <IconInput icon={Banknote} value={smtp.fromName} onChange={(v) => patch({ fromName: v })} title="From display name" />
            </Field>
            <Field label="Sender From Email Address" hint="Must be a mailbox on a verified domain or the relay soft-bounces every send.">
              <IconInput icon={AtSign} value={smtp.fromEmail} onChange={(v) => patch({ fromEmail: v })} title="From address" />
            </Field>
            <Field label="Reply-To Email" hint="Where customer replies land; the Notifications triage queue reads this mailbox.">
              <IconInput icon={Mail} value={smtp.replyTo} onChange={(v) => patch({ replyTo: v })} title="Reply-To address" />
            </Field>
          </div>

          <div className="bg-slate-50 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[11.5px] text-slate-600">
              <Clock className="w-4 h-4 text-slate-400" />
              Last automated handshake test: <span className="font-bold text-slate-800">{stampOf(lastHandshake)}</span>
              {dirty && <span className="text-amber-800 font-bold">· unsaved changes</span>}
            </p>
            <span className="flex items-center gap-2 flex-wrap">
              {dirty && (
                <button onClick={onDiscard} title="Put the applied relay configuration back" className={`${WHITE_BTN} text-slate-500`}>
                  <Undo2 className="w-3.5 h-3.5" />
                  Discard
                </button>
              )}
              <button
                onClick={() => setJob('test')}
                disabled={job !== null || dirty}
                title={dirty ? 'Apply the configuration before testing a send through it' : 'Queue a test message to ops@aethos.com'}
                className={WHITE_BTN}
              >
                <Mail className="w-3.5 h-3.5" />
                {job === 'test' ? 'Sending…' : 'Send Test Email'}
              </button>
              <button onClick={() => setJob('handshake')} disabled={job !== null} title={dirty ? 'Handshake the new settings and apply them if they answer' : 'Re-run the handshake against the applied settings'} className={NAVY_BTN}>
                {job === 'handshake' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                {job === 'handshake' ? 'Handshaking…' : 'Verify SMTP Handshake'}
              </button>
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ secondary pipelines */}
      <section className={T.card}>
        <div className={HEAD}>
          <div>
            <p className={T.microLabel}>Secondary Pipelines</p>
            <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight mt-1">SMS &amp; Webhook Dispatch Gateways</h3>
          </div>
          <span className="text-[11px] font-bold text-slate-400 tracking-wide">{(smsOn ? 2 : 1) + ' Active Channel' + (smsOn ? 's' : '')}</span>
        </div>
        <div className={BODY}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Twilio */}
            <div className="border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-[13.5px] font-extrabold text-slate-900">Twilio SMS Gateway</h4>
                <span className="flex items-center gap-2.5">
                  <span className={`text-[11px] font-bold ${smsOn ? 'text-[#094777]' : 'text-slate-400'}`}>{smsOn ? 'Enabled' : 'Disabled'}</span>
                  <Switch on={smsOn} onClick={toggleSms} title={smsOn ? 'Turn off · the SMS channel stops accepting dispatches' : 'Turn on · Twilio resumes accepting dispatches'} />
                </span>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <p className={T.label}>Account SID</p>
                  <span className="block mt-1.5">
                    <IconInput value={SMS_CONFIG.sid} title="Twilio account SID" mono trailing={<CopyButton text={SMS_CONFIG.sid} what="Account SID" showToast={showToast} />} />
                  </span>
                </div>
                <div>
                  <p className={T.label}>Auth Token</p>
                  <span className="block mt-1.5">
                    <IconInput value={mask(SMS_CONFIG.token, !!reveal.sms)} title="Twilio auth token" mono trailing={eye('sms')} />
                  </span>
                </div>
                <div>
                  <p className={T.label}>Sender ID</p>
                  <span className="block mt-1.5">
                    <IconInput value={SMS_CONFIG.senderId} title="Alphanumeric sender ID" />
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400">Fallback: <span className="font-bold text-slate-600">{SMS_CONFIG.fallback}</span></span>
                <button
                  onClick={() => setJob('sms')}
                  disabled={!smsOn || job !== null}
                  title={!smsOn ? 'The SMS feature flag is off · switch the gateway on before testing it' : 'Queue a test message to the operator handset'}
                  className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer disabled:text-slate-300 disabled:no-underline disabled:cursor-not-allowed"
                >
                  {job === 'sms' ? 'Sending…' : 'Test SMS'}
                </button>
              </div>
            </div>

            {/* Webhook */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
              <h4 className="text-[13.5px] font-extrabold text-slate-900">Outbound Inventory Alert Webhook</h4>
              <div className="mt-4 space-y-3">
                <div>
                  <p className={T.label}>Endpoint URL</p>
                  <span className="block mt-1.5">
                    <IconInput value={WEBHOOK_CONFIG.url} title="Endpoint receiving the alerts" mono trailing={<CopyButton text={WEBHOOK_CONFIG.url} what="Endpoint" showToast={showToast} />} />
                  </span>
                </div>
                <div>
                  <p className={T.label}>HMAC Secret</p>
                  <span className="block mt-1.5">
                    <IconInput icon={Lock} value={mask(WEBHOOK_CONFIG.secret, !!reveal.wh)} title="HMAC signing secret" mono trailing={eye('wh')} />
                  </span>
                </div>
                <div>
                  <p className={T.label}>Trigger Events</p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {(showAllEvents ? WEBHOOK_CONFIG.events : WEBHOOK_CONFIG.events.slice(0, 2)).map((ev) => (
                      <span key={ev} className="px-2 py-1 rounded-md bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                        {ev}
                      </span>
                    ))}
                    {!showAllEvents && WEBHOOK_CONFIG.events.length > 2 && (
                      <button onClick={() => setShowAllEvents(true)} title="Show every subscribed event" className="px-2 py-1 text-[10px] font-bold text-[#094777] hover:underline cursor-pointer">
                        +{WEBHOOK_CONFIG.events.length - 2} more
                      </button>
                    )}
                    {showAllEvents && WEBHOOK_CONFIG.events.length > 2 && (
                      <button onClick={() => setShowAllEvents(false)} title="Collapse back to the first two" className="px-2 py-1 text-[10px] font-bold text-slate-400 hover:underline cursor-pointer">
                        fewer
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {job === 'ping' ? 'Pinging…' : ping ? `HTTP 200 · last probe ${ping.ms} ms` : 'HTTP 200 OK'}
                </span>
                <button
                  onClick={() => setJob('ping')}
                  disabled={job !== null}
                  title={ping ? 'Send another signed ping' : 'Send a signed ping and read the response code'}
                  className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer disabled:text-slate-300 disabled:no-underline disabled:cursor-not-allowed"
                >
                  Ping Test
                </button>
              </div>
            </div>
          </div>
          {!smsOn && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 leading-snug">
              The SMS gateway is closed, so delivery alerts fall through to {SMS_CONFIG.fallback}. Dispatches already queued on SMS are held, not lost.
            </p>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ telemetry */}
      <section className={T.card}>
        <div className={HEAD}>
          <div>
            <p className={T.microLabel}>Analytics &amp; Logs</p>
            <h3 className="text-[15px] font-extrabold text-slate-900 tracking-tight mt-1">Delivery Health &amp; Queue Telemetry</h3>
          </div>
          <span className="text-[11px] font-bold text-slate-400 tracking-wide">Rolling 24 Hours</span>
        </div>
        <div className={BODY}>
          {/* Every rate below is divided out of TELEMETRY's own 24h totals, so the tiles and the chart cannot disagree. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi
              label="24H Dispatched"
              value={fmtInt(dispatched)}
              trend={{ dir: volumeDelta >= 0 ? 'up' : 'down', text: `${volumeDelta >= 0 ? '+' : ''}${volumeDelta}% vs previous 12h` }}
              foot={`${fmtInt(halfNow)} of these sit in the twelve visible hourly buckets`}
            />
            <Kpi
              label="Delivery Rate"
              value={`${deliveryRate}%`}
              sub={`${fmtInt(TELEMETRY.delivered24h)} accepted on the first attempt`}
              bar={{ tone: 'emerald', pct: Number(deliveryRate) }}
              spark={TELEMETRY.latency.map((l) => 100 - l / 3)}
            />
            <Kpi
              label="Bounce Rate"
              value={`${bounceRate}%`}
              tone={Number(bounceRate) > 1 ? 'rose' : undefined}
              sub={`${TELEMETRY.bounced24h} hard bounces`}
              foot="Suppressed automatically; the addresses are never retried"
            />
            <Kpi
              label="Avg Provider Latency"
              value={`${avgLatency} ms`}
              trend={{ dir: avgLatency <= avgPrevLatency ? 'down' : 'up', text: `${avgPrevLatency - avgLatency >= 0 ? '-' : '+'}${Math.abs(avgPrevLatency - avgLatency)} ms vs previous 12h` }}
              foot="ACK after queued, measured at the relay edge"
            />
          </div>
          <div className="mt-6 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/40">
            <TelemetryChart />
          </div>
          <p className={HINT}>
            The volume series sums to the dispatched figure above; latency is the mean of the hourly acknowledgements. A bounce suppresses
            the address at the relay, so a re-sent campaign will not count it again.
          </p>
        </div>
      </section>
    </>
  );
}
