// Stores & Warehouses panel: the CONFIGURATION GROUP > Stores & Warehouses entry of the Settings screen.
// Cloned from the supplied mock: an entity/routing card on top and the configured fulfilment nodes below it.
// Base currency and timezone are deliberately the *same* state the System Settings panel edits rather than a
// second copy, so the two screens can never disagree about which zone a fiscal day closes in. Node stock
// positions stay on the Inventory screen; this panel owns what a node is, where it is and how much it can ship.
import React, { useState } from 'react';
import { AlertTriangle, Building2, Clock, MapPin, Pencil, Plus, Server, Store, Trash2 } from 'lucide-react';
import { Chip, Kpi, Modal, ModalFoot, CancelButton, Switch, T, fmtInt } from './ui';
import { ApplyBar, BODY, CardHead, Field, GreySelect, GREY_INPUT, HEAD, NAVY_BTN, type LogEvent } from './SettingsKit';
import { CURRENCIES, ZONES, NODE_KINDS, type StoreEntity, type StoreNode } from './settingsData';

interface StoresPanelProps {
  entity: StoreEntity;
  patchEntity: (p: Partial<StoreEntity>) => void;
  nodes: StoreNode[];
  setNodes: (updater: (prev: StoreNode[]) => StoreNode[]) => void;
  /** Shared with System Settings: the ledger base and the zone every stamp is rendered in. */
  currency: string;
  setCurrency: (c: string) => void;
  zone: string;
  setZone: (z: string) => void;
  routing: boolean;
  toggleRouting: () => void;
  dirty: boolean;
  onApply: () => void;
  onDiscard: () => void;
  logEvent: LogEvent;
  showToast: (m: string) => void;
  onGo: (nav: string) => void;
}

/** A UTC offset in minutes rendered the way the mock writes it, e.g. "UTC+05:30". */
const utcLabel = (offset: number): string => {
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
};

/** Fields the add/edit dialog exposes. Capacity and identity only; telemetry is reported by the node. */
interface Draft {
  id: string | null;
  name: string;
  kind: string;
  address: string;
  country: string;
  capacity: string;
  online: boolean;
}

const emptyDraft = (): Draft => ({ id: null, name: '', kind: NODE_KINDS[0], address: '', country: 'LK', capacity: '', online: true });

/** Why a draft cannot be saved, or null when it can. */
const draftError = (d: Draft): string | null => {
  if (!d.name.trim()) return 'Give the node a name the router can report against.';
  if (!d.address.trim()) return 'A physical address is required for geo-specific routing.';
  const cap = Number(d.capacity);
  if (!d.capacity.trim()) return 'Daily dispatch capacity is required.';
  if (!Number.isFinite(cap) || cap < 1) return 'Capacity must be at least one order per day.';
  return null;
};

