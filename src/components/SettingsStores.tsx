// Stores & Warehouses panel: the CONFIGURATION GROUP > Stores & Warehouses entry of the Settings screen.
// Cloned from the supplied mock: an entity/routing card on top and the configured fulfilment nodes below it.
// Base currency and timezone are deliberately the *same* state the System Settings panel edits rather than a
// second copy, so the two screens can never disagree about which zone a fiscal day closes in. Node stock
// positions stay on the Inventory screen; this panel owns what a node is, where it is and how much it can ship.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Clock, MapPin, Pencil, Plus, Search, Server, Store, Trash2, UserPlus } from 'lucide-react';
import { Avatar, Chip, EmptyRow, Kpi, Modal, ModalFoot, CancelButton, PerPage, Select, Switch, T, fmtInt, Pager } from './ui';
import { ApplyBar, BODY, CardHead, Field, GreySelect, GREY_INPUT, HEAD, NAVY_BTN, type LogEvent } from './SettingsKit';
import {
  CURRENCIES,
  ZONES,
  NODE_KINDS,
  STAFF_ROLES,
  MANAGER_ROLE,
  EMPLOYEE_STATUS,
  EMPLOYEE_STATUS_KEYS,
  SETTINGS_NOW,
  initialEmployees,
  headcountOf,
  managerCountOf,
  rolesInUse,
  initialsOf,
  joinedLabel,
  nextEmployeeId,
  type Employee,
  type EmployeeStatus,
  type StoreEntity,
  type StoreNode,
} from './settingsData';
import { OPERATOR } from './operator';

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

// ------------------------------------------------------------------ staff draft

/** Empty-store sentinel for the assignment Select; `null` cannot be a native option value. */
const NO_STORE = '';

/** Fields the add/edit dialog exposes. The roster owns identity, role, assignment and lifecycle only. */
interface EmployeeDraft {
  id: string | null;
  name: string;
  email: string;
  phone: string;
  role: string;
  /** Node id, or NO_STORE when the seat is on the depot bench. */
  storeId: string;
  status: EmployeeStatus;
  joined: string;
}

const emptyEmployeeDraft = (): EmployeeDraft => ({
  id: null,
  name: '',
  email: '',
  phone: '',
  role: 'Sales Associate',
  storeId: NO_STORE,
  status: 'active',
  joined: new Date(SETTINGS_NOW).toISOString().slice(0, 10),
});

const draftFromEmployee = (e: Employee): EmployeeDraft => ({
  id: e.id,
  name: e.name,
  email: e.email,
  phone: e.phone,
  role: e.role,
  storeId: e.storeId ?? NO_STORE,
  status: e.status,
  joined: e.joined,
});

/** Per-field messages for inline validation. Uniqueness is checked against the live roster minus the editing row. */
const employeeErrors = (d: EmployeeDraft, roster: Employee[]): Record<'name' | 'email' | 'phone' | 'role' | 'joined', string> => {
  const emailTaken = roster.some((e) => e.id !== d.id && e.email.toLowerCase() === d.email.trim().toLowerCase());
  const digits = (d.phone.match(/\d/g) ?? []).length;
  const joined = new Date(`${d.joined}T00:00:00Z`);
  return {
    name: d.name.trim() ? '' : 'Full name is required.',
    email: !d.email.trim() ? 'Email address is required.' : !/^\S+@\S+\.\S+$/.test(d.email.trim()) ? 'Enter a valid email address.' : emailTaken ? 'Another roster record already uses this email.' : '',
    phone: !d.phone.trim() ? 'Phone number is required.' : digits < 7 ? 'Enter at least 7 digits.' : '',
    role: d.role ? '' : 'Pick the associate’s job title.',
    joined: !d.joined ? 'Join date is required.' : Number.isNaN(joined.getTime()) ? 'Use a valid date.' : joined.getTime() > SETTINGS_NOW ? 'A join date cannot sit in the future.' : '',
  };
};

