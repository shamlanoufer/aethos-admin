// Inventory screen - the 'Inventory' page of the Aethos admin console, rendered by Dashboard when activeNav === 'Inventory'.
// One scroll holds the KPI strip, reorder triggers, the manual stock-adjustment form, hub cards, the paginated SKU
// master-data table, the audit ledger and two modals. No backend: inventoryData.ts seeds local state once, and
// Dashboard's home widgets (stockAlerts / allInventory) keep separate inline copies that this screen never touches.
import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Columns3,
  Check,
  Plus,
  Minus,
  Paperclip,
  X,
  ShieldCheck,
  Lock,
  Pencil,
  Ban,
  ArrowLeftRight,
  Truck,
  Warehouse,
  FileDown,
  PackagePlus,
  ClipboardCheck,
  History,
  CircleCheck,
  ChevronDown,
} from 'lucide-react';
// Seeds, class tables and formatters all come from the mock module; ui supplies the shared table primitives.
import {
  ADJUSTMENT_CLASSES,
  DAMAGE_REASONS,
  CLASS_LEDGER,
  FulfillmentNode,
  HEADLINE_TOTALS,
  NODES,
  REQUIRES_REASON,
  REORDER_TRIGGERS,
  STATUS_META,
  AdjustmentClass,
  LedgerEntry,
  Sku,
  SkuStatus,
  digest,
  fmtInt,
  fmtLkr,
  fmtUsd,
  initialLedger,
  initialSkus,
  nextPoNumber,
  statusOf,
  utcNow,
} from './inventoryData';
import { CheckRow, EmptyRow, Pager, PerPage, T } from './ui';
import { OPERATOR } from './operator';
// Stock writes feed the shared alert queue the header bell and the Notifications tab both read.
import { reportStockChange } from './alertsData';

// ------------------------------------------------------------------ props, local record types and page sizes

// The shell only hands in the toast function; every figure below is local state.
interface Props {
  showToast: (msg: string) => void;
}

// Rows-per-page offered by the PerPage control under the table.
const PER_PAGE_OPTIONS = [5, 10, 25, 50];

// A drafted replenishment order; listed only through the inbound-queue modal.
interface PurchaseOrder {
  id: string;
  sku: string;
  qty: number;
  node: string;
  state: string;
}

// A staged inter-node move that waits for a dispatch signature before it lands.
interface Transfer {
  id: string;
  skuLabel: string;
  qty: number;
  from: string;
  to: string;
}

