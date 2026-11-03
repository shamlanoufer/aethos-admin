// Settings & Integrations screen: the SYSTEM > Settings entry of the admin console.
// A configuration-group rail drives one panel at a time, and all eight groups ship a real panel in this build:
// System Settings (audit posture, localisation, snapshot summary) and Backups & Recovery (policy, live jobs,
// restore-point ledger, vault replication) in this file; the six group panels live in their own modules —
// SettingsFlags, SettingsStores, SettingsSmtp, SettingsPayments, SettingsAudit, SettingsSecurity.
// Nothing here is backed by a server: drafts are compared against applied state to drive each footer, and every
// write appends to the in-memory audit log so the event tables tell the truth about what actually ran.
// Two values are deliberately shared rather than copied: the localisation draft (currency, timezone, routing)
// also drives the Stores panel, and the module switches live in the shell so turning one off really does remove
// that screen from the sidebar.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  DatabaseBackup,
  FileText,
  Globe,
  HardDrive,
  Hash,
  History,
  Lock,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import {
  CancelButton,
  Chip,
  CopyButton,
  EmptyRow,
  FilterPill,
  KV,
  Kpi,
  Modal,
  ModalFoot,
  PageHeader,
  Pager,
  PerPage,
  Switch,
  T,
  fmtInt,
} from './ui';
import {
  AUDIT_RECORD_TOTAL,
  AUDIT_STATS,
  AUDIT_STATUS,
  BACKUP_PHASES,
  CIPHERS,
  CURRENCIES,
  DATE_FORMATS,
  RETENTIONS,
  RESTORE_PHASES,
  SCHEDULES,
  SCOPES,
  SECURITY_EVENTS,
  SETTINGS_GROUPS,
  SETTINGS_NOW,
  SNAPSHOT_TOTAL,
  VAULT_REGIONS,
  ZONES,
  eventStamp,
  groupOf,
  hashOf,
  initialCidrRules,
  initialEntity,
  initialFlags,
  initialRails,
  initialSecPolicy,
  initialSmtp,
  initialSnapshots,
  initialStoreNodes,
  MODULE_FLAGS,
  nextSnapshotAt,
  stampIn,
  stampOf,
  type AuditEvent,
  type AuditStatus,
  type CidrRule,
  type GroupKey,
  type Rail,
  type SecPolicy,
  type Severity,
  type SmtpConfig,
  type Snapshot,
  type StoreEntity,
  type StoreNode,
  type VaultRegion,
} from './settingsData';
import FlagsPanel from './SettingsFlags';
import StoresPanel from './SettingsStores';
import SmtpPanel from './SettingsSmtp';
import PaymentsPanel from './SettingsPayments';
import AuditPanel from './SettingsAudit';
import SecurityPanel from './SettingsSecurity';
import { OPERATOR } from './operator';

// ------------------------------------------------------------------ props and local tokens

interface SettingsProps {
  /** Shell toast; every mocked write confirms through it. */
  showToast: (m: string) => void;
  /** Sidebar destination a panel hands control back to. */
  onGo: (nav: string) => void;
  /**
   * Module switches live in the shell, not here, because the console's own navigation depends on them: switching
   * Loyalty off has to remove the Loyalty screen from the sidebar, not just grey out a tile on this screen.
   */
  flags: Record<string, boolean>;
  onFlagChange: (key: string, next: boolean) => void;
}

// Rail icon lookup: `SettingsGroup.icon` holds these keys.
const RAIL_ICON = {
  sliders: SlidersHorizontal,
  file: FileText,
  building: Building2,
  mail: Mail,
  card: CreditCard,
  history: History,
  shield: Lock,
  database: DatabaseBackup,
} as const;

// Card shell, control and footer tokens live in SettingsKit so every group panel shares them.
import {
  ApplyBar,
  BODY,
  Field,
  GreySelect,
  HINT,
  HEAD,
  HEAD_TITLE,
  type LogEvent,
  MiniSelect,
  SEV_CHIP,
  SEV_OPTIONS,
  GREY_CTL,
  TILE_TONE,
} from './SettingsKit';

// ------------------------------------------------------------------ state shapes

/**
 * Drafted-vs-applied shape of the localisation panel. Order routing is not in here: it is a module feature flag,
 * so it lives in the shell's flag map and both panels read that one value.
 */
interface Cfg {
  token: string;
  currency: string;
  dateFmt: string;
  zone: string;
}

/** Drafted-vs-applied shape of the backup policy, shared by the System summary and the Backups console. */
interface Policy {
  schedule: string;
  retention: string;
  cipher: string;
  scope: string;
  auto: boolean;
  parity: boolean;
  freeze: boolean;
}

/** In-flight job. `phase` counts stages of BACKUP_PHASES or RESTORE_PHASES and runs one past the end to close out. */
interface Job {
  kind: 'backup' | 'restore';
  targetId?: string;
  phase: number;
}

/** Display label for one of the keyed option lists in settingsData; falls back to the raw key. */
const labelOf = (list: { key: string; label: string }[], key: string) => list.find((x) => x.key === key)?.label ?? key;

// ------------------------------------------------------------------ screen

