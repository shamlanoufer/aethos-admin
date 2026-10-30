// Module Feature Flags panel: the CONFIGURATION GROUP > Module Feature Flags entry of the Settings screen.
// Cloned from the supplied mock: one card of two-column module tiles, each with a category pill, an icon, a
// caption and the mock's own pill switch.
// The mock's header promises that "active modules affect tenant catalog routes, API hooks, and navigation panels",
// so a switch here is not decoration: turning a module off removes its sidebar destination and stops whatever
// channel it owns. Each card states the consequence before the operator commits to it, and every flip is written
// to the cryptographic log so the audit ledger shows the change like any other operator action.
import React from 'react';
import { GitBranch, MessageSquare, MessageSquareText, Package, ShoppingCart, Tv } from 'lucide-react';
import { Switch } from './ui';
import { BODY, HEAD, HEAD_TITLE, type LogEvent } from './SettingsKit';
import { MODULE_FLAGS, type FeatureFlag } from './settingsData';

interface FlagsPanelProps {
  /** Switch state per flag key. `routing` is mirrored from the System panel so both screens agree. */
  flags: Record<string, boolean>;
  onToggle: (key: string) => void;
  logEvent: LogEvent;
  showToast: (m: string) => void;
  /** Sidebar destination the operator is taken to when they open a module from its own card. */
  onGo: (nav: string) => void;
}

// Flag icon lookup; `FeatureFlag.icon` holds these keys.
const FLAG_ICON = {
  tv: Tv,
  message: MessageSquare,
  chart: MessageSquareText,
  cart: ShoppingCart,
  branch: GitBranch,
  package: Package,
} as const;

/** One module tile. */
function FlagCard({ f, on, onToggle, onGo }: { f: FeatureFlag; on: boolean; onToggle: () => void; onGo: (nav: string) => void }) {
  const Icon = FLAG_ICON[f.icon as keyof typeof FLAG_ICON] ?? Tv;
  return (
    <div className={`border rounded-xl p-5 flex flex-col gap-4 transition-colors ${on ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/60'}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="px-2.5 py-1 rounded-md bg-slate-100 text-[10px] font-bold text-slate-600">{f.category}</span>
        <Icon className={`w-5 h-5 shrink-0 ${on ? 'text-[#094777]' : 'text-slate-300'}`} />
      </div>
      <div className="min-w-0">
        <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">{f.label}</h4>
        <p className="text-[11.5px] text-slate-500 mt-1.5 leading-relaxed">{f.blurb}</p>
      </div>
      <div className="mt-auto">
        {!on && <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 mb-3 leading-snug">{f.offEffect}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-3">
            <span className={`text-[11.5px] font-bold ${on ? 'text-[#094777]' : 'text-slate-400'}`}>{on ? 'Enabled' : 'Disabled'}</span>
            {on && f.nav && (
              <button onClick={() => onGo(f.nav as string)} title={`Open the ${f.nav} screen`} className="text-[10.5px] font-bold text-slate-400 hover:text-[#094777] underline underline-offset-2 cursor-pointer">
                Open
              </button>
            )}
          </span>
          <Switch
            on={on}
            onClick={onToggle}
            title={on ? `Turn off · ${f.offEffect}` : `Turn on · ${f.label} becomes available to every tenant route`}
          />
        </div>
      </div>
    </div>
  );
}

/** The whole flags group: six module tiles over a one-line summary of what is currently live. */
export default function FlagsPanel({ flags, onToggle, logEvent, showToast, onGo }: FlagsPanelProps) {
  const live = MODULE_FLAGS.filter((f) => flags[f.key]).length;
  const hidden = MODULE_FLAGS.filter((f) => flags[f.key] && f.nav).map((f) => f.nav);

  const toggle = (f: FeatureFlag) => {
    const next = !flags[f.key];
    onToggle(f.key);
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

  return (
    <section className="bg-white border border-slate-200 rounded-2xl">
      <div className={HEAD}>
        <h3 className={HEAD_TITLE}>Feature-Flag Toggles Per Module</h3>
        <span className="text-[11px] text-slate-400">Active modules affect tenant catalog routes, API hooks, and navigation panels.</span>
      </div>
      <div className={BODY}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MODULE_FLAGS.map((f) => (
            <FlagCard key={f.key} f={f} on={!!flags[f.key]} onToggle={() => toggle(f)} onGo={onGo} />
          ))}
        </div>
        <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-4">
          {live} of {MODULE_FLAGS.length} modules active ·{' '}
          {hidden.length
            ? `${hidden.length} sidebar destination${hidden.length > 1 ? 's' : ''} currently listed: ${hidden.join(', ')}.`
            : 'no module screen is listed in navigation right now.'}
        </p>
      </div>
    </section>
  );
}