/** One configured node. */
function NodeCard({ n, onEdit, onRemove }: { n: StoreNode; onEdit: () => void; onRemove: () => void }) {
  return (
    <div className="bg-slate-50 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-[15px] font-extrabold text-slate-900 tracking-tight">{n.name}</h4>
            <Chip chip={n.online ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'} dot={n.online ? 'bg-emerald-500' : 'bg-slate-400'}>
              {n.online ? 'Online' : 'Standby'}
            </Chip>
          </div>
          <p className="font-mono text-[10.5px] text-slate-400 mt-1">{n.code}</p>
          <p className="flex items-start gap-1.5 text-[11.5px] text-slate-600 mt-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            {n.address}
          </p>
          <p className="text-[11.5px] font-bold text-[#094777] mt-1">{n.kind}</p>
        </div>
        <div className="flex items-start gap-3 shrink-0">
          <div className="text-right">
            <p className={T.label}>Daily Capacity</p>
            <p className="text-[17px] font-extrabold text-slate-900 leading-tight mt-0.5">
              {fmtInt(n.capacity)} <span className="text-[10px] font-semibold text-slate-400">orders/day</span>
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button onClick={onEdit} title={`Edit ${n.name}`} className={NAVY_BTN}>
              <Pencil className="w-3.5 h-3.5" />
              Edit Config
            </button>
            <button onClick={onRemove} title={`Decommission ${n.name}`} className="px-3.5 py-1.5 text-[10.5px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer transition-colors flex items-center gap-1.5 justify-end">
              <Trash2 className="w-3 h-3" />
              Remove
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 bg-white border border-slate-200 rounded-lg px-3.5 py-3">
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-600">
          {n.facts.map((f) => (
            <span key={f.label}>
              <span className="font-bold text-slate-800">{f.label}:</span> {f.value}
            </span>
          ))}
        </p>
        <p className="text-[10.5px] text-slate-400 mt-1.5">{n.telemetry}</p>
      </div>
    </div>
  );
}

/** Add / edit dialog for one node. */
function NodeModal({ draft, onChange, onClose, onSave, isNew }: { draft: Draft; onChange: (d: Draft) => void; onClose: () => void; onSave: () => void; isNew: boolean }) {
  const err = draftError(draft);
  const field = 'w-full px-3.5 py-2.5 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]';
  return (
    <Modal title={isNew ? 'Register a fulfilment node' : `Configure ${draft.name || 'node'}`} sub="Capacity and identity only. Stock positions are held by the Inventory screen." onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Node Name<span className="text-rose-500"> *</span></span>
          <input value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="e.g. Fort Boutique" className={`${field} mt-1.5`} />
        </label>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Node Role</span>
          <select value={draft.kind} onChange={(e) => onChange({ ...draft, kind: e.target.value })} className={`${field} mt-1.5 cursor-pointer`}>
            {NODE_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Street Address<span className="text-rose-500"> *</span></span>
          <input value={draft.address} onChange={(e) => onChange({ ...draft, address: e.target.value })} placeholder="Level 2, One Galle Face Mall, Colombo 02, LK" className={`${field} mt-1.5`} />
          <span className="text-[10px] text-slate-400 mt-1 block">The router geocodes the delivery address against this one.</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Country</span>
            <select value={draft.country} onChange={(e) => onChange({ ...draft, country: e.target.value })} className={`${field} mt-1.5 cursor-pointer`}>
              <option value="LK">Sri Lanka (LK)</option>
              <option value="US">United States (US)</option>
              <option value="SG">Singapore (SG)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Daily Dispatch Capacity<span className="text-rose-500"> *</span></span>
            <input value={draft.capacity} onChange={(e) => onChange({ ...draft, capacity: e.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" placeholder="650" className={`${field} mt-1.5`} />
          </label>
        </div>
        <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-3">
          <span className="text-[12px] text-slate-600">Accept dispatch while this node is online</span>
          <Switch on={draft.online} onClick={() => onChange({ ...draft, online: !draft.online })} title={draft.online ? 'Node is taking dispatch · click to hold it' : 'Node is on standby · click to accept dispatch'} />
        </div>
        {err && <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 leading-snug">{err}</p>}
      </div>
      <ModalFoot note={isNew ? 'A new node starts empty: it will not receive orders until the Inventory screen records stock against it.' : 'Capacity changes reach the router on save; orders already dispatched are unaffected.'}>
        <CancelButton onClick={onClose} />
        <button onClick={onSave} disabled={!!err} className="px-4 py-2.5 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
          {isNew ? 'Register node' : 'Save configuration'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

/** The stores group: entity defaults on top, the node ledger underneath. */
export default function StoresPanel(p: StoresPanelProps) {
  const { entity, patchEntity, nodes, setNodes, currency, setCurrency, zone, setZone, routing, toggleRouting, logEvent, showToast, onGo } = p;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDrop, setConfirmDrop] = useState<StoreNode | null>(null);

  const hub = nodes.find((n) => n.id === entity.hubId) ?? nodes[0];
  const totalCapacity = nodes.reduce((a, n) => a + n.capacity, 0);
  const standby = nodes.filter((n) => !n.online);

  const saveDraft = () => {
    if (!draft || draftError(draft)) return;
    const cap = Number(draft.capacity);
    if (draft.id) {
      const before = nodes.find((n) => n.id === draft.id);
      setNodes((prev) =>
        prev.map((n) =>
          n.id === draft.id ? { ...n, name: draft.name, kind: draft.kind, address: draft.address, country: draft.country, capacity: cap, online: draft.online } : n,
        ),
      );
      const what =
        before && before.capacity !== cap
          ? `capacity ${fmtInt(before.capacity)} → ${fmtInt(cap)} orders/day`
          : before && before.online !== draft.online
          ? draft.online ? 'dispatch resumed' : 'placed on standby'
          : 'identity fields updated';
      logEvent('STORE_NODE_CAPACITY_MUTATION', `${draft.name} · ${what}. The router re-read the node table on save.`, 'warning', 'verified', {
        category: 'fulfilment',
        scope: `Fulfillment Node: ${draft.name} ${before?.code ?? ''}`.trim(),
      });
      showToast(`${draft.name} saved · ${what}.`);
    } else {
      const seq = nodes.filter((n) => n.country === draft.country).length + 1;
      const fresh: StoreNode = {
        id: `node-${Date.now()}`,
        name: draft.name,
        code: `#NODE-${draft.country}-0${seq}`,
        kind: draft.kind,
        address: draft.address,
        country: draft.country,
        countryLabel: draft.country,
        capacity: cap,
        facts: [{ label: 'POS Terminals', value: '0 Registered' }],
        telemetry: 'Provisioned on the console · awaiting first health probe',
        pingSec: Infinity,
        online: draft.online,
      };
      setNodes((prev) => [...prev, fresh]);
      logEvent('STORE_NODE_REGISTERED', `${draft.name} (${fresh.code}) added with ${fmtInt(cap)} orders/day. It holds no stock until Inventory records a position against it.`, 'warning', 'verified', {
        category: 'fulfilment',
        scope: `Fulfillment Node: ${draft.name}`,
      });
      showToast(`${draft.name} registered · it will not receive orders until stock is recorded against it.`);
    }
    setDraft(null);
  };

  const dropNode = (n: StoreNode) => {
    setNodes((prev) => prev.filter((x) => x.id !== n.id));
    setConfirmDrop(null);
    logEvent('STORE_NODE_DECOMMISSIONED', `${n.name} (${n.code}) removed from the router. Orders already dispatched from it are unaffected.`, 'critical', 'verified', {
      category: 'fulfilment',
      scope: `Fulfillment Node: ${n.name}`,
    });
    showToast(`${n.name} decommissioned · the router dropped ${fmtInt(n.capacity)} orders/day of ceiling.`);
  };

  return (
    <>
      {/* ------------------------------------------------------------------ entity and routing */}
      <section className={T.card}>
        <div className={BODY}>
          <CardHead title="General Store & Fulfillment Settings" sub="Global routing logic and statutory entity definitions across merchant nodes." />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
            <Field icon={Building2} label="Store Legal Name" required hint="Registered holding entity for unified billing and tax reconciliation.">
              <input value={entity.legalName} onChange={(e) => patchEntity({ legalName: e.target.value })} title="Entity printed on invoices and tax registers" className={GREY_INPUT} />
            </Field>
            <Field icon={Server} label="Primary Base Currency" required hint="Shared with System Settings · the ledger base for accounting, VAT and settlement.">
              <GreySelect value={currency} onChange={setCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} title="Ledger base currency" />
            </Field>
            <Field icon={Clock} label="Timezone & Operating Hours" hint="Fiscal day-close runs automatically at 23:59:59 in this timezone.">
              <GreySelect
                value={zone}
                onChange={setZone}
                options={ZONES.map((z) => ({ value: z.key, label: `${utcLabel(z.offset)} (${z.key})` }))}
                title="Shared with System Settings · the zone day-close runs in"
              />
            </Field>
            <Field icon={MapPin} label="Default Warehouse Fulfillment Hub" hint="Fallback node for orders lacking geo-specific fulfillment assignments.">
              <GreySelect
                value={entity.hubId}
                onChange={(v) => patchEntity({ hubId: v })}
                options={nodes.map((n) => ({ value: n.id, label: `${n.name} - ${n.address.split(',').slice(-3, -1).join(',').trim()}` }))}
                title={routing ? 'Node used when routing cannot place an order' : 'Routing is off · every order uses this node'}
              />
            </Field>
            <Field
              icon={AlertTriangle}
              label="Low Stock Threshold Global Override"
              hint="Triggers webhook alerts and marks line-items with Amber inventory tags."
            >
              <input
                value={entity.lowStock}
                onChange={(e) => patchEntity({ lowStock: Number(e.target.value.replace(/[^\d]/g, '') || 0) })}
                inputMode="numeric"
                title="Units at or below which a line-item is tagged amber"
                className={GREY_INPUT}
              />
            </Field>

            <div className="bg-slate-50 rounded-xl px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-bold text-slate-800">Multi-Location Order Routing</p>
                <Switch on={routing} onClick={toggleRouting} title={routing ? 'Routing on · click to send everything to the default hub' : 'Routing off · click to route per stock map'} />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">Auto-route order fulfillment to nearest active warehouse with stock availability.</p>
              <p className={`text-[11px] font-bold mt-2.5 ${routing ? 'text-orange-600' : 'text-slate-400'}`}>
                {routing ? 'Dynamic Havensine algorithmic routing active' : `Routing paused · every order falls back to ${hub?.name ?? 'the default hub'}`}
              </p>
            </div>
          </div>

          <ApplyBar
            note="* Node capacity and routing changes reach the router on save. Stock positions are still held by the Inventory screen."
            dirty={p.dirty}
            onApply={p.onApply}
            onDiscard={p.onDiscard}
            applyLabel="Save Store Settings"
          />
        </div>
      </section>

      {/* ------------------------------------------------------------------ node roll-up */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Kpi label="Configured nodes" value={fmtInt(nodes.length)} sub={`${nodes.filter((n) => n.online).length} accepting dispatch`} dot={standby.length ? 'bg-amber-500' : 'bg-emerald-500'} />
        <Kpi label="Daily dispatch ceiling" value={fmtInt(totalCapacity)} sub={routing ? 'orders · split across nodes by the router' : 'orders · single-hub, the default node carries it all'} />
        <Kpi label="Countries in the perimeter" value={fmtInt(new Set(nodes.map((n) => n.country)).size)} sub={Array.from(new Set(nodes.map((n) => n.country))).join(', ')} foot="Checked against the Security geo-fence" />
      </div>

      {/* ------------------------------------------------------------------ nodes */}
      <section className={T.card}>
        <div className={HEAD}>
          <CardHead title="Configured Physical & Fulfillment Nodes" sub="Live storefront terminals, distribution micro-hubs, and centralized warehousing." />
          <button onClick={() => setDraft(emptyDraft())} title="Register a new store or warehouse node" className={NAVY_BTN}>
            <Plus className="w-3.5 h-3.5" />
            Add Store/Warehouse Node
          </button>
        </div>
        <div className={BODY}>
          <div className="space-y-4">
            {nodes.map((n) => (
              <NodeCard
                key={n.id}
                n={n}
                onEdit={() => setDraft({ id: n.id, name: n.name, kind: n.kind, address: n.address, country: n.country, capacity: String(n.capacity), online: n.online })}
                onRemove={() => setConfirmDrop(n)}
              />
            ))}
            {nodes.length === 0 && (
              <div className="bg-slate-50 rounded-xl px-4 py-10 text-center">
                <Store className="w-6 h-6 text-slate-300 mx-auto" />
                <p className="text-[13px] font-bold text-slate-700 mt-2">No fulfilment node is configured</p>
                <p className="text-[11px] text-slate-500 mt-1">Until one is registered every order routes to the address on the legal entity.</p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-400 leading-relaxed">
              * Stock against these nodes is held by the Inventory screen, which is where units, reservations and transfers are edited.
            </p>
            <button onClick={() => onGo('Inventory')} title="Open the Inventory screen" className="text-[11px] font-bold text-[#094777] hover:underline cursor-pointer inline-flex items-center gap-1.5">
              Open Inventory
            </button>
          </div>
        </div>
      </section>

      {draft && <NodeModal draft={draft} onChange={setDraft} onClose={() => setDraft(null)} onSave={saveDraft} isNew={!draft.id} />}

      {confirmDrop && (
        <Modal
          title={`Decommission ${confirmDrop.name}?`}
          sub={`${fmtInt(confirmDrop.capacity)} orders/day of ceiling leaves the router, and ${confirmDrop.code} stops answering health probes.`}
          onClose={() => setConfirmDrop(null)}
          width="max-w-md"
        >
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5">
            <p className="text-[12px] font-bold text-amber-900">This cannot be undone from the console</p>
            <p className="text-[11px] text-amber-800 mt-1 leading-relaxed">
              Orders already dispatched from this node keep their assignment. Stock still recorded against it on the Inventory screen must be transferred before the node can be re-registered under the same code.
            </p>
          </div>
          <ModalFoot note="The removal is written to the cryptographic audit log with your operator identity.">
            <CancelButton onClick={() => setConfirmDrop(null)} />
            <button onClick={() => dropNode(confirmDrop)} className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5" />
              Decommission node
            </button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );
}