export default function Inventory({ showToast }: Props) {
  // ------------------------------------------------------------------ state: seeded records, queues and KPI figures
  const [skus, setSkus] = useState<Sku[]>(initialSkus);
  const [nodes, setNodes] = useState<FulfillmentNode[]>(NODES);
  const [ledger, setLedger] = useState<LedgerEntry[]>(initialLedger);
  // Headline figures start at the module seed and only move with signed adjustments; they are not recomputed from rows.
  const [totals, setTotals] = useState({
    units: HEADLINE_TOTALS.units,
    valuation: HEADLINE_TOTALS.valuation,
    damaged: HEADLINE_TOTALS.damagedMtd,
  });

  // Drafted purchase orders: trigger or bulk label -> PO number, which blocks a second draft and names the queue rows.
  const [draftedPos, setDraftedPos] = useState<Record<string, string>>({});
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [queueOpen, setQueueOpen] = useState(false);

  // Staged transfers awaiting the dispatch signature that turns their transit units into hub stock.
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);

  // ---- adjustment form ----
  // Draft fields for the write-off panel; adjRef is the section the row-level Adjust action scrolls into view.
  const adjRef = useRef<HTMLDivElement>(null);
  // Panel opens pre-filled against the seeded tote SKU so the write-off flow is demonstrable on first paint.
  const [adjSku, setAdjSku] = useState('sku-tote');
  const [adjNode, setAdjNode] = useState('colombo');
  const [adjClass, setAdjClass] = useState<AdjustmentClass>('scrap');
  const [adjQty, setAdjQty] = useState(2);
  const [adjReason, setAdjReason] = useState(DAMAGE_REASONS[0]);
  const [adjNote, setAdjNote] = useState(
    'Outer leather scuffed during courier transit from Galle workshop. Zipper pull missing. Tagged for write-off and salvage pool #DMG-8821. COGS adjustment approved.'
  );
  // Evidence file is display-only: a real pick stores just its name and a human-readable size string.
  const [attachment, setAttachment] = useState<{ name: string; meta: string } | null>({
    name: 'inspection_scuff_proof.jpg',
    meta: '1.8 MB • Uploaded by Sarah J.',
  });
  // Switch decides whether the signed unit delta also moves the valuation KPI.
  const [deductCogs, setDeductCogs] = useState(true);

  // ---- master data table ----
  // Filter state for the SKU table; each control that changes the row set also rewinds paging to page 1.
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SkuStatus>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [nodeFilter, setNodeFilter] = useState('all');
  const [belowRp, setBelowRp] = useState(false);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  // The three optional columns; the Columns popover keys mirror these names.
  const [cols, setCols] = useState({ upc: true, onHand: true, allocated: true });
  // SKU ids ticked for the bulk bar; the selection survives paging and filtering until cleared.
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(5);

  // ------------------------------------------------------------------ derived metrics: status pills and critical KPI
  const statusCounts = useMemo(() => {
    // Counts every row through the same statusOf() precedence the table renders, so pills and rows agree.
    const acc: Record<SkuStatus, number> = { 'in-stock': 0, low: 0, out: 0, damaged: 0 };
    skus.forEach((s) => {
      acc[statusOf(s)] += 1;
    });
    return acc;
  }, [skus]);

  const critical = useMemo(() => {
    // Only watchlisted rows that already read depleted or low reach the card; damaged holds are not counted.
    const depleted = skus.filter((s) => s.critical && statusOf(s) === 'out').length;
    const buffer = skus.filter((s) => s.critical && statusOf(s) === 'low').length;
    return { depleted, buffer, total: depleted + buffer };
  }, [skus]);

  // ------------------------------------------------------------------ filter predicate and pagination window
  const filtered = useMemo(() => {
    // Free text matches name, sku, bin, upc and variant as one lowercase haystack.
    const needle = q.trim().toLowerCase();
    return skus.filter((s) => {
      if (needle && !`${s.name} ${s.sku} ${s.bin} ${s.upc} ${s.variant}`.toLowerCase().includes(needle)) return false;
      if (statusFilter !== 'all' && statusOf(s) !== statusFilter) return false;
      if (nodeFilter !== 'all' && s.node !== nodeFilter) return false;
      // The two toggles stack with the rest: 'below reorder point' keeps available at or under the margin.
      if (belowRp && s.available > s.reorderPoint) return false;
      if (criticalOnly && !s.critical) return false;
      return true;
    });
  }, [skus, q, statusFilter, nodeFilter, belowRp, criticalOnly]);

  // Clamped page index: shrinking the result set cannot leave the table parked on an empty page.
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  // Header checkbox lights up only when every row of the visible page is ticked.
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((r) => selected.includes(r.id));

  // Adjustment panel bindings: the hub falls back to the first card, and the COGS preview is LKR unit cost x quantity.
  const activeNode = nodes.find((n) => n.id === adjNode) ?? nodes[0];
  const adjTarget = skus.find((s) => s.id === adjSku);
  const cogsHit = adjTarget ? adjTarget.unitCost * adjQty : 0;

  // ------------------------------------------------------------------ state writers: audit ledger and hub stock
  // Newest-first write. The row id and the digest hash are minted here; callers pass only the visible fields.
  const pushLedger = (entry: Omit<LedgerEntry, 'id' | 'hash'> & { hash?: string }) =>
    setLedger((l) => [
      { ...entry, id: `led-${Date.now()}-${l.length}`, hash: entry.hash ?? `inv_${digest(entry.title + entry.sub + entry.delta)}` },
      ...l,
    ]);

  // Hub counters move by the patch deltas with a floor of zero, so a bad delta cannot drive a node negative.
  const moveNodeStock = (nodeId: string, patch: Partial<FulfillmentNode>) =>
    setNodes((list) =>
      list.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              available: Math.max(0, n.available + (patch.available ?? 0)),
              reserved: Math.max(0, n.reserved + (patch.reserved ?? 0)),
              transit: Math.max(0, n.transit + (patch.transit ?? 0)),
            }
          : n
      )
    );

  // ------------------------------------------------------------------ stock-adjustment handlers
  const resetAdjustment = () => {
    // Clears the draft: the SKU selector falls back to its empty placeholder while the hub choice is kept.
    setAdjSku('');
    setAdjQty(1);
    setAdjNote('');
    setAttachment(null);
    setAdjClass('scrap');
    setAdjReason(DAMAGE_REASONS[0]);
  };

  const submitAdjustment = () => {
    // Guards run in order and each one toasts instead of signing, so no partial write reaches the ledger.
    if (!adjTarget) {
      showToast('Select a target product / SKU before signing the adjustment.');
      return;
    }
    if (adjQty < 1) {
      showToast('Adjustment quantity must be at least 1 unit.');
      return;
    }
    // Scrap and theft are the classes REQUIRES_REASON insists on a reason code for.
    if (REQUIRES_REASON.includes(adjClass) && !adjReason) {
      showToast('A damage reason code is required for write-offs.');
      return;
    }
    // Write-offs may only consume sellable units; damaged and allocated stock is not theirs to burn.
    if ((adjClass === 'scrap' || adjClass === 'theft') && adjQty > adjTarget.available) {
      showToast(`Only ${adjTarget.available} sellable units available to write off for ${adjTarget.sku}.`);
      return;
    }
    // A physical recount cannot come in under the units already committed to open orders.
    if (adjClass === 'cycle' && adjQty < adjTarget.allocated) {
      showToast('Physical count cannot be lower than the allocated units on this SKU.');
      return;
    }

    const meta = CLASS_LEDGER[adjClass];
    const before = adjTarget;
    // Working copy of the row; the state write happens once, after the class maths below.
    const next: Sku = { ...before };
    let unitDelta = 0;
    // Only scrap grows the damaged hold, so it is the sole class that moves the damaged MTD KPI.
    let damagedDelta = 0;

    if (adjClass === 'cycle') {
      // Cycle count is authoritative: on hand becomes the typed figure and available absorbs what is left over.
      unitDelta = adjQty - before.onHand;
      next.onHand = adjQty;
      next.available = Math.max(0, adjQty - before.allocated - before.damaged);
    } else if (adjClass === 'return') {
      // A QC-passed return adds units back and burns the same count off the damaged hold.
      unitDelta = adjQty;
      next.onHand = before.onHand + adjQty;
      next.available = before.available + adjQty;
      next.damaged = Math.max(0, before.damaged - adjQty);
    } else {
      // Scrap and theft both subtract from on hand and available, floored at zero.
      unitDelta = -adjQty;
      damagedDelta = adjClass === 'scrap' ? adjQty : 0;
      next.onHand = Math.max(0, before.onHand - adjQty);
      next.available = Math.max(0, before.available - adjQty);
      next.damaged = before.damaged + damagedDelta;
    }

    // The debit is LKR unit cost x units; the valuation figure it feeds is printed in dollars.
    const valuationDelta = deductCogs ? unitDelta * before.unitCost : 0;

    // Rows are swapped by id, so the table, the filter counts and the form all read the new figure next render.
    setSkus((list) => list.map((s) => (s.id === before.id ? next : s)));
    // The same figure feeds the operations alert queue the header bell reads: emptying a SKU, dipping under the
    // margin or growing a damaged hold raises a row, and a restock back over the margin closes the live one.
    reportStockChange(before, next);
    setTotals((t) => ({
      units: t.units + unitDelta,
      damaged: t.damaged + damagedDelta,
      valuation: t.valuation + valuationDelta,
    }));
    // The hub card takes the same unit delta the row did.
    moveNodeStock(adjNode, { available: unitDelta });

    // Ledger kinds collapse the four classes into three: theft is filed as scrap, a recount as an allocation.
    pushLedger({
      kind: adjClass === 'return' ? 'return' : adjClass === 'cycle' ? 'alloc' : 'scrap',
      title: meta.title,
      sub: `Reason: ${adjReason} • Actor: Marcus George (Super Admin) • Node: ${activeNode.short} • SKU: ${before.sku}${
        deductCogs ? '' : ' • COGS debit skipped'
      }`,
      delta: `${meta.sign}${adjQty} ${adjQty === 1 ? 'Unit' : 'Units'}`,
      tone: meta.tone,
      time: utcNow(),
    });

    showToast(
      `Adjustment signed · ${before.sku} ${meta.sign}${adjQty} units · ledger ${activeNode.ledgerNode}`
    );
    // Signed: quantity, note and evidence clear, while the SKU, hub, class and reason stay for the next write-off.
    setAdjQty(1);
    setAdjNote('');
    setAttachment(null);
  };

  // ------------------------------------------------------------------ purchase order drafting
  const createPo = (label: string, skuCode: string, qty: number, nodeShort: string) => {
    // nextPoNumber() reads the numbers already handed out, so two drafts cannot collide; the label is the id key.
    const number = nextPoNumber(Object.values(draftedPos));
    setDraftedPos((d) => ({ ...d, [label]: number }));
    setPos((list) => [{ id: number, sku: skuCode, qty, node: nodeShort, state: 'Drafted' }, ...list]);
    // Drafted units are staged as in-transit at the destination hub; they never touch the SKU rows.
    const node = nodes.find((n) => n.short === nodeShort);
    if (node) moveNodeStock(node.id, { transit: qty });
    return number;
  };

  const draftTriggerPo = (triggerId: string) => {
    // Keyed by trigger id, so a card's button can only fire once per session.
    if (draftedPos[triggerId]) return;
    const t = REORDER_TRIGGERS.find((x) => x.id === triggerId);
    if (!t) return;
    // Trigger labels carry a 'SKU: ' prefix that the purchase-order record strips off.
    const number = createPo(triggerId, t.sku.replace('SKU: ', ''), t.poQty, t.node);
    pushLedger({
      kind: 'restock',
      title: 'Inbound Purchase Order Restock',
      sub: `PO #${number} • ${t.sku} • ${t.poQty} units staged for dock intake • Actor: Marcus George • Node: ${t.node}`,
      delta: `+${t.poQty} Units`,
      tone: 'emerald',
      time: utcNow(),
    });
    showToast(`${number} drafted for ${t.name} (${t.poQty} units inbound).`);
  };

  // ------------------------------------------------------------------ bulk actions on the table selection
  const bulkRestock = () => {
    const rows = skus.filter((s) => selected.includes(s.id));
    if (rows.length === 0) {
      showToast('Select at least one SKU row to raise a restock order.');
      return;
    }
    // Order each row up to twice its reorder point, floored at 10 units apiece, then sum the whole selection.
    const qty = rows.reduce((sum, s) => sum + Math.max(10, s.reorderPoint * 2 - s.available), 0);
    // The timestamped label keeps this order out of the trigger cards' draftedPos keys.
    const number = createPo(`bulk-${Date.now()}`, `${rows.length} SKU${rows.length === 1 ? '' : 's'}`, qty, 'Colombo Central');
    pushLedger({
      kind: 'restock',
      title: 'Bulk Inbound Purchase Order Restock',
      sub: `PO #${number} • ${rows.length} SKU${rows.length === 1 ? '' : 's'} consolidated • ${fmtInt(qty)} units staged • Actor: Marcus George • Dock Colombo Central`,
      delta: `+${qty} Units`,
      tone: 'emerald',
      time: utcNow(),
    });
    showToast(`${number} drafted across ${rows.length} selected SKU${rows.length === 1 ? '' : 's'} (${fmtInt(qty)} units).`);
    setSelected([]);
  };

  // ------------------------------------------------------------------ inter-node transfers and dispatch
  const submitTransfer = (skuLabel: string, from: string, to: string, qty: number) => {
    // The source hub has to hold the units; nothing caps it against the SKU's own stock at that node.
    const source = nodes.find((n) => n.id === from);
    if (!source || qty < 1 || qty > source.available) {
      showToast(`Transfer rejected · only ${source ? fmtInt(source.available) : 0} units at ${source?.short ?? 'source'}.`);
      return;
    }
    const target = nodes.find((n) => n.id === to);
    // The source loses them now; the destination only books them once dispatch is signed.
    moveNodeStock(from, { available: -qty });
    moveNodeStock(to, { transit: qty });
    // Sequential TR-41xx ids counted off the staged list.
    const id = `TR-${String(4100 + transfers.length)}`;
    setTransfers((list) => [...list, { id, skuLabel, qty, from: source.short, to: target?.short ?? '' }]);
    setTransferOpen(false);
    showToast(`${id} staged · ${qty} units reserved for dispatch to ${target?.short}.`);
  };

  const initiateDispatch = () => {
    if (transfers.length === 0) {
      showToast('No staged inter-node transfers awaiting a dispatch signature.');
      return;
    }
    transfers.forEach((t) => {
      // Destination is matched by its short name, since the staged record kept the label rather than the id.
      const target = nodes.find((n) => n.short === t.to);
      if (target) moveNodeStock(target.id, { transit: -t.qty, available: t.qty });
      pushLedger({
        kind: 'dispatch',
        title: 'Inter-Node Consignment Dispatch',
        sub: `${t.id} • ${t.skuLabel} • ${t.from} → ${t.to} • Signed by Marcus George • Bin intake bound`,
        delta: `+${t.qty} Units`,
        tone: 'emerald',
        time: utcNow(),
      });
    });
    const count = transfers.length;
    setTransfers([]);
    showToast(`${count} consignment${count === 1 ? '' : 's'} released and bound to bin intake.`);
  };

  // ------------------------------------------------------------------ row actions and filter reset
  const loadIntoAdjustment = (s: Sku) => {
    // Table pencil: copy the row and its hub into the adjustment panel, then scroll that panel into view.
    setAdjSku(s.id);
    setAdjNode(s.node);
    // The clamp is against 1, so the quantity always restarts at a single unit whatever the row holds.
    setAdjQty(Math.max(1, Math.min(s.available, 1)));
    adjRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(`${s.sku} loaded into the adjustment ledger.`);
  };

  const resetTableFilters = () => {
    // Shared by the popover button and the empty state: clears search, hub, both toggles and the status pill.
    setQ('');
    setStatusFilter('all');
    setNodeFilter('all');
    setBelowRp(false);
    setCriticalOnly(false);
    setPage(1);
  };

  // ------------------------------------------------------------------ render: one scrolling page, modals mounted last
  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Inventory</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Monitor multi-depot SKU balances, resolve urgent low-depletion triggers, execute manual stock
          reconciliation, and audit real-time warehouse ledger movements.
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Cards one, three and four print the seeded totals state; card two counts live rows through the memos. */}
        <Kpi
          label="TOTAL SKUS ON HAND"
          value={fmtInt(totals.units)}
          trend="↑ +12.4%"
          note={`Across ${HEADLINE_TOTALS.nodeCount} Fulfillment Nodes`}
        />
        <Kpi
          label="CRITICAL & LOW STOCK"
          value={`${critical.total} SKUs`}
          labelTone="text-rose-600"
          valueTone="text-rose-600"
          dot="bg-amber-500"
          note={`${critical.depleted} Depleted • ${critical.buffer} Low Buffer`}
        />
        <Kpi
          label="DAMAGED / WRITTENOFF(MTD)"
          value={`${fmtInt(totals.damaged)} Items`}
          trend="↑ +12.4%"
          note="PO-8924 & PO-8931 • ETA"
        />
        <Kpi
          label="INVENTORY VALUATION"
          value={fmtUsd(totals.valuation)}
          note="COGS GAAP Reconciled"
        />
      </div>

      {/* Urgent low-stock reorder triggers */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Urgent Low-Stock Reorder Triggers</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {REORDER_TRIGGERS.length} fast-moving SKUs fell below threshold safety margins in current cycle
            </p>
          </div>
          <span className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
          {REORDER_TRIGGERS.map((t) => {
            // draftedPos is keyed by trigger id: once drafted, the card shows the number and the button locks.
            const po = draftedPos[t.id];
            return (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      t.unitsLeft <= 3 ? 'bg-rose-100 text-rose-700' : 'bg-orange-100 text-orange-700'
                    }`}
                  >
                    {t.unitsLeft} Units Left
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">Min: {t.min}</span>
                </div>
                <p className="text-sm font-bold text-slate-900 mt-2.5 leading-snug">{t.name}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t.sku} • {t.node}
                </p>
                <div className="flex items-center justify-between gap-2 mt-4">
                  <span className="text-[11px] font-bold text-rose-600">Runout: {t.runout}</span>
                  <button
                    onClick={() => draftTriggerPo(t.id)}
                    disabled={Boolean(po)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      po
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-100 cursor-default'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {po && <Check className="w-3 h-3" />}
                    <span>{po ? `${po} Drafted` : 'Draft Restock PO'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Adjustment + hubs */}
      <div className="grid grid-cols-12 gap-6 items-start">
        <section ref={adjRef} className="col-span-12 xl:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
          <h3 className="text-base font-bold text-slate-900">Manual Stock Adjustment &amp; Damaged Goods Disposition</h3>
          <p className="text-[11px] text-slate-500 mt-1">
            Cryptographic inventory write-off ledger with audit record tracking
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
            <Field label="Select Target Product / SKU" required>
              <select
                value={adjSku}
                onChange={(e) => {
                  // Choosing a SKU also moves the hub selector to the node that holds it.
                  setAdjSku(e.target.value);
                  const picked = skus.find((s) => s.id === e.target.value);
                  if (picked) setAdjNode(picked.node);
                }}
                className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] cursor-pointer"
              >
                <option value="">Choose a SKU to reconcile…</option>
                {skus.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.sku})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Fulfillment Node / Depot" required>
              <select
                value={adjNode}
                onChange={(e) => setAdjNode(e.target.value)}
                className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] cursor-pointer"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.select}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <p className="text-[11px] font-bold text-slate-700 mt-5 mb-2">Adjustment Classification</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {ADJUSTMENT_CLASSES.map((c) => {
              const on = adjClass === c.id;
              const scrap = c.id === 'scrap';
              return (
                <button
                  key={c.id}
                  onClick={() => setAdjClass(c.id)}
                  className={`text-left rounded-xl border px-3 py-2.5 flex items-start gap-2 cursor-pointer transition-colors ${
                    on
                      ? scrap
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-[#094777]/5 border-[#094777]/30'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      on ? (scrap ? 'border-rose-500' : 'border-[#094777]') : 'border-slate-300'
                    }`}
                  >
                    {on && <span className={`w-1.5 h-1.5 rounded-full ${scrap ? 'bg-rose-500' : 'bg-[#094777]'}`} />}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[11px] font-bold ${on && scrap ? 'text-rose-700' : 'text-slate-800'}`}>
                      {c.label}
                    </span>
                    <span className="block text-[10px] text-slate-500">{c.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
            {/* For the recount class this field takes an absolute physical count instead of a delta. */}
            <Field label={adjClass === 'cycle' ? 'Physical Count Quantity (Authoritative)' : 'Adjustment Quantity (Auto-decrement)'}>
              <div className="flex items-stretch gap-2">
                {/* Stepper floors at one unit and has no ceiling; a blank field reads as 1 and submit does the real guard. */}
                <button
                  onClick={() => setAdjQty((v) => Math.max(1, v - 1))}
                  className="w-10 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer flex items-center justify-center"
                  title="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-rose-600">-</span>
                  <input
                    type="number"
                    min={1}
                    value={adjQty}
                    onChange={(e) => setAdjQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full pl-9 pr-16 py-2.5 text-sm font-bold text-center border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                    Units
                  </span>
                </div>
                <button
                  onClick={() => setAdjQty((v) => v + 1)}
                  className="w-10 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer flex items-center justify-center"
                  title="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {/* Live variance against booked on hand, offered only while the recount class is selected. */}
              {adjClass === 'cycle' && adjTarget && (
                <p className="mt-2 text-[10px] font-semibold text-slate-500">
                  Recount sets on hand to {fmtInt(adjQty)} — variance {adjQty - adjTarget.onHand >= 0 ? '+' : ''}
                  {fmtInt(adjQty - adjTarget.onHand)} against {fmtInt(adjTarget.onHand)} booked.
                </p>
              )}
            </Field>
            {/* Reason codes stay mandatory for scrap and theft and are disabled for returns and recounts. */}
            <Field label="Damage Reason Code" required={REQUIRES_REASON.includes(adjClass)}>
              <select
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                disabled={adjClass === 'return' || adjClass === 'cycle'}
                className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {DAMAGE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Condition Inspection Note &amp; Salvage Disposition" className="mt-5">
            <textarea
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              rows={3}
              placeholder="Describe the physical condition, salvage pool assignment and approval trail…"
              className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777] resize-y"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 flex items-center gap-3">
              <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
              {attachment ? (
                <>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-slate-800 truncate">{attachment.name}</p>
                    <p className="text-[10px] text-slate-500 truncate">{attachment.meta}</p>
                  </div>
                  <CircleCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <button onClick={() => setAttachment(null)} className="text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove evidence file">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <label className="flex-1 text-[11px] font-semibold text-[#094777] cursor-pointer hover:underline">
                  Attach inspection evidence (JPG / PDF up to 8 MB)
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      // A pick only records the name and a size string; nothing is uploaded in this mock.
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setAttachment({
                        name: file.name,
                        meta: `${
                          file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`
                        } • Uploaded by ${OPERATOR.short}`,
                      });
                      showToast(`${file.name} attached to the write-off evidence chain.`);
                    }}
                  />
                </label>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                {/* Debit preview is LKR unit cost x quantity; the hard-coded figure is the no-SKU placeholder. */}
                <p className="text-[11px] font-bold text-slate-800">Deduct COGS from Merchant</p>
                <p className="text-[10px] text-slate-500 truncate">
                  {adjTarget ? `${fmtLkr(cogsHit)} debit balance` : 'LKR 73,000 debit balance'}
                </p>
              </div>
              <button
                onClick={() => setDeductCogs((v) => !v)}
                className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors cursor-pointer ${
                  deductCogs ? 'bg-[#094777]' : 'bg-slate-200'
                }`}
                title="Toggle COGS deduction"
              >
                <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${deductCogs ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </div>

          {/* Footer: signing names the hub picked above; Discard clears the draft without a ledger write. */}
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Ledger Node: {activeNode.ledgerNode}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  resetAdjustment();
                  showToast('Adjustment discarded. No ledger write was made.');
                }}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Discard
              </button>
              <button
                onClick={submitAdjustment}
                className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-semibold hover:bg-rose-700 cursor-pointer flex items-center gap-2 shadow-xs"
              >
                <Lock className="w-3.5 h-3.5" />
                Submit Adjustment &amp; Sign
              </button>
            </div>
          </div>
        </section>

        {/* Warehouse hubs */}
        <section className="col-span-12 xl:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Warehouse Hubs &amp; Nodes</h3>
            <span className="text-[10px] font-bold text-emerald-600">{nodes.length} Active Nodes</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Real-time synchronized inventory levels partitioned by physical distribution facilities.
          </p>

          <div className="space-y-4 mt-4">
            {nodes.map((n) => (
              <div key={n.id} className="rounded-xl border border-slate-200 p-4">
                {/* Counters live in node state, while the bar keeps its seeded util figure - adjustments never move it. */}
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-start gap-2 text-xs font-bold text-slate-900">
                    <Warehouse className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{n.card}</span>
                  </span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                      n.tone === 'emerald' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {n.tag}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3">
                  {[
                    ['AVAILABLE', fmtInt(n.available), 'text-slate-900'],
                    ['RESERVED', fmtInt(n.reserved), 'text-orange-600'],
                    ['IN TRANSIT', fmtInt(n.transit), 'text-slate-900'],
                  ].map(([label, value, tone]) => (
                    <div key={label as string} className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-2">
                      <span className="block text-[8px] font-bold text-slate-400 tracking-wider">{label}</span>
                      <span className={`block text-sm font-extrabold mt-0.5 ${tone}`}>{value}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-3">
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#094777] rounded-full transition-all" style={{ width: `${n.util}%` }} />
                  </div>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-[10px] text-slate-500">{n.util}% Bin Utilization</span>
                    <span className="text-[10px] text-slate-500">Capacity: {fmtInt(n.capacity)} Units</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Two actions: stage a hub-to-hub move, then sign every staged consignment in one pass. */}
          <div className="flex items-center gap-2 mt-4">
            <button
              onClick={() => setTransferOpen(true)}
              className="flex-1 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
              Inter-Node Transfer
            </button>
            <button
              onClick={initiateDispatch}
              className="flex-1 px-3 py-2 bg-[#094777] text-white rounded-xl text-[11px] font-semibold hover:bg-[#07385e] cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Truck className="w-3.5 h-3.5" />
              Initiate Dispatch{transfers.length > 0 ? ` (${transfers.length})` : ''}
            </button>
          </div>
        </section>
      </div>

      {/* SKU master data */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Inventory SKU Master Data</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Search and control real-time inventory units, storage bins, barcodes, and dynamic safety buffers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => {
                  setShowFilters((v) => !v);
                  setShowColumns(false);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                Filters
              </button>
              {showFilters && (
                <div className="absolute right-0 top-9 z-30 w-60 bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5">
                  {/* Hub and the two toggles stack onto the search text; each change rewinds to page one. */}
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Refine ledger rows</p>
                  <select
                    value={nodeFilter}
                    onChange={(e) => {
                      setNodeFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-2.5 py-2 text-[11px] border border-slate-200 rounded-lg bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
                  >
                    <option value="all">All fulfillment nodes</option>
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.short}
                      </option>
                    ))}
                  </select>
                  <Toggle label="Only below reorder point" on={belowRp} onChange={() => { setBelowRp((v) => !v); setPage(1); }} />
                  <Toggle label="Critical watchlist only" on={criticalOnly} onChange={() => { setCriticalOnly((v) => !v); setPage(1); }} />
                  <button
                    onClick={resetTableFilters}
                    className="w-full py-1.5 text-[11px] font-semibold text-[#094777] hover:bg-[#094777]/5 rounded-lg cursor-pointer"
                  >
                    Reset all filters
                  </button>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                onClick={() => {
                  setShowColumns((v) => !v);
                  setShowFilters(false);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"
              >
                <Columns3 className="w-3.5 h-3.5 text-slate-500" />
                Columns
              </button>
              {showColumns && (
                <div className="absolute right-0 top-9 z-30 w-52 bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5">
                  {/* Cosmetic only: these toggles hide cells, they never change rows, counts or the empty state. */}
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Visible columns</p>
                  {(
                    [
                      ['upc', 'Barcode / UPC'],
                      ['onHand', 'On Hand'],
                      ['allocated', 'Allocated'],
                    ] as const
                  ).map(([key, label]) => (
                    <Toggle key={key} label={label} on={cols[key]} onChange={() => setCols((c) => ({ ...c, [key]: !c[key] }))} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU, barcode (ISBN/UPC), product title, bin…"
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 focus:border-[#094777]"
            />
          </div>
          {/* Status pills count the whole list, so their totals hold even while a filter hides rows. */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <Pill label={`All (${fmtInt(skus.length)})`} on={statusFilter === 'all'} onClick={() => { setStatusFilter('all'); setPage(1); }} tone="slate" />
            <Pill label={`In Stock (${fmtInt(statusCounts['in-stock'])})`} on={statusFilter === 'in-stock'} onClick={() => { setStatusFilter('in-stock'); setPage(1); }} tone="slate" />
            <Pill label={`Low Stock (${statusCounts.low})`} on={statusFilter === 'low'} onClick={() => { setStatusFilter('low'); setPage(1); }} tone="amber" />
            <Pill label={`Out of Stock (${statusCounts.out})`} on={statusFilter === 'out'} onClick={() => { setStatusFilter('out'); setPage(1); }} tone="rose" />
            <Pill label={`Damaged Hold (${statusCounts.damaged})`} on={statusFilter === 'damaged'} onClick={() => { setStatusFilter('damaged'); setPage(1); }} tone="orange" />
          </div>
        </div>

        {/* Bulk bar mounts only while rows are ticked; the export button is a toast, no file is written. */}
        {selected.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#094777]/20 bg-[#094777]/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-bold text-[#094777]">{selected.length} SKU{selected.length === 1 ? '' : 's'} selected</span>
            <div className="flex items-center gap-2">
              <button
                onClick={bulkRestock}
                className="px-3 py-1.5 bg-[#094777] text-white rounded-lg text-[11px] font-semibold hover:bg-[#07385e] cursor-pointer flex items-center gap-1.5"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                Draft Consolidated Restock PO
              </button>
              <button
                onClick={() => {
                  showToast(`Exported ${selected.length} SKU rows to inventory_master.csv.`);
                  setSelected([]);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" />
                Export Selected
              </button>
              <button onClick={() => setSelected([])} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer" title="Clear selection">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------ table rendering: the current page slice */}
        <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden">
        <div className={T.scroll}>
          <table className={`${T.table} min-w-[860px]`}>
            <thead className={T.thead}>
              <tr className={T.headRow}>
                <th className={T.thLead}>
                  {/* Header tick works on the visible page only; ids selected on other pages are left alone. */}
                  <CheckRow
                    on={allOnPageSelected}
                    onClick={() =>
                      setSelected((list) =>
                        allOnPageSelected
                          ? list.filter((id) => !pageRows.some((r) => r.id === id))
                          : Array.from(new Set([...list, ...pageRows.map((r) => r.id)]))
                      )
                    }
                  />
                </th>
                <th className={T.th}>Product &amp; SKU</th>
                <th className={T.th}>Location &amp; Bin</th>
                {cols.upc && <th className={T.th}>Barcode / UPC</th>}
                {cols.onHand && <th className={T.th}>On Hand</th>}
                <th className={T.th}>Available</th>
                {cols.allocated && <th className={T.th}>Allocated</th>}
                <th className={T.th}>Status</th>
                <th className={T.thTrail}>Actions</th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {pageRows.map((s) => {
                // Status drives the chip, the dot, the bar tone and the thumbnail fallback further down.
                const status = statusOf(s);
                const meta = STATUS_META[status];
                // Availability is graded against twice the reorder point, so sitting on the margin reads half full.
                const fill = Math.min(100, Math.round((s.available / Math.max(1, s.reorderPoint * 2)) * 100));
                return (
                  <tr key={s.id} className={`${T.row} ${selected.includes(s.id) ? T.rowOn : ''}`}>
                    <td className={T.tdLead}>
                      <CheckRow
                        on={selected.includes(s.id)}
                        onClick={() =>
                          setSelected((list) => (list.includes(s.id) ? list.filter((x) => x !== s.id) : [...list, s.id]))
                        }
                      />
                    </td>
                    <td className={T.td}>
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {/* Depleted rows show the ban glyph even when they have a photo; the rest fall back to initials. */}
                          {status === 'out' ? (
                            <Ban className="w-4 h-4 text-rose-400" />
                          ) : s.image ? (
                            <img src={s.image} alt={s.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[10px] font-extrabold text-slate-500">{s.monogram ?? 'AE'}</span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-slate-900 truncate">{s.name}</span>
                          <span className="block text-[10px] text-slate-400 font-mono truncate">
                            {s.sku} • {s.variant}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className={T.td}>
                      {/* Bin text is stored on the row; the hub label is looked up from the node id each render. */}
                      <span className="block text-[11px] font-bold text-slate-800">
                        {nodes.find((n) => n.id === s.node)?.short}
                      </span>
                      <span className="block text-[10px] text-slate-500">{s.bin}</span>
                    </td>
                    {cols.upc && <td className={`${T.td} text-[11px] font-mono`}>{s.upc}</td>}
                    {cols.onHand && (
                      <td className={`${T.td} text-xs font-bold ${status === 'out' ? 'text-rose-600' : 'text-slate-900'}`}>{s.onHand}</td>
                    )}
                    <td className={T.td}>
                      <span className={`block text-xs font-bold ${status === 'out' ? 'text-rose-600' : status === 'low' ? 'text-orange-600' : 'text-emerald-600'}`}>
                        {s.available}
                      </span>
                      {/* Any row with stock keeps a visible 8% sliver; only truly empty rows show an empty track. */}
                      <span className="block w-16 h-1 rounded-full bg-slate-100 mt-1 overflow-hidden">
                        <span className={`block h-full rounded-full ${meta.bar}`} style={{ width: `${Math.max(fill, s.available > 0 ? 8 : 0)}%` }} />
                      </span>
                    </td>
                    {cols.allocated && <td className={`${T.td} text-xs font-semibold`}>{s.allocated}</td>}
                    <td className={T.td}>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.chip}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                        {meta.label(s)}
                      </span>
                    </td>
                    <td className={T.tdTrail}>
                      <button
                        onClick={() => loadIntoAdjustment(s)}
                        className="p-1.5 text-slate-400 hover:text-[#094777] cursor-pointer"
                        title={`Adjust ${s.sku}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <EmptyRow
                  colSpan={9}
                  title="No SKUs match the current filters."
                  hint="Try a different fulfillment node, or clear the search and toggles."
                  onReset={resetTableFilters}
                />
              )}
            </tbody>
          </table>
        </div>

        {/* Footer range is derived from the clamped page, so it never claims rows past the filtered total. */}
        <div className={T.foot}>
          <span className={T.footText}>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * perPage + 1} – {Math.min(safePage * perPage, filtered.length)} of{' '}
            {fmtInt(filtered.length)} SKUs
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <PerPage
              value={perPage}
              options={PER_PAGE_OPTIONS}
              onChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
            />
            <Pager page={safePage} pages={pageCount} onChange={setPage} variant="chevrons" />
          </div>
        </div>
        </div>
      </section>

      {/* Audit ledger */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Stock Movement &amp; Change Audit Ledger</h3>
            <p className="text-[11px] text-slate-500 mt-0.5 max-w-xl">
              Immutable chronologically sequenced inventory events matching order dispatch receipts
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            SHA-256 Ledger Synchronized
          </span>
        </div>

        {/* Feed rows keep the order they were written in: pushLedger prepends, so the newest movement is on top. */}
        <div className="mt-4 space-y-2.5">
          {ledger.map((e) => (
            <div key={e.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3">
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${LEDGER_ICON_TONE[e.kind]}`}>
                {LEDGER_ICON[e.kind]}
              </span>
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900">{e.title}</span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${LEDGER_DELTA_TONE[e.tone]}`}>{e.delta}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">{e.sub}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] font-semibold text-slate-600">{e.time}</p>
                <p className="text-[10px] font-mono text-slate-400">hash: {e.hash}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Correlation card reports staged transfers as pending discrepancies and opens the drafted-PO queue. */}
        <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Active Dispatch Correlation</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">Omnichannel Order Synchronization Feed</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Real-time binding with live order manifest snapshot. {transfers.length} pending discrepancies.
            </p>
          </div>
          <button
            onClick={() => setQueueOpen(true)}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"
          >
            View Inbound Queue
            <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
          </button>
        </div>
      </section>

      {/* ------------------------------------------------------------------ modals: transfer staging and inbound queue */}
      {transferOpen && (
        <Modal title="Inter-Node Stock Transfer" subtitle="Move sellable units between fulfillment nodes. Dispatch signature releases them into the destination bins." onClose={() => setTransferOpen(false)}>
          <TransferForm
            skus={skus}
            nodes={nodes}
            onCancel={() => setTransferOpen(false)}
            onSubmit={submitTransfer}
          />
        </Modal>
      )}

      {/* Queue lists the drafted orders only; rows are append-only and every one keeps the Drafted state. */}
      {queueOpen && (
        <Modal title="Inbound Purchase Order Queue" subtitle="Drafted and staged replenishment consignments across all fulfillment nodes." onClose={() => setQueueOpen(false)}>
          {pos.length === 0 ? (
            <div className="py-10 text-center">
              <Truck className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-600 mt-2">No inbound purchase orders drafted yet.</p>
              <p className="text-[11px] text-slate-500 mt-1">Use “Draft Restock PO” on a low-stock trigger to stage one.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pos.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{p.id}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {p.sku} • {p.node}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-emerald-600">+{fmtInt(p.qty)} units</p>
                    <p className="text-[10px] font-mono text-slate-400">{p.state}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ledger icon and tone lookup tables
// Keyed by LedgerEntry kind and tone; the 'transfer' kind is defined in the data module but never written here.
const LEDGER_ICON: Record<LedgerEntry['kind'], React.ReactNode> = {
  scrap: <Minus className="w-3.5 h-3.5" />,
  restock: <Plus className="w-3.5 h-3.5" />,
  alloc: <ClipboardCheck className="w-3.5 h-3.5" />,
  return: <History className="w-3.5 h-3.5" />,
  transfer: <ArrowLeftRight className="w-3.5 h-3.5" />,
  dispatch: <Truck className="w-3.5 h-3.5" />,
};

// Tile behind the icon, following the same event kind as the map above.
const LEDGER_ICON_TONE: Record<LedgerEntry['kind'], string> = {
  scrap: 'bg-rose-50 text-rose-600 border border-rose-100',
  restock: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
  alloc: 'bg-slate-100 text-slate-500 border border-slate-200',
  return: 'bg-orange-50 text-orange-600 border border-orange-100',
  transfer: 'bg-blue-50 text-blue-600 border border-blue-100',
  dispatch: 'bg-[#094777]/8 text-[#094777] border border-[#094777]/15',
};

const LEDGER_DELTA_TONE: Record<LedgerEntry['tone'], string> = {
  rose: 'bg-rose-100 text-rose-700',
  emerald: 'bg-emerald-100 text-emerald-700',
  slate: 'bg-slate-200 text-slate-600',
  amber: 'bg-amber-100 text-amber-700',
};

// ------------------------------------------------------------------ presentational subcomponents

// Static KPI tile: trend, status dot and both tone overrides are optional.
function Kpi({
  label,
  value,
  note,
  trend,
  labelTone = 'text-slate-400',
  valueTone = 'text-slate-900',
  dot,
}: {
  label: string;
  value: string;
  note: string;
  trend?: string;
  labelTone?: string;
  valueTone?: string;
  dot?: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
      <span className={`text-[11px] font-bold uppercase tracking-wider block ${labelTone}`}>{label}</span>
      <div className="my-2.5">
        <span className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${valueTone}`}>{value}</span>
      </div>
      <div className="flex items-center gap-1.5 text-xs font-medium">
        {trend && <span className="text-emerald-600">{trend}</span>}
        {dot && <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />}
        <span className="text-slate-500">{note}</span>
      </div>
    </div>
  );
}

// Label row, with the red asterisk when required, over any children.
function Field({
  label,
  required,
  className = '',
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <p className="text-[11px] font-bold text-slate-700 mb-1.5">
        {label}
        {required && <span className="text-rose-600"> *</span>}
      </p>
      {children}
    </div>
  );
}

// Screen-local checkbox for the two popovers; ui exports a Toggle of its own that this file does not import.
function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }) {
  return (
    <button onClick={onChange} className="w-full flex items-center gap-2 text-left cursor-pointer">
      <span
        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
          on ? 'bg-[#094777] border-[#094777]' : 'border-slate-300 bg-white'
        }`}
      >
        {on && <Check className="w-3 h-3 text-white" />}
      </span>
      <span className="text-[11px] font-semibold text-slate-600">{label}</span>
    </button>
  );
}

// Status filter chip: the tone prop picks the color the chip takes once it is the active filter.
function Pill({ label, on, onClick, tone }: { label: string; on: boolean; onClick: () => void; tone: 'slate' | 'amber' | 'rose' | 'orange' }) {
  const active =
    tone === 'slate'
      ? 'bg-slate-800 text-white border-slate-800'
      : tone === 'amber'
      ? 'bg-amber-500 text-white border-amber-500'
      : tone === 'rose'
      ? 'bg-rose-500 text-white border-rose-500'
      : 'bg-orange-500 text-white border-orange-500';
  return (
    <button
      onClick={onClick}
      className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
        on ? active : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
      }`}
    >
      {label}
    </button>
  );
}

// Dimmed backdrop closes the dialog; the panel stops the click so editing inside cannot dismiss it.
function Modal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="bg-white rounded-2xl w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden shadow-2xl border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 p-5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-[11px] text-slate-500 mt-1">{subtitle}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ inter-node transfer modal form

// Draft stays local: the screen resolves hub short names when the staged record is written.
function TransferForm({
  skus,
  nodes,
  onCancel,
  onSubmit,
}: {
  skus: Sku[];
  nodes: FulfillmentNode[];
  onCancel: () => void;
  onSubmit: (skuLabel: string, from: string, to: string, qty: number) => void;
}) {
  // Defaults to the first hub as source and the second as destination; nothing blocks choosing the same hub twice.
  const [skuId, setSkuId] = useState(skus[0].id);
  const [from, setFrom] = useState(nodes[0].id);
  const [to, setTo] = useState(nodes[1]?.id ?? nodes[0].id);
  const [qty, setQty] = useState(25);
  const picked = skus.find((s) => s.id === skuId);

  return (
    <div className="space-y-4">
      <Field label="SKU To Transfer">
        {/* Only the first 60 SKUs are listed; the rest of the seeded list stays out of this dropdown. */}
        <select
          value={skuId}
          onChange={(e) => setSkuId(e.target.value)}
          className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
        >
          {skus.slice(0, 60).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.sku})
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="From Node">
          <select
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.short}
              </option>
            ))}
          </select>
        </Field>
        <Field label="To Node">
          <select
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15 cursor-pointer"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.short}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Transfer Quantity">
        {/* Blank or zero reads as one unit here; the ceiling is the source hub's stock, checked on submit. */}
        <input
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
          className="w-full px-3 py-2.5 text-sm font-bold border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#094777]/15"
        />
      </Field>

      <p className="text-[11px] text-slate-500">
        {picked?.name} · {qty} units · staged as in-transit until a dispatch signature releases it.
      </p>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button onClick={onCancel} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer">
          Cancel
        </button>
        <button
          onClick={() => onSubmit(`${picked?.sku ?? ''}`, from, to, qty)}
          className="px-4 py-2 bg-[#094777] text-white rounded-xl text-xs font-semibold hover:bg-[#07385e] cursor-pointer flex items-center gap-2"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          Stage Transfer
        </button>
      </div>
    </div>
  );
}