/** A manager who still holds their node (active or on leave, not terminated). */
const presentManager = (e: Employee): boolean => e.status !== 'terminated' && e.role === MANAGER_ROLE;

/**
 * Domain guard the field validation cannot express: an edit that would strip the node a manager currently works
 * out of of its last manager. (A terminated associate never holds a node, so reassignment is impossible by design.)
 * Returns the reason to show, or null when the write is legitimate.
 */
const employeeGuard = (d: EmployeeDraft, roster: Employee[], storeName: (id: string | null) => string): string | null => {
  const before = roster.find((e) => e.id === d.id);
  if (before && presentManager(before) && before.storeId) {
    // The seat stays filled only if the row is still a present manager at the same node after the edit.
    const stillManagerHere = d.role === MANAGER_ROLE && d.status !== 'terminated' && d.storeId === before.storeId;
    if (!stillManagerHere) {
      const remaining = roster.filter((e) => e.id !== before.id && presentManager(e) && e.storeId === before.storeId).length;
      if (remaining === 0) return `${storeName(before.storeId)} would be left without a manager. Assign another Store Manager first.`;
    }
  }
  return null;
};

/** One configured node. */
function NodeCard({ n, staff, onEdit, onRemove }: { n: StoreNode; staff: { headcount: number; managers: number }; onEdit: () => void; onRemove: () => void }) {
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
            <p className={T.label}>Store Staff</p>
            <p className="text-[17px] font-extrabold text-slate-900 leading-tight mt-0.5" title="Derived from the roster below · updates as associates are assigned or removed">
              {fmtInt(staff.headcount)} <span className="text-[10px] font-semibold text-slate-400">on roster</span>
            </p>
            <p className={`text-[10px] mt-0.5 font-bold ${staff.managers === 0 ? 'text-rose-600' : 'text-slate-400'}`}>
              {staff.managers === 0 ? 'No manager assigned' : `${staff.managers} manager${staff.managers === 1 ? '' : 's'}`}
            </p>
          </div>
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

/**
 * Add / edit dialog for one associate. Identity, job title, node assignment and lifecycle; the headcount on every
 * node card is derived from the roster this modal writes to. Assigning a store to a terminated associate is refused
 * rather than hidden — the picker locks to "Unassigned" while the record reads Terminated — and an edit that would
 * strand a node without a manager keeps Save dead with the reason spelled out.
 */
function EmployeeModal({
  draft,
  roster,
  nodes,
  onChange,
  onClose,
  onSave,
  isNew,
}: {
  draft: EmployeeDraft;
  roster: Employee[];
  nodes: StoreNode[];
  onChange: (d: EmployeeDraft) => void;
  onClose: () => void;
  onSave: () => void;
  isNew: boolean;
}) {
  const field = 'w-full px-3.5 py-2.5 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]';
  const storeName = (id: string | null) => nodes.find((n) => n.id === id)?.name ?? 'Unassigned';

  const errors = employeeErrors(draft, roster);
  const guard = employeeGuard(draft, roster, storeName);

  // A terminated record holds no node, so the assignment picker is pinned to Unassigned until status changes.
  const assignLocked = draft.status === 'terminated';

  // Save only lights up once a field actually differs from the stored record; a fresh seat needs a name or email.
  const original = isNew ? null : roster.find((e) => e.id === draft.id) ?? null;
  const changed = isNew
    ? draft.name.trim() !== '' || draft.email.trim() !== ''
    : !!original &&
        (original.name !== draft.name ||
          original.email !== draft.email ||
          original.phone !== draft.phone ||
          original.role !== draft.role ||
          original.status !== draft.status ||
          original.joined !== draft.joined ||
          (original.storeId ?? NO_STORE) !== draft.storeId);

  // Save is dead until the record is both clean and actually edited, so the first unmet rule rides on the
  // button as its tooltip and into the footer, rather than being silently swallowed by a grey control.
  const rule = guard
    ? 'Resolve the blocker above before saving.'
    : Object.values(errors).find(Boolean) || (!changed ? 'Nothing to save yet · edit a field to enable Save.' : '');

  const submit = () => {
    if (rule !== '') return;
    onSave();
  };

  // A rule about text the operator actually typed shows under that field. Rules about empty fields stay on the
  // button, so a fresh seat does not open with four required-field warnings already fired.
  const errLine = (key: 'name' | 'email' | 'phone' | 'role' | 'joined', msg: string) =>
    msg !== '' && String(draft[key]).trim() !== '' ? <span className="block text-[10px] font-semibold text-rose-600 mt-1">{msg}</span> : null;

  return (
    <Modal title={isNew ? 'Add a store associate' : `Edit ${draft.name || 'associate'}`} sub="Identity, job title, node assignment and lifecycle. Each node card’s headcount is derived from this roster." onClose={onClose} width="max-w-xl">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Full Name<span className="text-rose-500"> *</span></span>
            <input value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="e.g. Nimal Peiris" className={`${field} mt-1.5`} />
            {errLine('name', errors.name)}
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Job Title<span className="text-rose-500"> *</span></span>
            <select value={draft.role} onChange={(e) => onChange({ ...draft, role: e.target.value })} className={`${field} mt-1.5 cursor-pointer`}>
              {STAFF_ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            {errLine('role', errors.role)}
          </label>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Email<span className="text-rose-500"> *</span></span>
          <input value={draft.email} onChange={(e) => onChange({ ...draft, email: e.target.value })} placeholder="name@aethos.retail" className={`${field} mt-1.5`} />
          {errLine('email', errors.email)}
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Phone<span className="text-rose-500"> *</span></span>
            <input value={draft.phone} onChange={(e) => onChange({ ...draft, phone: e.target.value })} placeholder="+94 77 123 4567" className={`${field} mt-1.5`} />
            {errLine('phone', errors.phone)}
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-700">Joined<span className="text-rose-500"> *</span></span>
            <input type="date" value={draft.joined} onChange={(e) => onChange({ ...draft, joined: e.target.value })} className={`${field} mt-1.5`} />
            {errLine('joined', errors.joined)}
          </label>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold text-slate-700">Assigned Node</span>
          <select
            value={draft.storeId}
            disabled={assignLocked}
            onChange={(e) => onChange({ ...draft, storeId: e.target.value })}
            title={assignLocked ? 'A terminated associate holds no node · return them to Active or On leave to reassign.' : 'Pick the fulfilment node this associate works out of, or leave them on the depot bench.'}
            className={`${field} mt-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            <option value={NO_STORE}>Unassigned · depot bench</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} · {n.code}
              </option>
            ))}
          </select>
          <span className="text-[10px] text-slate-400 mt-1 block">
            {draft.storeId === NO_STORE ? 'Not counted on any node headcount; sits on the unassigned bench.' : `Counts toward ${storeName(draft.storeId)}’s headcount on its node card.`}
          </span>
        </label>

        <div>
          <span className="text-[11px] font-bold text-slate-700">Status</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {EMPLOYEE_STATUS_KEYS.map((k) => {
              const meta = EMPLOYEE_STATUS[k];
              return (
                <button
                  key={k}
                  onClick={() => onChange({ ...draft, status: k, storeId: k === 'terminated' ? NO_STORE : draft.storeId })}
                  title={`Mark this associate as ${meta.label.toLowerCase()}`}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                    draft.status === k ? 'bg-[#094777] border-[#094777] text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {guard && <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 leading-snug">{guard}</p>}
      </div>

      <ModalFoot note={rule || 'Writes an entry to the cryptographic audit log under your operator identity.'}>
        <CancelButton onClick={onClose} />
        <button
          onClick={submit}
          disabled={rule !== ''}
          title={rule || (isNew ? 'Add this associate to the roster' : 'Save the associate and log the change')}
          className="px-4 py-2.5 bg-[#094777] hover:bg-[#07385e] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isNew ? 'Add to roster' : 'Save associate'}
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

  // ------------------------------------------------------------------ store staff roster
  const [roster, setRoster] = useState<Employee[]>(initialEmployees);
  const [empDraft, setEmpDraft] = useState<EmployeeDraft | null>(null);
  const [confirmEmp, setConfirmEmp] = useState<Employee | null>(null);
  const [eSearch, setESearch] = useState('');
  const [eStore, setEStore] = useState('all');
  const [eRole, setERole] = useState('all');
  const [eStatus, setEStatus] = useState('all');
  const [ePage, setEPage] = useState(1);
  const [ePerPage, setEPerPage] = useState(8);

  /** A node's display name for a store id; the depot bench reads as Unassigned. */
  const storeName = (id: string | null) => nodes.find((n) => n.id === id)?.name ?? 'Unassigned';

  // Node-card headcount is derived from the roster here, so the two can never disagree about a store's team size.
  const staffFor = (id: string) => ({ headcount: headcountOf(id, roster), managers: managerCountOf(id, roster) });

  // AND-chain of the search box plus the store / role / status filters; each unset filter passes everything through.
  const filteredRoster = useMemo(() => {
    const needle = eSearch.trim().toLowerCase();
    return roster.filter((e) => {
      if (eStore !== 'all') {
        if (eStore === 'unassigned' ? e.storeId !== null : e.storeId !== eStore) return false;
      }
      if (eRole !== 'all' && e.role !== eRole) return false;
      if (eStatus !== 'all' && e.status !== eStatus) return false;
      if (needle && ![e.name, e.email, e.phone, e.role, storeName(e.storeId)].some((x) => x.toLowerCase().includes(needle))) return false;
      return true;
    });
    // storeName closes over `nodes`, which only the node editors mutate; listing it keeps the search honest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster, eSearch, eStore, eRole, eStatus, nodes]);

  const ePages = Math.max(1, Math.ceil(filteredRoster.length / ePerPage));
  const eSafe = Math.min(ePage, ePages);
  const eRows = filteredRoster.slice((eSafe - 1) * ePerPage, eSafe * ePerPage);
  const roleChoices = rolesInUse(roster);
  const statusCount = (k: EmployeeStatus) => roster.filter((e) => e.status === k).length;

  // Why this associate cannot be pulled off the roster right now, or null when they can. A control that reports a
  // reason here is disabled in the row rather than left to fail on click.
  const removalBlock = (e: Employee): string | null => {
    if (e.email.toLowerCase() === OPERATOR.email.toLowerCase()) return 'This is your own operator record · you cannot remove yourself.';
    if (presentManager(e) && e.storeId && managerCountOf(e.storeId, roster) <= 1) {
      return `${storeName(e.storeId)} would be left without a manager. Assign another Store Manager before removing them.`;
    }
    return null;
  };

  /** Commit an add / edit / reassign. The node assignment lives in the same record, so this is also the assign flow. */
  const saveEmployee = () => {
    if (!empDraft) return;
    if (Object.values(employeeErrors(empDraft, roster)).some(Boolean) || employeeGuard(empDraft, roster, storeName)) return;
    const storeId = empDraft.storeId === NO_STORE ? null : empDraft.storeId;
    const fields = { name: empDraft.name.trim(), email: empDraft.email.trim(), phone: empDraft.phone.trim(), role: empDraft.role, storeId, status: empDraft.status, joined: empDraft.joined };
    if (empDraft.id) {
      const before = roster.find((e) => e.id === empDraft.id);
      setRoster((prev) => prev.map((e) => (e.id === empDraft.id ? { ...e, ...fields } : e)));
      // Describe the write the way an operator wants it in the ledger: assignment moves first, then status.
      const moved = !!before && (before.storeId ?? NO_STORE) !== (storeId ?? NO_STORE);
      const what = moved
        ? `reassigned ${storeName(before!.storeId)} → ${storeName(storeId)}`
        : before && before.status !== empDraft.status
        ? `status ${EMPLOYEE_STATUS[before.status].label} → ${EMPLOYEE_STATUS[empDraft.status].label}`
        : 'details updated';
      logEvent(moved ? 'STAFF_ASSIGNMENT' : 'STAFF_RECORD_UPDATED', `${fields.name} · ${what}. The node headcounts were re-derived from the roster.`, moved ? 'warning' : 'info', 'verified', {
        category: 'fulfilment',
        scope: `Store Staff: ${fields.name}`,
      });
      showToast(moved ? `${fields.name} assigned to ${storeName(storeId)}.` : `${fields.name} updated · ${what}.`);
    } else {
      const fresh: Employee = { id: nextEmployeeId(roster), avatar: '', ...fields };
      setRoster((prev) => [...prev, fresh]);
      logEvent('STAFF_REGISTERED', `${fields.name} added to the roster · ${fields.role}, ${storeName(storeId)}.`, 'info', 'verified', {
        category: 'fulfilment',
        scope: `Store Staff: ${fields.name}`,
      });
      showToast(`${fields.name} added · ${storeName(storeId)}.`);
    }
    setEmpDraft(null);
  };

  /** Soft removal: the record stays for history but releases its seat, so it drops off the headcount immediately. */
  const terminateEmployee = (e: Employee) => {
    setRoster((prev) => prev.map((x) => (x.id === e.id ? { ...x, status: 'terminated', storeId: null } : x)));
    // Count what the roster will read once this seat is released, derived rather than asserted.
    const after = e.storeId ? headcountOf(e.storeId, roster) - 1 : 0;
    const seat = e.storeId ? `${storeName(e.storeId)} headcount drops to ${fmtInt(after)}.` : 'they held no node assignment.';
    logEvent('STAFF_TERMINATED', `${e.name} terminated · ${e.storeId ? `their ${storeName(e.storeId)} seat was released.` : 'no active seat held.'}`, 'warning', 'verified', {
      category: 'fulfilment',
      scope: `Store Staff: ${e.name}`,
    });
    showToast(`${e.name} terminated · ${seat}`);
    setConfirmEmp(null);
  };

  /** Hard removal: the record is deleted from the roster. Guarded by the same managerless rule as terminate. */
  const deleteEmployee = (e: Employee) => {
    setRoster((prev) => prev.filter((x) => x.id !== e.id));
    logEvent('STAFF_REMOVED', `${e.name} removed from the roster · the record is deleted.`, 'critical', 'verified', {
      category: 'fulfilment',
      scope: `Store Staff: ${e.name}`,
    });
    showToast(`${e.name} removed · record deleted from the roster.`);
    setConfirmEmp(null);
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
                staff={staffFor(n.id)}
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

      {/* ------------------------------------------------------------------ staff roll-up (derived from the roster) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Kpi label="Associates on roster" value={fmtInt(roster.filter((e) => e.status !== 'terminated').length)} sub={`Across ${fmtInt(nodes.length)} fulfilment nodes`} dot="bg-emerald-500" />
        <Kpi
          label="Unassigned bench"
          value={fmtInt(roster.filter((e) => e.storeId === null && e.status !== 'terminated').length)}
          sub="Awaiting a node assignment"
          dot={roster.some((e) => e.storeId === null && e.status !== 'terminated') ? 'bg-amber-500' : 'bg-emerald-500'}
        />
        <Kpi
          label="Nodes without a manager"
          value={fmtInt(nodes.filter((n) => managerCountOf(n.id, roster) === 0).length)}
          sub={nodes.every((n) => managerCountOf(n.id, roster) > 0) ? 'Every node is manager-led' : 'Needs a Store Manager assigned'}
          dot={nodes.every((n) => managerCountOf(n.id, roster) > 0) ? 'bg-emerald-500' : 'bg-rose-500'}
        />
      </div>

      {/* ------------------------------------------------------------------ store staff roster */}
      <section className={T.card}>
        <div className={HEAD}>
          <CardHead
            title="Store & Warehouse Staff"
            sub="The associates assigned to each node. Node headcounts above are derived from this roster, never typed in."
          />
          <button onClick={() => setEmpDraft(emptyEmployeeDraft())} title="Add an associate to the roster" className={NAVY_BTN}>
            <UserPlus className="w-3.5 h-3.5" />
            Add Associate
          </button>
        </div>
        <div className={BODY}>
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <span className="relative lg:flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={eSearch}
                onChange={(e) => {
                  setESearch(e.target.value);
                  setEPage(1);
                }}
                placeholder="Search name, email, phone, role or node…"
                className={`${T.input} pr-3`}
              />
            </span>
            <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
              <Select label="Node" value={eStore} onChange={(v) => { setEStore(v); setEPage(1); }}>
                <option value="all">All Nodes ({fmtInt(nodes.length)})</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>{n.name} ({fmtInt(headcountOf(n.id, roster))})</option>
                ))}
                <option value="unassigned">Unassigned ({fmtInt(roster.filter((e) => e.storeId === null && e.status !== 'terminated').length)})</option>
              </Select>
              <Select label="Role" value={eRole} onChange={(v) => { setERole(v); setEPage(1); }}>
                <option value="all">All Roles</option>
                {roleChoices.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </Select>
              <Select label="Status" value={eStatus} onChange={(v) => { setEStatus(v); setEPage(1); }}>
                <option value="all">All ({fmtInt(roster.length)})</option>
                {EMPLOYEE_STATUS_KEYS.map((k) => (
                  <option key={k} value={k}>{EMPLOYEE_STATUS[k].label} ({fmtInt(statusCount(k))})</option>
                ))}
              </Select>
            </div>
          </div>
          {(eSearch || eStore !== 'all' || eRole !== 'all' || eStatus !== 'all') && (
            <button
              onClick={() => {
                setESearch('');
                setEStore('all');
                setERole('all');
                setEStatus('all');
                setEPage(1);
              }}
              className="text-[11px] font-bold text-slate-500 hover:text-[#094777] cursor-pointer"
            >
              Reset filters · showing {fmtInt(filteredRoster.length)} of {fmtInt(roster.length)} associates
            </button>
          )}

          <div className={T.scroll}>
            <table className={`${T.table} min-w-[900px]`}>
              <thead className={T.thead}>
                <tr className={T.headRow}>
                  <th className={T.thLead}>Associate</th>
                  <th className={T.th}>Role</th>
                  <th className={T.th}>Assigned Node</th>
                  <th className={T.th}>Status</th>
                  <th className={T.th}>Contact</th>
                  <th className={T.thTrail}>Actions</th>
                </tr>
              </thead>
              <tbody className={T.tbody}>
                {eRows.map((e) => {
                  const meta = EMPLOYEE_STATUS[e.status];
                  const blocked = removalBlock(e);
                  return (
                    <tr key={e.id} className={T.row}>
                      <td className={T.tdLead}>
                        <span className="flex items-center gap-3">
                          <Avatar src={e.avatar} initials={initialsOf(e.name)} tone="bg-[#094777] text-white text-[11px]" box="w-9 h-9" name={e.name} />
                          <span className="min-w-0">
                            <button onClick={() => setEmpDraft(draftFromEmployee(e))} className={`block text-xs font-bold hover:underline cursor-pointer truncate max-w-[180px] ${e.status === 'terminated' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                              {e.name}
                            </button>
                            <span className="block text-[10px] text-slate-500 truncate max-w-[200px]">{e.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-bold text-slate-800 whitespace-nowrap">{e.role}</p>
                        {e.role === MANAGER_ROLE && <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#094777]">Manages node</span>}
                      </td>
                      <td className={T.td}>
                        <span className={`text-[11px] ${e.storeId ? 'font-semibold text-slate-700' : 'font-bold text-amber-600'} whitespace-nowrap`}>{storeName(e.storeId)}</span>
                      </td>
                      <td className={T.td}>
                        <Chip chip={meta.chip} dot={meta.dot}>{meta.label}</Chip>
                        <p className="text-[10px] text-slate-400 mt-1.5 whitespace-nowrap">Joined {joinedLabel(e.joined)}</p>
                      </td>
                      <td className={T.td}>
                        <p className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{e.phone}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">#{e.id.toUpperCase()}</p>
                      </td>
                      <td className={T.tdTrail}>
                        <span className="inline-flex items-center gap-1.5 justify-end">
                          <button onClick={() => setEmpDraft(draftFromEmployee(e))} title={`Edit ${e.name}`} className={T.ghostBtn}>
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {/* A control that cannot act must not pretend it can: blocked removals stay visible but inert. */}
                          <button
                            onClick={() => setConfirmEmp(e)}
                            disabled={!!blocked}
                            title={blocked ?? `Terminate or remove ${e.name} from the roster`}
                            className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 disabled:hover:bg-white"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {eRows.length === 0 && (
                  <EmptyRow
                    colSpan={6}
                    title="No associate matches the current filters."
                    hint="Clear the search, pick another node, or reset every filter."
                    onReset={() => {
                      setESearch('');
                      setEStore('all');
                      setERole('all');
                      setEStatus('all');
                      setEPage(1);
                    }}
                  />
                )}
              </tbody>
            </table>
          </div>

          <div className={T.foot}>
            <span className={T.footText}>
              {filteredRoster.length === 0
                ? 'No associates to display'
                : `Showing ${fmtInt((eSafe - 1) * ePerPage + 1)} - ${fmtInt(Math.min(eSafe * ePerPage, filteredRoster.length))} of ${fmtInt(filteredRoster.length)} associates`}
            </span>
            <span className="flex flex-wrap items-center gap-3">
              <PerPage value={ePerPage} onChange={(n) => { setEPerPage(n); setEPage(1); }} options={[8, 10, 25, 50]} />
              <Pager page={eSafe} pages={ePages} onChange={setEPage} variant="chevrons" />
            </span>
          </div>
        </div>
      </section>

      {draft && <NodeModal draft={draft} onChange={setDraft} onClose={() => setDraft(null)} onSave={saveDraft} isNew={!draft.id} />}

      {empDraft && (
        <EmployeeModal draft={empDraft} roster={roster} nodes={nodes} isNew={!empDraft.id} onChange={setEmpDraft} onClose={() => setEmpDraft(null)} onSave={saveEmployee} />
      )}

      {confirmEmp && (
        <Modal
          title={`Remove ${confirmEmp.name} from the roster?`}
          sub={`${confirmEmp.role} · currently ${storeName(confirmEmp.storeId)}. Terminating keeps the record for history; removing deletes it outright.`}
          onClose={() => setConfirmEmp(null)}
          width="max-w-md"
        >
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-rose-800 leading-relaxed">
              Either action releases their node seat and drops the headcount on {storeName(confirmEmp.storeId)}. The node keeps operating only while another Store Manager remains assigned — that is why this row was reachable at all.
            </p>
          </div>
          <ModalFoot note="Every choice here is written to the cryptographic audit log with your operator identity.">
            <CancelButton onClick={() => setConfirmEmp(null)} />
            {confirmEmp.status !== 'terminated' && (
              <button onClick={() => terminateEmployee(confirmEmp)} className={`${T.ghostBtn} text-amber-700 border-amber-200 hover:bg-amber-50`}>
                Terminate · keep history
              </button>
            )}
            <button onClick={() => deleteEmployee(confirmEmp)} className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5" />
              Remove record
            </button>
          </ModalFoot>
        </Modal>
      )}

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