export default function Settings({ showToast, onGo, flags, onFlagChange }: SettingsProps) {
  const [group, setGroup] = useState<GroupKey>('system');

  // ------------------------------------------------------------------ state: drafts, vault records, jobs
  const [cfg, setCfg] = useState<Cfg>({ token: 'AET', currency: 'LKR', dateFmt: 'iso', zone: 'Asia/Colombo' });
  const [cfgApplied, setCfgApplied] = useState<Cfg>(cfg);
  const [policy, setPolicy] = useState<Policy>({ schedule: 'daily', retention: 'r30', cipher: 'aes256', scope: 'full', auto: true, parity: true, freeze: false });
  const [policyApplied, setPolicyApplied] = useState<Policy>(policy);
  const [snaps, setSnaps] = useState<Snapshot[]>(initialSnapshots);
  const [regions, setRegions] = useState<VaultRegion[]>(VAULT_REGIONS);
  const [events, setEvents] = useState<AuditEvent[]>(SECURITY_EVENTS);
  const [job, setJob] = useState<Job | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [resyncing, setResyncing] = useState<string | null>(null);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [restoreFor, setRestoreFor] = useState<Snapshot | null>(null);

  // ------------------------------------------------------------------ state: the six group panels
  // Each group keeps its own draft/applied pair, so an unsaved relay edit never blocks a policy save elsewhere.
  const [entity, setEntity] = useState<StoreEntity>(initialEntity);
  const [entityApplied, setEntityApplied] = useState<StoreEntity>(entity);
  const [nodes, setNodes] = useState<StoreNode[]>(initialStoreNodes);
  const [smtp, setSmtp] = useState<SmtpConfig>(initialSmtp);
  const [smtpApplied, setSmtpApplied] = useState<SmtpConfig>(smtp);
  const [rails, setRails] = useState<Rail[]>(initialRails);
  const [sec, setSec] = useState<SecPolicy>(initialSecPolicy);
  const [secApplied, setSecApplied] = useState<SecPolicy>(sec);
  const [cidrs, setCidrs] = useState<CidrRule[]>(initialCidrRules);
  // Snapshot ids and hashes come from one counter so a written point can never collide with a seeded row.
  const idSeq = useRef(initialSnapshots().length);

  const dirtyCfg = JSON.stringify(cfg) !== JSON.stringify(cfgApplied);
  const dirtyPolicy = JSON.stringify(policy) !== JSON.stringify(policyApplied);
  const dirtyEntity = JSON.stringify(entity) !== JSON.stringify(entityApplied);
  const dirtySmtp = JSON.stringify(smtp) !== JSON.stringify(smtpApplied);
  const dirtySec = JSON.stringify(sec) !== JSON.stringify(secApplied);

  /** Newest point the vault can actually restore from; drives the System panel's last-sync caption. */
  const latest = useMemo(() => snaps.filter((s) => s.status === 'verified').sort((a, b) => b.at - a.at)[0], [snaps]);

  /**
   * Append to the cryptographic log. The vault is append-only, so the newest entry goes to the front and every
   * field the audit ledger renders is filled here rather than left for the panel to invent.
   */
  const logEvent: LogEvent = (action, detail, severity = 'info', status = 'verified', extra) =>
    setEvents((prev) => {
      const n = prev.length - SECURITY_EVENTS.length + 1;
      const ms = SETTINGS_NOW + n * 45_000;
      return [
        {
          id: `ev-live-${n}`,
          ms,
          at: eventStamp(ms, cfg.zone),
          ref: `#AUD-${90428 + n}`,
          blk: `blk:${98200 + n}-l`,
          operator: OPERATOR.name,
          role: OPERATOR.role,
          origin: OPERATOR.ip,
          location: OPERATOR.origin,
          action,
          category: 'configuration' as const,
          scope: extra?.scope ?? action.replace(/_/g, ' ').toLowerCase(),
          detail,
          status,
          severity,
          ...extra,
        },
        ...prev,
      ];
    });

  /** Write a snapshot row and return it, so the caller can name the hash in its own toast and log line. */
  const writeSnapshot = (trigger: Snapshot['trigger'], minutes: number, tries = 1): Snapshot => {
    const n = ++idSeq.current;
    const fresh: Snapshot = {
      id: `snap-${n}`,
      at: SETTINGS_NOW,
      trigger,
      sizeGb: 12.4,
      durationMin: minutes,
      regions: regions.length,
      status: 'verified',
      hash: hashOf(n),
      parity: 100,
      tries,
    };
    setSnaps((prev) => [fresh, ...prev]);
    return fresh;
  };

  // ------------------------------------------------------------------ effect: the live job walks its stages
  useEffect(() => {
    if (!job) return;
    const phases = job.kind === 'backup' ? BACKUP_PHASES : RESTORE_PHASES;
    if (job.phase < phases.length) {
      const t = setTimeout(() => setJob((j) => (j ? { ...j, phase: j.phase + 1 } : null)), 950);
      return () => clearTimeout(t);
    }
    // Past the last stage: close the job out and write the evidence it produced.
    if (job.kind === 'backup') {
      const fresh = writeSnapshot('Operator', 6.4);
      logEvent('MANUAL_SNAPSHOT_WRITTEN', `Operator snapshot ${fresh.hash} written to ${fresh.regions} vault regions · parity 100%.`);
      showToast(`Snapshot ${fresh.hash} written · ${fresh.sizeGb} GB across ${fresh.regions} vault regions.`);
    } else {
      const target = snaps.find((s) => s.id === job.targetId);
      logEvent(
        'POINT_IN_TIME_RESTORE',
        `Vault rolled back to ${target ? stampOf(target.at) : 'a retained point'} · dispatch reopened after the write path was replaced.`,
        'warning',
      );
      showToast(target ? `Restored to ${target.hash} · ${stampOf(target.at)}. Dispatch is open again.` : 'Restore finished.');
    }
    setJob(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  // ------------------------------------------------------------------ writes: apply, discard, run, verify, retry, resync
  const patchCfg = (p: Partial<Cfg>) => setCfg((prev) => ({ ...prev, ...p }));
  const patchPolicy = (p: Partial<Policy>) => setPolicy((prev) => ({ ...prev, ...p }));

  const applyCfg = () => {
    const reindexed = cfg.currency !== cfgApplied.currency || cfg.zone !== cfgApplied.zone;
    setCfgApplied(cfg);
    logEvent(
      'SYSTEM_CONFIG_APPLY',
      `Localisation applied · base ${cfg.currency}, timezone ${cfg.zone}, token prefix ${cfg.token}.`,
      reindexed ? 'warning' : 'info',
    );
    showToast(
      reindexed
        ? 'System settings applied · timezone/currency change queued a schema re-index.'
        : 'System settings applied · the console is using the new defaults.',
    );
  };

  const applyPolicy = () => {
    setPolicyApplied(policy);
    logEvent(
      'BACKUP_POLICY_APPLY',
      `Snapshot policy applied · ${labelOf(SCHEDULES, policy.schedule)}, retention ${labelOf(RETENTIONS, policy.retention)}, ${policy.auto ? 'automation on' : 'automation paused'}.`,
      'warning',
    );
    showToast('Backup policy applied · the daemon picked up the new schedule.');
  };

  // ------------------------------------------------------------------ writes: the six group panels
  const patchEntity = (p: Partial<StoreEntity>) => setEntity((prev) => ({ ...prev, ...p }));
  const patchSmtp = (p: Partial<SmtpConfig>) => setSmtp((prev) => ({ ...prev, ...p }));
  const patchSec = (p: Partial<SecPolicy>) => setSec((prev) => ({ ...prev, ...p }));

  const applyEntity = () => {
    setEntityApplied(entity);
    logEvent(
      'STORE_ENTITY_APPLY',
      `Fulfilment entity applied · ${entity.legalName}, default hub ${entity.hubId}, low-stock override at ${entity.lowStock} units.`,
      'warning',
    );
    showToast('Store settings applied · new orders route against the updated hub map.');
  };

  /** The relay's own Apply. Handshake verification calls this too, so the two paths cannot diverge. */
  const applySmtp = () => {
    setSmtpApplied(smtp);
    logEvent('SMTP_CONFIG_APPLY', `Relay applied · ${smtp.host}:${smtp.port} over ${smtp.security}, sender ${smtp.fromEmail}.`, 'warning', 'verified', {
      category: 'delivery',
      scope: `Relay: ${smtp.host}`,
    });
    showToast('Relay configuration applied.');
  };

  const applySec = () => setSecApplied(sec);

  /**
   * Flip a module switch. Both the Flags panel and the System panel's routing tile come through here, so the
   * sidebar, the flags screen and the audit ledger can never disagree about what is enabled.
   */
  const toggleFlag = (key: string) => {
    const f = MODULE_FLAGS.find((x) => x.key === key);
    if (!f) return;
    const next = !flags[key];
    onFlagChange(key, next);
    logEvent(
      'FEATURE_FLAG_TOGGLED',
      next
        ? `${f.label} enabled · ${f.nav ? `the ${f.nav} screen returns to navigation` : 'its runtime hooks resume accepting work'}.`
        : `${f.label} disabled · ${f.offEffect}`,
      next ? 'info' : 'warning',
      'verified',
      { category: 'configuration', scope: `Module: ${f.key}` },
    );
    showToast(next ? `${f.label} enabled.` : `${f.label} disabled · ${f.nav ? `${f.nav} removed from navigation.` : 'its channel stopped accepting work.'}`);
  };

  const runBackup = () => {
    if (job) return;
    setJob({ kind: 'backup', phase: 0 });
    showToast('Snapshot started · the write path is quiescing.');
  };

  const verifySnapshot = (s: Snapshot) => {
    setVerifying(s.id);
    setTimeout(() => {
      setVerifying(null);
      logEvent('SNAPSHOT_PARITY_VERIFIED', `Parity re-checked on ${s.hash} · ${s.parity}% across ${s.regions} vault regions.`, s.parity === 100 ? 'info' : 'warning');
      showToast(
        s.parity === 100
          ? `${s.hash} verified · manifest matches all ${s.regions} regions.`
          : `${s.hash} verified with a ${100 - s.parity}% gap · cold tier is missing parts.`,
      );
    }, 1600);
  };

  /** A failed point cannot be repaired in place, so re-running it writes a new one and marks the old row. */
  const retrySnapshot = (s: Snapshot) => {
    const fresh = writeSnapshot('Operator', +(s.durationMin + 1.4).toFixed(1), s.tries + 1);
    setSnaps((prev) => prev.map((x) => (x.id === s.id ? { ...x, retried: true } : x)));
    logEvent('SNAPSHOT_RERUN', `Failed point at ${stampOf(s.at)} re-run as ${fresh.hash} · the original row is kept as evidence.`, 'warning');
    showToast(`Re-run written as ${fresh.hash} · the failed point stays in the record.`);
  };

  const resyncRegion = (r: VaultRegion) => {
    setResyncing(r.key);
    setRegions((prev) => prev.map((x) => (x.key === r.key ? { ...x, state: 'syncing' } : x)));
    setTimeout(() => {
      setRegions((prev) => prev.map((x) => (x.key === r.key ? { ...x, state: 'in-sync', parity: 100, lagMin: 0, lastSync: SETTINGS_NOW } : x)));
      setResyncing(null);
      logEvent('VAULT_REPLICATION_REPLAY', `${r.name} replayed to full parity · cold tier acknowledged the complete manifest.`);
      showToast(`${r.name} re-synced · parity restored to 100%.`);
    }, 2200);
  };

  /** Rollback always writes a guard point first, so the state being overwritten stays recoverable. */
  const confirmRestore = (s: Snapshot) => {
    const guard = writeSnapshot('Pre-restore', 6.8);
    logEvent('PRE_RESTORE_GUARDPOINT', `Safety point ${guard.hash} written before rolling back to ${s.hash} · ${stampOf(s.at)}.`, 'warning');
    setRestoreFor(null);
    setJob({ kind: 'restore', targetId: s.id, phase: 0 });
  };

  const nextAt = nextSnapshotAt(policy.schedule, policy.auto);

  // ------------------------------------------------------------------ render: rail plus the active panel
  return (
    <>
      <PageHeader
        title="Settings & Integrations"
        sub="System-wide configuration: audit posture, localisation defaults, module switches, fulfilment nodes, outbound credentials, processor rails, access control and vault recovery."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-5 items-start">
        <Rail group={group} onSelect={setGroup} />

        <div className="min-w-0 space-y-5">
          {group === 'system' && (
            <>
              <AuditSnapshotCard events={events} onOpenVault={() => setVaultOpen(true)} />
              <LocalisationCard cfg={cfg} patch={patchCfg} routing={flags.routing} toggleRouting={() => toggleFlag('routing')} />
              <BackupSummaryCard
                policy={policy}
                latest={latest}
                onOpenPolicy={() => setGroup('backups')}
                onToggleAuto={() => patchPolicy({ auto: !policy.auto })}
              />
              <ApplyBar
                note="* Any modification to System Timezone or Base Currency may trigger database schema re-indexing."
                dirty={dirtyCfg}
                onApply={applyCfg}
                onDiscard={() => {
                  setCfg(cfgApplied);
                  showToast('Changes discarded · the applied system settings are back in place.');
                }}
                applyLabel="Apply System Settings"
              />
            </>
          )}

          {group === 'flags' && <FlagsPanel flags={flags} onToggle={toggleFlag} onGo={onGo} />}

          {group === 'stores' && (
            <StoresPanel
              entity={entity}
              patchEntity={patchEntity}
              nodes={nodes}
              setNodes={setNodes}
              currency={cfg.currency}
              setCurrency={(c) => patchCfg({ currency: c })}
              zone={cfg.zone}
              setZone={(z) => patchCfg({ zone: z })}
              routing={flags.routing}
              toggleRouting={() => toggleFlag('routing')}
              // One footer for two drafts: the shared currency/timezone live in the localisation draft, so
              // applying here commits both rather than leaving the screens half-saved.
              dirty={dirtyCfg || dirtyEntity}
              onApply={() => {
                applyCfg();
                applyEntity();
              }}
              onDiscard={() => {
                setCfg(cfgApplied);
                setEntity(entityApplied);
                showToast('Changes discarded · the applied store and localisation settings are back in place.');
              }}
              logEvent={logEvent}
              showToast={showToast}
              onGo={onGo}
            />
          )}

          {group === 'smtp' && (
            <SmtpPanel
              smtp={smtp}
              patch={patchSmtp}
              dirty={dirtySmtp}
              onApply={applySmtp}
              onDiscard={() => {
                setSmtp(smtpApplied);
                showToast('Relay draft discarded · the last verified server is back in place.');
              }}
              smsOn={!!flags.sms}
              toggleSms={() => toggleFlag('sms')}
              logEvent={logEvent}
              showToast={showToast}
              onGo={onGo}
            />
          )}

          {group === 'gateways' && <PaymentsPanel rails={rails} setRails={setRails} logEvent={logEvent} showToast={showToast} onGo={onGo} />}

          {group === 'audit' && <AuditPanel events={events} showToast={showToast} />}

          {group === 'security' && (
            <SecurityPanel
              sec={sec}
              patch={patchSec}
              dirty={dirtySec}
              onApply={applySec}
              onDiscard={() => setSec(secApplied)}
              cidrs={cidrs}
              setCidrs={setCidrs}
              smsOn={!!flags.sms}
              logEvent={logEvent}
              showToast={showToast}
              onGo={onGo}
            />
          )}

          {group === 'backups' && (
            <BackupsPanel
              policy={policy}
              patchPolicy={patchPolicy}
              dirty={dirtyPolicy}
              onApply={applyPolicy}
              onDiscard={() => {
                setPolicy(policyApplied);
                showToast('Policy discarded · the daemon is still on the applied schedule.');
              }}
              snaps={snaps}
              regions={regions}
              nextAt={nextAt}
              job={job}
              verifying={verifying}
              resyncing={resyncing}
              onRun={runBackup}
              onVerify={verifySnapshot}
              onRetry={retrySnapshot}
              onRestore={setRestoreFor}
              onResync={resyncRegion}
              showToast={showToast}
            />
          )}

        </div>
      </div>

      {vaultOpen && <AuditVaultModal events={events} onClose={() => setVaultOpen(false)} />}
      {restoreFor && (
        <RestoreModal
          snap={restoreFor}
          policy={policy}
          totalRegions={regions.length}
          busy={job !== null}
          onClose={() => setRestoreFor(null)}
          onConfirm={() => confirmRestore(restoreFor)}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ configuration rail

/** White rail card from the mock: a micro-labelled list whose active row is navy with a trailing chevron. */
function Rail({ group, onSelect }: { group: GroupKey; onSelect: (k: GroupKey) => void }) {
  return (
    <nav className={`${T.card} p-4 lg:sticky lg:top-[136px]`}>
      <p className={`${T.microLabel} px-1 pb-3`}>Configuration Group</p>
      <div className="space-y-1">
        {SETTINGS_GROUPS.map((g) => {
          const Icon = RAIL_ICON[g.icon as keyof typeof RAIL_ICON];
          const on = g.key === group;
          return (
            <button
              key={g.key}
              onClick={() => onSelect(g.key)}
              title={g.blurb}
              className={`w-full flex items-center gap-2.5 px-3.5 py-3 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                on ? 'bg-[#094777] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${on ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate text-left">{g.label}</span>
              {on && <ChevronRight className="w-4 h-4 ml-auto shrink-0 text-white/80" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ------------------------------------------------------------------ system settings: audit snapshot

/** Card 1 of the mock: four compliance tiles over the live event log window. */
function AuditSnapshotCard({ events, onOpenVault }: { events: AuditEvent[]; onOpenVault: () => void }) {
  const [sev, setSev] = useState('all');
  const filtered = sev === 'all' ? events : events.filter((e) => e.severity === sev);
  const preview = filtered.slice(0, 3);

  return (
    <section className={T.card}>
      <div className={HEAD}>
        <h3 className={HEAD_TITLE}>System Audit &amp; Compliance Snapshot</h3>
      </div>
      <div className={BODY}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {AUDIT_STATS.map((s) => (
            <StatTile key={s.label} label={s.label} value={s.value} note={s.note} tone={s.tone} />
          ))}
        </div>

        <div className="bg-slate-50/80 rounded-xl border border-slate-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-[13px] font-bold text-slate-700">Live Security Event Log</h4>
            <span className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">Filter:</span>
              <MiniSelect value={sev} onChange={setSev} options={SEV_OPTIONS} title="Filter the event window by severity" />
            </span>
          </div>

          <div className={T.scroll}>
            <table className={`${T.table} min-w-[680px] mt-3`}>
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Timestamp</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Operator</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Action Identifier</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Origin IP</th>
                  <th className="px-3 py-2.5 text-left whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {preview.map((e) => {
                  const [date, time] = e.at.split(' ');
                  const st = AUDIT_STATUS[e.status];
                  return (
                    <tr key={e.id} className="bg-white">
                      <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                        <span className="block">{date}</span>
                        <span className="block">{time}</span>
                      </td>
                      <td className="px-3 py-3 text-xs font-bold text-slate-800 whitespace-nowrap">{e.operator}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                            e.status === 'rejected' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {e.action}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-500 whitespace-nowrap">{e.origin}</td>
                      <td className="px-3 py-3">
                        <Chip chip={st.chip}>{st.label}</Chip>
                      </td>
                    </tr>
                  );
                })}
                {preview.length === 0 && <EmptyRow colSpan={5} title="No event at this severity" hint="Clear the filter to see the whole window." onReset={() => setSev('all')} />}
              </tbody>
            </table>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Showing {preview.length} of {fmtInt(AUDIT_RECORD_TOTAL)} cryptographic log records
            </span>
            <button
              onClick={onOpenVault}
              className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer inline-flex items-center gap-1.5"
            >
              View Complete Audit Vault
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** One grey compliance tile. */
function StatTile({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  const t = TILE_TONE[tone] ?? TILE_TONE.slate;
  return (
    <div className="bg-slate-50 rounded-xl px-4 py-4">
      <p className={`text-[10px] font-bold uppercase tracking-wider leading-snug ${t.label}`}>{label}</p>
      <p className="mt-2 flex items-baseline gap-2 flex-wrap">
        <span className={`text-2xl font-extrabold leading-none ${t.value}`}>{value}</span>
        <span className={`text-[11px] ${t.note}`}>{note}</span>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ system settings: localisation

/** Card 2 of the mock: the four localisation controls over the order-routing switch card. */
function LocalisationCard({ cfg, patch, routing, toggleRouting }: { cfg: Cfg; patch: (p: Partial<Cfg>) => void; routing: boolean; toggleRouting: () => void }) {
  return (
    <section className={T.card}>
      <div className={HEAD}>
        <h3 className={HEAD_TITLE}>System Localization &amp; General Configuration</h3>
        <span className="text-[11px] font-bold text-slate-400 tracking-wide">LOC-CFG-NODE-01</span>
      </div>
      <div className={BODY}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
          <Field icon={Hash} label="Token Prefix Code" hint={`Assigned to newly generated order slips & invoices (e.g., ${cfg.token || 'AET'}-00932).`}>
            <input
              value={cfg.token}
              onChange={(e) => patch({ token: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) })}
              maxLength={6}
              placeholder="AET"
              title="Prefix stamped on generated document numbers"
              className={`${GREY_CTL} pr-4 uppercase tracking-wider`}
            />
          </Field>

          <Field icon={Globe} label="System Base Currency" hint="Primary ledger base for all accounting, VAT registers, and merchant settlements.">
            <GreySelect
              value={cfg.currency}
              onChange={(v) => patch({ currency: v })}
              options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
              title="Ledger base currency"
            />
          </Field>

          <Field icon={Calendar} label="System Date Format" hint="Standardizes invoice records, receipts, and system webhook stamps.">
            <GreySelect
              value={cfg.dateFmt}
              onChange={(v) => patch({ dateFmt: v })}
              options={DATE_FORMATS.map((f) => ({ value: f.key, label: `${f.label} (${stampIn(f.key, cfg.zone)})` }))}
              title="Date format, with a live preview of the frozen clock"
            />
          </Field>

          <Field icon={Clock} label="System Timezone" hint="Governs order invoice cutoffs, nightly reconciliation, and backup schedules.">
            <GreySelect
              value={cfg.zone}
              onChange={(v) => patch({ zone: v })}
              options={ZONES.map((z) => ({ value: z.key, label: z.label }))}
              title="Timezone the console stamps records in"
            />
          </Field>
        </div>

        <div className="bg-slate-50 rounded-xl px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-slate-800">Multi-location Automated Order Routing</p>
            <p className="text-[11px] text-slate-500 mt-1">Auto-route order dispatch fulfillment to the nearest active warehouse hub based on physical inventory.</p>
          </div>
          {/* Routing is the Multi-Warehouse feature flag, not a localisation draft, so it flips through the shell. */}
          <Switch
            on={routing}
            onClick={toggleRouting}
            title={routing ? 'Routing is on · dispatch picks the nearest hub' : 'Routing is off · every order routes to Colombo Central'}
          />
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ system settings: backup summary

/** Card 3 of the mock: the automation summary. Its schedule pill hands control to the Backups console. */
function BackupSummaryCard({
  policy,
  latest,
  onOpenPolicy,
  onToggleAuto,
}: {
  policy: Policy;
  latest: Snapshot | undefined;
  onOpenPolicy: () => void;
  onToggleAuto: () => void;
}) {
  const cipher = CIPHERS.find((c) => c.key === policy.cipher) ?? CIPHERS[0];
  const schedule = SCHEDULES.find((s) => s.key === policy.schedule) ?? SCHEDULES[0];
  const status = !policy.auto
    ? 'Automatic snapshots are paused · the daemon will not write a point until this is switched back on.'
    : !isFinite(schedule.everyMin)
    ? 'Manual schedule · recovery depends on an operator running a snapshot.'
    : latest
    ? `Last successful sync: ${stampOf(latest.at)} (Hash: ${latest.hash} • Parity ${latest.parity}%)`
    : 'No verified restore point in the vault yet.';

  return (
    <section className={T.card}>
      <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className={HEAD_TITLE}>Auto Backup &amp; Vault Replication</h3>
            <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${cipher.chip}`}>
              {cipher.ok ? 'AES-256 Enabled' : 'AES-128 Legacy'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2.5 leading-relaxed max-w-xl">
            Automatically trigger dynamic local snapshots and encrypted multi-region cold storage on critical state transitions.
          </p>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed max-w-xl">{status}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onOpenPolicy}
            title="Open the snapshot policy in Backups & Recovery"
            className="px-4 py-3 bg-slate-100 hover:bg-slate-200 rounded-lg text-[13px] font-semibold text-slate-800 cursor-pointer whitespace-nowrap transition-colors"
          >
            {schedule.label}
          </button>
          <Switch
            on={policy.auto}
            onClick={onToggleAuto}
            title={policy.auto ? 'Automation on · click to pause the daemon' : 'Automation paused · click to resume'}
          />
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ audit vault dialog

/** Full record behind the panel's three-row window: search, severity filter and paging over the log. */
function AuditVaultModal({ events, onClose }: { events: AuditEvent[]; onClose: () => void }) {
  const [sev, setSev] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const size = 10;

  const list = events.filter((e) => {
    if (sev !== 'all' && e.severity !== sev) return false;
    if (!q) return true;
    const t = q.toLowerCase();
    return [e.action, e.operator, e.origin, e.detail, e.at].some((f) => f.toLowerCase().includes(t));
  });
  const pages = Math.max(1, Math.ceil(list.length / size));
  const safe = Math.min(page, pages);
  const rows = list.slice((safe - 1) * size, safe * size);

  return (
    <Modal
      title="Complete Audit Vault"
      sub={`Append-only cryptographic record · ${fmtInt(AUDIT_RECORD_TOTAL)} entries retained, showing the ${fmtInt(list.length)} that match this filter.`}
      onClose={onClose}
      width="max-w-5xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search operator, action, origin or detail"
            className={T.input}
          />
        </span>
        <MiniSelect value={sev} onChange={(v) => { setSev(v); setPage(1); }} options={SEV_OPTIONS} title="Filter by severity" />
      </div>

      <div className={`${T.scroll} mt-4`}>
        <table className={`${T.table} min-w-[860px]`}>
          <thead className={T.thead}>
            <tr className={T.headRow}>
              <th className={T.th}>Timestamp</th>
              <th className={T.th}>Operator</th>
              <th className={T.th}>Action</th>
              <th className={T.th}>Origin</th>
              <th className={T.th}>Severity</th>
              <th className={T.th}>Status</th>
            </tr>
          </thead>
          <tbody className={T.tbody}>
            {rows.map((e) => (
              <tr key={e.id} className={T.row}>
                <td className={`${T.td} whitespace-nowrap`}>{e.at}</td>
                <td className={`${T.td} font-bold text-slate-800 whitespace-nowrap`}>{e.operator}</td>
                <td className={T.td}>
                  <span className="font-mono text-[10px] font-bold text-slate-700">{e.action}</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5 max-w-md leading-snug">{e.detail}</span>
                </td>
                <td className={`${T.td} whitespace-nowrap`}>{e.origin}</td>
                <td className={T.td}>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${SEV_CHIP[e.severity]}`}>{e.severity}</span>
                </td>
                <td className={T.td}>
                  <Chip chip={AUDIT_STATUS[e.status].chip}>{AUDIT_STATUS[e.status].label}</Chip>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <EmptyRow colSpan={6} title="No record matches that search" hint="Try an operator name, an action identifier or an origin address." onReset={() => { setQ(''); setSev('all'); setPage(1); }} />}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
        <span className={T.footText}>Page {safe} of {pages}</span>
        <Pager page={safe} pages={pages} onChange={setPage} variant="chevrons" />
      </div>

      <ModalFoot note="The vault is append-only · entries cannot be edited or deleted from the console.">
        <CancelButton onClick={onClose} label="Close vault" />
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ backups console

interface BackupsProps {
  policy: Policy;
  patchPolicy: (p: Partial<Policy>) => void;
  dirty: boolean;
  onApply: () => void;
  onDiscard: () => void;
  snaps: Snapshot[];
  regions: VaultRegion[];
  nextAt: number | null;
  job: Job | null;
  verifying: string | null;
  resyncing: string | null;
  onRun: () => void;
  onVerify: (s: Snapshot) => void;
  onRetry: (s: Snapshot) => void;
  onRestore: (s: Snapshot) => void;
  onResync: (r: VaultRegion) => void;
  showToast: (m: string) => void;
}

/** The Backups & Recovery console: policy, live job, restore-point ledger and vault replication. */
function BackupsPanel(p: BackupsProps) {
  const { policy, patchPolicy, snaps, regions, job, nextAt } = p;
  const schedule = SCHEDULES.find((s) => s.key === policy.schedule) ?? SCHEDULES[0];
  const retention = RETENTIONS.find((r) => r.key === policy.retention) ?? RETENTIONS[0];
  const scope = SCOPES.find((s) => s.key === policy.scope) ?? SCOPES[0];
  const cipher = CIPHERS.find((c) => c.key === policy.cipher) ?? CIPHERS[0];

  const verified = snaps.filter((s) => s.status === 'verified');
  const footprint = snaps.reduce((a, s) => a + s.sizeGb, 0);
  const parity = Math.round(regions.reduce((a, r) => a + r.parity, 0) / regions.length);
  const stale = regions.filter((r) => r.state !== 'in-sync').length;

  const nextLabel = !policy.auto ? 'Paused' : !isFinite(schedule.everyMin) ? 'Manual only' : nextAt ? stampOf(nextAt) : 'Pending';

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi
          label="Next scheduled snapshot"
          value={nextLabel}
          sub={policy.auto ? schedule.label : 'Automation is switched off'}
          dot={policy.auto && isFinite(schedule.everyMin) ? 'bg-emerald-500' : 'bg-slate-400'}
        />
        <Kpi label="Restore points retained" value={fmtInt(verified.length)} sub={`of ${fmtInt(SNAPSHOT_TOTAL)} ever written`} foot={`${fmtInt(snaps.length - verified.length)} failed point kept as evidence`} />
        <Kpi label="Vault footprint" value={footprint.toFixed(1)} unit="GB" sub="Compressed, encrypted" foot={`Scope: ${scope.label}`} />
        <Kpi
          label="Replication parity"
          value={`${parity}%`}
          bar={{ tone: parity === 100 ? 'emerald' : 'amber', pct: parity }}
          foot={`${regions.length} regions · ${stale === 0 ? 'all in sync' : `${stale} replaying`}`}
        />
      </div>

      {job && <JobCard job={job} />}

      {/* ------------------------------------------------------------------ policy form */}
      <section className={T.card}>
        <div className={HEAD}>
          <h3 className={HEAD_TITLE}>Snapshot Policy &amp; Retention</h3>
          <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${cipher.chip}`}>{cipher.label}</span>
        </div>
        <div className={BODY}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
            <Field icon={Timer} label="Snapshot Schedule" hint={schedule.hint}>
              <GreySelect
                value={policy.schedule}
                onChange={(v) => patchPolicy({ schedule: v })}
                options={SCHEDULES.map((s) => ({ value: s.key, label: s.label }))}
                title="How often the daemon writes a cold snapshot"
              />
            </Field>
            <Field icon={DatabaseBackup} label="Retention Ladder" hint={`${retention.daily} daily + ${retention.monthly} monthly points survive compaction · older points drop to cold tier after ${retention.coldDays} days.`}>
              <GreySelect
                value={policy.retention}
                onChange={(v) => patchPolicy({ retention: v })}
                options={RETENTIONS.map((r) => ({ value: r.key, label: r.label }))}
                title="How long restore points are kept"
              />
            </Field>
            <Field icon={Lock} label="Vault Cipher" hint={cipher.ok ? 'Keys are vault-managed and rotated on every credential rotation event.' : 'Legacy tier. AES-128 is not accepted for cold storage on new regions.'}>
              <GreySelect
                value={policy.cipher}
                onChange={(v) => patchPolicy({ cipher: v })}
                options={CIPHERS.map((c) => ({ value: c.key, label: c.label }))}
                title="Encryption applied to every written part"
              />
            </Field>
            <Field icon={HardDrive} label="Snapshot Scope" hint="Everything outside the scope is rebuilt from the storefront, not from the vault.">
              <GreySelect
                value={policy.scope}
                onChange={(v) => patchPolicy({ scope: v })}
                options={SCOPES.map((s) => ({ value: s.key, label: s.label }))}
                title="What a snapshot contains"
              />
            </Field>
          </div>

          <div className="flex flex-wrap gap-2">
            {scope.parts.map((part) => (
              <span key={part} className="px-2.5 py-1 rounded-md bg-[#094777]/5 text-[#094777] text-[10px] font-bold uppercase tracking-wider">
                {part}
              </span>
            ))}
          </div>

          <div className="bg-slate-50 rounded-xl divide-y divide-slate-200/70">
            <SwitchRow
              title="Verify parity after every write"
              sub="Re-reads the manifest from each region before the point is marked restorable."
              on={policy.parity}
              onClick={() => patchPolicy({ parity: !policy.parity })}
            />
            <SwitchRow
              title="Freeze dispatch during the write window"
              sub="Holds new order dispatch for the length of the snapshot so the point is internally consistent."
              on={policy.freeze}
              onClick={() => patchPolicy({ freeze: !policy.freeze })}
            />
            <SwitchRow
              title="Automated snapshots"
              sub={policy.auto ? `The daemon writes a point ${schedule.every}.` : 'The daemon is paused · only operator runs produce restore points.'}
              on={policy.auto}
              onClick={() => patchPolicy({ auto: !policy.auto })}
            />
          </div>

          <ApplyBar
            note="* Applying a shorter retention ladder compacts the vault immediately; dropped points are unrecoverable."
            dirty={p.dirty}
            onApply={p.onApply}
            onDiscard={p.onDiscard}
            applyLabel="Apply Backup Policy"
          />
        </div>
      </section>

      {/* ------------------------------------------------------------------ restore point ledger */}
      <SnapshotLedger {...p} />

      {/* ------------------------------------------------------------------ vault replication */}
      <section className={T.card}>
        <div className={HEAD}>
          <h3 className={HEAD_TITLE}>Multi-Region Vault Replication</h3>
          <span className="text-[11px] text-slate-500">{stale === 0 ? 'Every region holds the complete manifest' : `${stale} region${stale > 1 ? 's' : ''} replaying`}</span>
        </div>
        <div className={BODY}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {regions.map((r) => (
              <VaultTile key={r.key} r={r} busy={p.resyncing === r.key} onResync={() => p.onResync(r)} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/** One policy switch row inside the shared grey card. */
function SwitchRow({ title, sub, on, onClick }: { title: string; sub: string; on: boolean; onClick: () => void }) {
  return (
    <div className="px-4 py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[12px] font-bold text-slate-800">{title}</p>
        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{sub}</p>
      </div>
      <Switch on={on} onClick={onClick} title={on ? `Turn off · ${title}` : `Turn on · ${title}`} />
    </div>
  );
}

/** Live progress of the running snapshot or rollback; the ledger and the buttons wait for it to finish. */
function JobCard({ job }: { job: Job }) {
  const phases = job.kind === 'backup' ? BACKUP_PHASES : RESTORE_PHASES;
  const pct = Math.min(100, Math.round((job.phase / phases.length) * 100));
  return (
    <section className={`${T.card} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className={HEAD_TITLE}>{job.kind === 'backup' ? 'Snapshot In Flight' : 'Rollback In Flight'}</h3>
        <span className="text-[11px] font-bold text-slate-500">
          {job.phase >= phases.length ? 'Finishing' : `${phases[job.phase]} · stage ${job.phase + 1} of ${phases.length}`}
        </span>
      </div>
      <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full bg-[#094777] transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
        {phases.map((name, i) => {
          const done = i < job.phase;
          const now = i === job.phase;
          return (
            <li
              key={name}
              className={`rounded-lg px-2.5 py-2 text-[10px] font-bold uppercase tracking-wide border ${
                done
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : now
                  ? 'bg-[#094777]/5 border-[#094777]/30 text-[#094777]'
                  : 'bg-slate-50 border-slate-200 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {done ? <Check className="w-3 h-3" /> : now ? <RefreshCw className="w-3 h-3 animate-spin" /> : <span className="w-3 h-3" />}
                {name}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-[11px] text-slate-400 mt-3">
        {job.kind === 'backup'
          ? 'The write path is quiescing; orders placed now queue until the manifest is signed.'
          : 'Dispatch is locked while the vault replaces the live state. Do not close the console.'}
      </p>
    </section>
  );
}

// ------------------------------------------------------------------ restore point ledger

const SNAP_STATE: Record<string, { chip: string; dot: string; label: string }> = {
  verified: { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', label: 'Restorable' },
  failed: { chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500', label: 'Failed' },
};

/** Paged ledger of restore points with verify, retry and the guarded rollback entry point. */
function SnapshotLedger(p: BackupsProps) {
  const totalRegions = p.regions.length;
  const [state, setState] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(5);

  const list = p.snaps.filter((s) => {
    if (state === 'verified' && s.status !== 'verified') return false;
    if (state === 'failed' && s.status !== 'failed') return false;
    if (!q) return true;
    const t = q.toLowerCase();
    return [s.hash, s.trigger, stampOf(s.at)].some((f) => f.toLowerCase().includes(t));
  });
  const pages = Math.max(1, Math.ceil(list.length / size));
  const safePage = Math.min(page, pages);
  const rows = list.slice((safePage - 1) * size, safePage * size);
  const busy = p.job !== null;

  const count = (k: string) => (k === 'all' ? p.snaps.length : p.snaps.filter((s) => s.status === k).length);

  return (
    <section className={T.card}>
      <div className={HEAD}>
        <h3 className={HEAD_TITLE}>Restore Points &amp; Snapshot History</h3>
        <button
          onClick={p.onRun}
          disabled={busy}
          title={busy ? 'A job is already running' : 'Write a snapshot now, outside the schedule'}
          className="px-3.5 py-2 bg-[#094777] hover:bg-[#07385e] text-white text-[11px] font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <HardDrive className="w-3.5 h-3.5" />
          {busy ? 'Job in progress' : 'Back Up Now'}
        </button>
      </div>
      <div className={BODY}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'verified', 'failed'].map((k) => (
              <FilterPill key={k} label={k === 'all' ? 'All points' : SNAP_STATE[k].label} count={count(k)} on={state === k} onClick={() => { setState(k); setPage(1); }} tone={k === 'failed' ? 'rose' : undefined} />
            ))}
          </div>
          <span className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search hash or trigger"
              className={T.input}
            />
          </span>
        </div>

        <div className={T.scroll}>
          <table className={`${T.table} min-w-[900px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.th}>Restore point</th>
                <th className={T.th}>Size</th>
                <th className={T.th}>Duration</th>
                <th className={T.th}>Regions</th>
                <th className={T.th}>Parity</th>
                <th className={T.th}>Vault hash</th>
                <th className={T.th}>Status</th>
                <th className={`${T.th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {rows.map((s) => {
                const meta = SNAP_STATE[s.status];
                const restorable = s.status === 'verified';
                return (
                  <tr key={s.id} className={T.row}>
                    <td className={T.td}>
                      <span className="font-bold text-slate-800 whitespace-nowrap">{stampOf(s.at)}</span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {s.trigger}
                        {s.tries > 1 ? ` · attempt ${s.tries}` : ''}
                      </span>
                      {s.error && <span className="block text-[10px] text-rose-600 mt-1 max-w-xs leading-snug">{s.error}</span>}
                      {s.retried && <span className="block text-[10px] text-slate-400 mt-1">Re-run already written as a new point</span>}
                    </td>
                    <td className={T.td}>{s.sizeGb.toFixed(1)} GB</td>
                    <td className={T.td}>{s.durationMin.toFixed(1)} min</td>
                    <td className={T.td}>{s.regions} / {totalRegions}</td>
                    <td className={T.td}>
                      <span className={s.parity === 100 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>{s.parity}%</span>
                    </td>
                    <td className={T.td}>
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold text-slate-700">{s.hash}</span>
                        <CopyButton text={`${s.hash} @ ${stampOf(s.at)}`} what="Vault hash" showToast={p.showToast} />
                      </span>
                    </td>
                    <td className={T.td}>
                      <Chip chip={meta.chip} dot={meta.dot}>
                        {meta.label}
                      </Chip>
                    </td>
                    <td className={T.tdTrail}>
                      <span className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => p.onVerify(s)}
                          disabled={p.verifying !== null || busy}
                          title={busy ? 'Wait for the running job' : 'Re-read the manifest from every region'}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {p.verifying === s.id ? 'Verifying…' : 'Verify'}
                        </button>
                        {restorable ? (
                          <button
                            onClick={() => p.onRestore(s)}
                            disabled={busy}
                            title={busy ? 'A job is running · nothing can be rolled back' : 'Roll the live state back to this point'}
                            className="px-2.5 py-1.5 bg-[#094777]/5 border border-[#094777]/30 rounded-lg text-[10px] font-bold text-[#094777] hover:bg-[#094777]/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            onClick={() => p.onRetry(s)}
                            disabled={s.retried || busy}
                            title={s.retried ? 'This point has already been re-run' : 'Write a new point for the same window'}
                            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Retry
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <EmptyRow colSpan={8} title="No restore point matches that filter" hint="A failed point is never restorable · use Retry to write a new one." onReset={() => { setState('all'); setQ(''); setPage(1); }} />
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={T.footText}>
            Showing {rows.length} of {fmtInt(list.length)} retained points · {fmtInt(SNAPSHOT_TOTAL)} ever written
          </span>
          <span className="flex items-center gap-3">
            <PerPage value={size} onChange={(n) => { setSize(n); setPage(1); }} options={[5, 10, 20]} />
            <Pager page={safePage} pages={pages} onChange={setPage} variant="chevrons" />
          </span>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ vault tiles

const VAULT_STATE: Record<string, { chip: string; label: string }> = {
  'in-sync': { chip: 'bg-emerald-50 text-emerald-700', label: 'In sync' },
  syncing: { chip: 'bg-sky-50 text-sky-700', label: 'Replaying' },
  stale: { chip: 'bg-amber-50 text-amber-800', label: 'Stale' },
};

/** One replication target: role, lag, parity bar and the re-sync that replays its missing parts. */
function VaultTile({ r, busy, onResync }: { r: VaultRegion; busy: boolean; onResync: () => void }) {
  const st = VAULT_STATE[r.state];
  const settled = r.state === 'in-sync' && r.parity === 100;
  return (
    <div className="border border-slate-200 rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-slate-800 truncate">{r.name}</p>
          <p className="font-mono text-[10px] text-slate-400 mt-0.5">{r.host}</p>
        </div>
        <Chip chip={st.chip}>{st.label}</Chip>
      </div>

      <div className="mt-3 space-y-1.5 text-[11px]">
        <KV label="Role" value={r.role} />
        <KV label="Tier" value={r.tier} />
        <KV label="Lag" value={r.lagMin === 0 ? 'Real time' : `${r.lagMin} min`} />
        <KV label="Last ack" value={stampOf(r.lastSync)} />
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
          <span>PARITY</span>
          <span className={r.parity === 100 ? 'text-emerald-700' : 'text-amber-700'}>{r.parity}%</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full ${r.parity === 100 ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${r.parity}%` }} />
        </div>
      </div>

      <button
        onClick={onResync}
        disabled={busy || settled}
        title={busy ? 'This region is already replaying' : settled ? 'Already at full parity · nothing to replay' : 'Replay the missing parts into this region'}
        className="mt-4 w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Replaying…' : 'Re-sync region'}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ restore dialog

/**
 * Point-in-time rollback. A destructive write, so it is guarded twice: the overwrite window is spelled out,
 * and the confirm button stays dead until the operator types RESTORE.
 */
function RestoreModal({
  snap,
  policy,
  totalRegions,
  busy,
  onClose,
  onConfirm,
}: {
  snap: Snapshot;
  policy: Policy;
  totalRegions: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState('');
  const scope = SCOPES.find((s) => s.key === policy.scope) ?? SCOPES[0];
  const ok = typed === 'RESTORE' && !busy;

  return (
    <Modal
      title="Restore to a point in time"
      sub={`Roll the live state back to ${snap.hash} · ${stampOf(snap.at)}. Everything written after that point is discarded.`}
      onClose={onClose}
      width="max-w-2xl"
    >
      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="text-[12px] font-bold text-amber-900">Dispatch freezes for the length of the write</p>
          <p className="text-[11px] text-amber-800 mt-1 leading-relaxed">
            Orders, refunds and stock adjustments are held while the vault replaces the live state. Anything accepted after{' '}
            {stampOf(snap.at)} is overwritten, so a guard snapshot of the current state is written first and kept.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[11px]">
        <KV label="Restore point" value={stampOf(snap.at)} />
        <KV label="Vault hash" value={snap.hash} mono />
        <KV label="Written by" value={snap.trigger} />
        <KV label="Size" value={`${snap.sizeGb.toFixed(1)} GB`} />
        <KV label="Regions holding it" value={`${snap.regions} of ${totalRegions}`} />
        <KV label="Parity" value={`${snap.parity}%`} tone={snap.parity === 100 ? 'text-emerald-700' : 'text-amber-700'} />
      </div>

      <div className="mt-4">
        <p className={T.microLabel}>State replaced</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {scope.parts.map((part) => (
            <span key={part} className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
              {part}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">
            Type <span className="font-mono">RESTORE</span> to confirm<span className="text-rose-500"> *</span>
          </span>
          <span className="block mt-1.5">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value.toUpperCase())}
              placeholder="RESTORE"
              className="w-full px-3 py-2.5 text-xs font-mono border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
            />
          </span>
          <span className="block text-[10px] text-slate-400 mt-1">
            {ok ? 'Guard snapshot will be written, then the rollback starts.' : 'The confirm button stays disabled until this matches exactly.'}
          </span>
        </label>
      </div>

      <ModalFoot note={busy ? 'Another job is running · nothing can be rolled back right now.' : `Estimated window · ${snap.durationMin.toFixed(0)} min to restore, plus verification.`}>
        <CancelButton onClick={onClose} />
        <button
          onClick={onConfirm}
          disabled={!ok}
          className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Restore this point
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ------------------------------------------------------------------ panel mount points
// Each configuration group lives in its own module: SettingsFlags, SettingsStores, SettingsSmtp, SettingsPayments,
// SettingsAudit and SettingsSecurity. The two panels designed before the rest (System Settings and Backups) are
// kept here. Every group is now built, so the rail has no placeholder left.

