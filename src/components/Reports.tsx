// Reports & Analytics screen of the Aethos admin console, opened from the Dashboard shell's OVERVIEW nav
// (activeNav === 'Reports'). A report builder: pick a type, a date range and a format, then compile a CSV or a PDF.
// Both formats write real bytes through pdfKit.ts, and the money figures the screen quotes are summed out of the very
// rows those files carry, so a preview cannot describe a document the download button would not produce.
// Nothing is fetched: the catalog, the population counts and the archived records are mocked here, while any artifact
// marked Ready holds a Blob this session compiled.
import React, { useState } from 'react';
import {
  BarChart2,
  Archive,
  Truck,
  Users,
  Landmark,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  Calendar,
  Download,
  Eye,
  History,
  RefreshCw,
  Check,
  Search,
  Clock,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { Modal, T } from './ui';
import { OPERATOR } from './operator';
import { buildPdf, digestOf, download, sizeOf } from './pdfKit';

// ------------------------------------------------------------------ screen contract and mock shapes

interface ReportsProps {
  // Both callbacks come from the Dashboard shell. onBackToDashboard is part of the uniform screen
  // contract but this screen never renders a back link, so it stays unused here.
  onBackToDashboard: () => void;
  showToast: (msg: string) => void;
}

// Key of one catalog card; the six ids mirror the six tiles in section 1 of the mock.
type ReportTypeId =
  | 'sales'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'finance'
  | 'ledger';

// Id of a quick-filter chip; selecting one rewrites the two date inputs and the summary band together.
type DatePreset = 'today' | '7d' | '30d' | 'this_month' | 'last_quarter';

/**
 * One compiled artifact, shared by the Recent Downloads card, the View All modal and the Export History table so the
 * three surfaces cannot disagree about what has been compiled.
 *
 * `bytes` is the blob this session produced. Archive rows carried in from an earlier session keep their names and
 * dates but have no contents to serve, which is why their download control renders disabled rather than toasting.
 */
interface Artifact {
  id: string;
  name: string;
  kind: 'pdf' | 'csv';
  /** Date range the artifact was compiled for, shown verbatim in Export History. */
  range: string;
  /** Relative compile time for the lists; every entry this session writes is 'Just now'. */
  when: string;
  bytes: Blob | null;
}

/** Weight of an artifact for the lists: its real byte count, or an explicit marker when only the name survives. */
const artifactSize = (item: Artifact) => (item.bytes ? sizeOf(item.bytes.size) : 'Archived');

// ------------------------------------------------------------------ compiled export payload
//
// The entire export lives at module scope: one header set, five transaction rows, and the money figures summed out of
// those rows. CSV and PDF are two renderings of this same data and the preview tiles read the same totals, so no
// button can quote a figure its own file does not contain.

const EXPORT_HEADERS = [
  'Report',
  'Record ID',
  'Date',
  'Channel',
  'Category',
  'Gross Sales (LKR)',
  'Discounts (LKR)',
  'Tax & VAT (LKR)',
  'Net Revenue (LKR)',
  'Status',
];

/** One transaction line of the export. Amounts stay numbers so the totals can be summed instead of re-parsed. */
interface ExportRow {
  recordId: string;
  date: string;
  channel: string;
  category: string;
  gross: number;
  discounts: number;
  tax: number;
  status: string;
}

// A five-row sample extract: the console has no query layer, so every report type and range compiles these same rows.
const EXPORT_ROWS: ExportRow[] = [
  { recordId: 'ORD-98210', date: '2024-08-30', channel: 'Direct Storefront', category: 'Electronics & Wearables', gross: 14200, discounts: 500, tax: 1200, status: 'Completed' },
  { recordId: 'ORD-98211', date: '2024-08-29', channel: 'Mobile App', category: 'Beauty & Fragrance', gross: 8231, discounts: 200, tax: 658, status: 'Completed' },
  { recordId: 'ORD-98212', date: '2024-08-28', channel: 'Wholesale & B2B', category: 'Home & Living', gross: 18900, discounts: 1200, tax: 1512, status: 'Settled' },
  { recordId: 'ORD-98213', date: '2024-08-27', channel: 'Direct Storefront', category: 'Groceries & Pantry', gross: 4500, discounts: 0, tax: 360, status: 'Completed' },
  { recordId: 'ORD-98214', date: '2024-08-26', channel: 'Direct Storefront', category: 'Fashion & Apparel', gross: 11200, discounts: 800, tax: 896, status: 'Completed' },
];

/** Net follows the ledger rule the rest of the console applies: gross, less discounts, plus tax. */
const netOf = (row: ExportRow) => row.gross - row.discounts + row.tax;

const sumOf = (pick: (row: ExportRow) => number) => EXPORT_ROWS.reduce((acc, row) => acc + pick(row), 0);

const EXPORT_TOTALS = {
  gross: sumOf((row) => row.gross),
  discounts: sumOf((row) => row.discounts),
  tax: sumOf((row) => row.tax),
  net: sumOf(netOf),
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The window the compiled rows actually cover, read off their own dates. A picker can ask for a wider range than the
 * extract fills, so an artifact is filed under the days it contains rather than under whatever was selected.
 */
const DATA_RANGE = (() => {
  const days = EXPORT_ROWS.map((row) => row.date).sort();
  const label = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  const [first, last] = [days[0], days[days.length - 1]];
  return first.slice(0, 7) === last.slice(0, 7)
    ? `${Number(first.slice(8))} - ${label(last)}`
    : `${label(first)} - ${label(last)}`;
})();

/** Fixed-point amount for file payloads - locale separators must not leak into a CSV cell or a printed column. */
const amount = (value: number) => value.toFixed(2);

/** Reformat a date input's 'MM/DD/YYYY' as '01 Aug 2024' for the on-screen period rows. */
const prettyDate = (value: string) => {
  const [month, day, year] = value.split('/');
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
};

/** Thousands-separated amount for the screen, where the separators are what makes a five-figure total readable. */
const lkr = (value: number) =>
  `LKR ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** CSV text: header row plus one line per transaction. Only the Report column tracks the live selection. */
const buildCsv = (reportTitle: string) =>
  [
    EXPORT_HEADERS.join(','),
    ...EXPORT_ROWS.map((row) =>
      [
        reportTitle,
        row.recordId,
        row.date,
        row.channel,
        row.category,
        amount(row.gross),
        amount(row.discounts),
        amount(row.tax),
        amount(netOf(row)),
        row.status,
      ].join(','),
    ),
  ].join('\r\n');

/** Pad to a fixed column so the printed page lines up as a table in Helvetica's monospaced-ish widths. */
const pad = (text: string, width: number) => (text.length >= width ? text : text + ' '.repeat(width - text.length));

/**
 * PDF body lines, in the order the writer prints them. Written as ASCII on purpose: the PDF writer folds any other
 * glyph to a space, so the brand appears as 'Aethos' here while the screen keeps its accented mark.
 */
const buildPdfLines = (reportTitle: string, period: string, scope: string): string[] => [
  `Report: ${reportTitle}`,
  `Period requested: ${period}`,
  `Days the rows cover: ${DATA_RANGE}`,
  `Compiled by: ${OPERATOR.name} (${OPERATOR.clearance})`,
  `Account: ${OPERATOR.email}`,
  `Origin: ${OPERATOR.node} ${OPERATOR.nodeCode}, ${OPERATOR.origin}`,
  '',
  `Population in scope: ${scope}`,
  `Rows in this artifact: ${EXPORT_ROWS.length}`,
  '',
  `Gross sales   LKR ${amount(EXPORT_TOTALS.gross)}`,
  `Discounts     LKR ${amount(EXPORT_TOTALS.discounts)}`,
  `Tax and VAT   LKR ${amount(EXPORT_TOTALS.tax)}`,
  `Net revenue   LKR ${amount(EXPORT_TOTALS.net)}`,
  '',
  pad('RECORD', 12) + pad('DATE', 12) + pad('CHANNEL', 20) + pad('GROSS', 11) + pad('DISC', 9) + pad('TAX', 9) + pad('NET', 11) + 'STATUS',
  ...EXPORT_ROWS.map((row) =>
    pad(row.recordId, 12) +
    pad(row.date, 12) +
    pad(row.channel, 20) +
    pad(amount(row.gross), 11) +
    pad(amount(row.discounts), 9) +
    pad(amount(row.tax), 9) +
    pad(amount(netOf(row)), 11) +
    row.status,
  ),
];

// ------------------------------------------------------------------ screen body

/** Report builder: left configuration card (type, date range, format), right preview column, four overlays. */
export default function Reports({
  onBackToDashboard,
  showToast,
}: ReportsProps) {
  // ------------------------------------------------------------------ local state: selection, dates, overlays, automation

  // Active report selection (default Sales Report matching Reports_ed5992af.png)
  const [selectedReport, setSelectedReport] = useState<ReportTypeId>('sales');

  // Date range state
  const [datePreset, setDatePreset] = useState<DatePreset>('30d');
  const [startDate, setStartDate] = useState('08/01/2024');
  const [endDate, setEndDate] = useState('08/31/2024');
  // Human-readable band shown next to '2. Select Date Range'. Presets write the full phrasing with a day
  // count; typing in either input overwrites it with the raw MM/DD/YYYY pair.
  const [dateRangeSummary, setDateRangeSummary] = useState(
    '01 Aug 2024 - 31 Aug 2024 (31 Days)'
  );

  // Modals
  // Four independent booleans, so two overlays could technically be open at once.
  const [exportHistoryModalOpen, setExportHistoryModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [viewAllDownloadsOpen, setViewAllDownloadsOpen] = useState(false);
  const [pdfPreviewModalOpen, setPdfPreviewModalOpen] = useState(false);
  // One flag drives both export buttons: they disable and read 'Compiling...' for the mock delay.
  const [isCompiling, setIsCompiling] = useState(false);

  // Automation form state
  // Defaults match the pre-filled schedule modal; saving only raises a toast, nothing is persisted.
  const [scheduleFrequency, setScheduleFrequency] = useState('Weekly');
  const [scheduleEmail, setScheduleEmail] = useState<string>(
    OPERATOR.email
  );
  const [scheduleFormat, setScheduleFormat] = useState<'CSV' | 'PDF'>('CSV');

  // Everything the console knows has been compiled. The Recent Downloads card shows the five newest, while Export
  // History and View All read the whole list, so all three surfaces describe the same set of files.
  // The seeds are archive references: names and dates carried over from earlier sessions, with no bytes left to serve.
  const [artifacts, setArtifacts] = useState<Artifact[]>([
    {
      id: '1',
      name: 'Sales_Aug2024.pdf',
      kind: 'pdf',
      range: '01 - 31 Aug 2024',
      when: '2h ago',
      bytes: null,
    },
    {
      id: '2',
      name: 'Inventory_Valuation.csv',
      kind: 'csv',
      range: '01 - 30 Aug 2024',
      when: 'Yesterday',
      bytes: null,
    },
    {
      id: '3',
      name: 'Tax_Reconciliation.csv',
      kind: 'csv',
      range: '01 - 28 Aug 2024',
      when: '28 Aug',
      bytes: null,
    },
    {
      id: '4',
      name: 'Fulfillment_SLA_July.pdf',
      kind: 'pdf',
      range: '01 - 31 Jul 2024',
      when: '01 Aug',
      bytes: null,
    },
    {
      id: '5',
      name: 'Fulfillment_Q2_Summary.pdf',
      kind: 'pdf',
      range: '01 Apr - 30 Jun 2024',
      when: '12 Aug',
      bytes: null,
    },
    {
      id: '6',
      name: 'Customer_Cohorts_2024.csv',
      kind: 'csv',
      range: '01 Jan - 31 Jul 2024',
      when: '02 Aug',
      bytes: null,
    },
    {
      id: '7',
      name: 'General_Ledger_Annual.csv',
      kind: 'csv',
      range: '01 Jan - 31 Dec 2023',
      when: '24 Jul',
      bytes: null,
    },
  ]);
  // The PDF this session compiled but has not necessarily saved yet: its bytes, filename and digest, read by the
  // preview modal. Compiling never touches the artifact list - only writing it to disk does.
  const [compiledPdf, setCompiledPdf] = useState<
    null | { name: string; blob: Blob; digest: string | null }
  >(null);

  // Report type definitions matching the 6 cards in Reports_ed5992af.png
  // Static descriptor per card: id keys the selection, icon is the lucide component rendered by the tile, and
  // recordsCount / includes are surfaced verbatim in the Scope Preview tiles.
  const reportTypes = [
    {
      id: 'sales' as ReportTypeId,
      title: 'Sales Report',
      description: 'Gross sales, discounts, net revenue & payment breakdown.',
      icon: BarChart2,
      recordsCount: '1,842 Transactions',
      includes: 'Tax, VAT, SKU Margins',
    },
    {
      id: 'inventory' as ReportTypeId,
      title: 'Inventory Summary',
      description: 'Stock levels, valuation, reorder alerts & category distribution.',
      icon: Archive,
      recordsCount: '482 Active SKUs',
      includes: 'COGS, Stockout Risk, Batches',
    },
    {
      id: 'orders' as ReportTypeId,
      title: 'Orders & Fulfillment',
      description: 'Status tracking, carrier dispatch & fulfillment SLAs.',
      icon: Truck,
      recordsCount: '2,190 Dispatch Events',
      includes: 'Tracking IDs, Courier SLAs, Returns',
    },
    {
      id: 'customers' as ReportTypeId,
      title: 'Customer Activity',
      description: 'Retention rates, user cohorts & average purchase frequency.',
      icon: Users,
      recordsCount: '3,840 Customer Profiles',
      includes: 'LTV, Cohort Retention, Churn Index',
    },
    {
      id: 'finance' as ReportTypeId,
      title: 'Financial Statement',
      description: 'Tax reconciliation, refunds, deductions & margins.',
      icon: Landmark,
      recordsCount: '942 Journal Vouchers',
      includes: 'EBITDA, Net Margin, Gate Fees',
    },
    {
      id: 'ledger' as ReportTypeId,
      title: 'Custom Ledger',
      description: 'Granular line items with SKUs, fees & gate receipts.',
      icon: FileSpreadsheet,
      recordsCount: '5,120 Ledger Entries',
      includes: 'Raw Audit Logs, Ledger Sync Hash',
    },
  ];

  // Catalog entry for the active card, reused by the preview column, the export filenames and the CSV rows.
  // The fallback to the first entry only matters if an id ever leaves the catalog, so the meta is never undefined.
  const currentReportMeta =
    reportTypes.find((r) => r.id === selectedReport) || reportTypes[0];

  // ------------------------------------------------------------------ date presets and export handlers

  // Quick date preset handlers
  // Each preset rewrites all four date pieces (chip, start, end, summary); bounds are pinned to the mock's
  // Aug 2024 snapshot, so 'this_month' shares the '30d' dates and only differs in the wording.
  const handlePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'today') {
      setStartDate('08/31/2024');
      setEndDate('08/31/2024');
      setDateRangeSummary('31 Aug 2024 (Today)');
    } else if (preset === '7d') {
      setStartDate('08/25/2024');
      setEndDate('08/31/2024');
      setDateRangeSummary('25 Aug 2024 - 31 Aug 2024 (7 Days)');
    } else if (preset === '30d') {
      setStartDate('08/01/2024');
      setEndDate('08/31/2024');
      setDateRangeSummary('01 Aug 2024 - 31 Aug 2024 (31 Days)');
    } else if (preset === 'this_month') {
      setStartDate('08/01/2024');
      setEndDate('08/31/2024');
      setDateRangeSummary('01 Aug 2024 - 31 Aug 2024 (This Month)');
    } else if (preset === 'last_quarter') {
      setStartDate('05/01/2024');
      setEndDate('07/31/2024');
      setDateRangeSummary('01 May 2024 - 31 Jul 2024 (92 Days)');
    }
  };

  // ------------------------------------------------------------------ export handlers

  /** Both formats share one filename rule: the report title with underscores, then the mock's Aug 2024 snapshot. */
  const exportName = (ext: 'csv' | 'pdf') =>
    `${currentReportMeta.title.replace(/\s+/g, '_')}_Aug2024.${ext}`;

  /**
   * File a compiled artifact under the window its rows actually cover. Recent Downloads, View All and Export History
   * all read this one list, so a saved file shows up on every surface at once.
   */
  const recordArtifact = (item: { name: string; kind: 'pdf' | 'csv'; blob: Blob }) =>
    setArtifacts((prev) => [
      {
        id: `${Date.now()}-${prev.length}`,
        name: item.name,
        kind: item.kind,
        range: DATA_RANGE,
        when: 'Just now',
        bytes: item.blob,
      },
      ...prev,
    ]);

  // Compile the CSV into a real Blob and hand it to the browser through the console's shared anchor saver.
  const handleDownloadCSV = () => {
    setIsCompiling(true);
    // The delay only stands in for a compile pass; the payload below is assembled synchronously afterwards.
    setTimeout(() => {
      setIsCompiling(false);

      const blob = new Blob([buildCsv(currentReportMeta.title)], {
        type: 'text/csv;charset=utf-8',
      });
      const name = exportName('csv');
      download(name, blob);
      recordArtifact({ name, kind: 'csv', blob });

      showToast(
        `${currentReportMeta.title} CSV compiled and downloaded (${sizeOf(blob.size)}).`
      );
    }, 700);
  };

  // Compile a genuine PDF
  // The writer produces the bytes and SubtleCrypto hashes exactly those bytes, so the branded preview can quote the
  // totals, weight and digest of the artifact it is holding. Nothing is listed as downloaded until the file is saved.
  const handleDownloadPDF = () => {
    setIsCompiling(true);
    setTimeout(() => {
      const blob = buildPdf(
        `Aethos - ${currentReportMeta.title}`,
        buildPdfLines(
          currentReportMeta.title,
          dateRangeSummary,
          currentReportMeta.recordsCount
        )
      );
      void digestOf(blob).then((digest) => {
        setCompiledPdf({ name: exportName('pdf'), blob, digest });
        setIsCompiling(false);
        setPdfPreviewModalOpen(true);
        showToast(
          `${currentReportMeta.title} PDF compiled (${sizeOf(blob.size)}). Review it, then save.`
        );
      });
    }, 700);
  };

  /** The preview's commit button: writes the compiled bytes, and only then files the artifact as downloaded. */
  const handleSavePdf = () => {
    if (!compiledPdf) return;
    download(compiledPdf.name, compiledPdf.blob);
    recordArtifact({ name: compiledPdf.name, kind: 'pdf', blob: compiledPdf.blob });
    setPdfPreviewModalOpen(false);
    showToast(`${compiledPdf.name} saved (${sizeOf(compiledPdf.blob.size)}).`);
  };

  /**
   * Print action: opens the compiled artifact in its own tab, where the browser's print command acts on the real file.
   * Printing the app markup instead would put a restyled screenshot on paper and still call it the report.
   */
  const handlePrintPdf = () => {
    if (!compiledPdf) return;
    const url = URL.createObjectURL(compiledPdf.blob);
    window.open(url, '_blank', 'noopener');
    // The new tab claims the URL on open; the revoke waits long enough that a slow renderer cannot miss it.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  /**
   * Re-save an artifact from the download lists. Only files this session compiled have contents in memory; archived
   * references are rendered disabled, so this never runs without bytes to write.
   */
  const handleDownloadFile = (item: Artifact) => {
    if (!item.bytes) return;
    download(item.name, item.bytes);
    showToast(`${item.name} re-saved from this session's compiled copy.`);
  };

  // Submit handler for the automation form; preventDefault stops the mock page from reloading.
  const handleSaveAutomation = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleModalOpen(false);
    // The chosen frequency, email and format are echoed once and then dropped - no schedule state is stored.
    showToast(
      `Automation active: ${currentReportMeta.title} will send ${scheduleFrequency.toLowerCase()} to ${scheduleEmail} (${scheduleFormat}).`
    );
  };

  // ------------------------------------------------------------------ render: configuration card, preview column, then overlays

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Page Header matching Reports_ed5992af.png */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Reports & Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Generate and download custom reports for sales, inventory, and finances.
          </p>
        </div>

        {/* Top Right Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExportHistoryModalOpen(true)}
            className="bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-semibold px-3.5 py-2 rounded-xl border border-slate-200/90 flex items-center gap-2 cursor-pointer shadow-2xs transition-colors"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span>Export History</span>
          </button>

          <button
            type="button"
            onClick={() => setScheduleModalOpen(true)}
            className="bg-[#094777] hover:bg-[#07385e] text-white text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer shadow-xs transition-colors active:scale-98"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Schedule Automation</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Left Configuration (8 cols) + Right Preview & Downloads (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT CONFIGURATION CARD ================= */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-7">
          {/* Section 1: Select Report Type */}
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-bold text-slate-900">
                1. Select Report Type
              </h3>
              <span className="text-xs text-slate-400 font-medium">Required</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {reportTypes.map((report) => {
                // Aliased to a capital name so the stored lucide component can be rendered as a JSX element.
                const Icon = report.icon;
                const isSelected = selectedReport === report.id;
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => {
                      setSelectedReport(report.id);
                      showToast(`Selected ${report.title}.`);
                    }}
                    className={`text-left rounded-xl p-4 transition-all cursor-pointer relative group flex flex-col justify-between ${
                      isSelected
                        ? 'border-2 border-[#094777] bg-white shadow-xs'
                        : 'border border-slate-200/80 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                            isSelected
                              ? 'bg-[#094777] text-white'
                              : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/80'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>

                        {isSelected && (
                          <div className="w-4 h-4 rounded-full flex items-center justify-center text-[#094777]">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                        )}
                      </div>

                      <div className="text-xs font-bold text-slate-900 tracking-tight">
                        {report.title}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {report.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Select Date Range */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
              <h3 className="text-sm font-bold text-slate-900">
                2. Select Date Range
              </h3>
              <span className="text-xs text-[#094777] font-semibold">
                {dateRangeSummary}
              </span>
            </div>

            {/* Quick Filter buttons */}
            <div className="flex flex-wrap items-center gap-1.5 mb-4">
              {/* The five chips are inlined here; as const keeps each id narrow enough for handlePresetChange. */}
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'this_month', label: 'This Month' },
                  { id: 'last_quarter', label: 'Last Quarter' },
                ] as const
              ).map((preset) => {
                const isActive = datePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetChange(preset.id)}
                    className={`text-xs px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer font-medium ${
                      isActive
                        ? 'bg-[#094777] text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Start Date & End Date Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1.5">
                  START DATE
                </label>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2 text-xs flex items-center gap-2.5 text-slate-800">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={startDate}
                    onChange={(e) => {
                      // Typing overwrites the summary band with the raw pair and leaves datePreset (and its chip
                      // highlight) pointing at the preset the dates no longer match.
                      setStartDate(e.target.value);
                      setDateRangeSummary(`${e.target.value} - ${endDate}`);
                    }}
                    placeholder="MM/DD/YYYY"
                    className="bg-transparent border-none outline-none text-xs font-medium text-slate-800 w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1.5">
                  END DATE
                </label>
                <div className="bg-[#f5f5f4] border border-slate-200/80 rounded-lg px-3.5 py-2 text-xs flex items-center gap-2.5 text-slate-800">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setDateRangeSummary(`${startDate} - ${e.target.value}`);
                    }}
                    placeholder="MM/DD/YYYY"
                    className="bg-transparent border-none outline-none text-xs font-medium text-slate-800 w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Export Format */}
          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                3. Export Format
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Select destination file format for generation.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isCompiling}
                onClick={handleDownloadCSV}
                className="border-2 border-[#094777] text-[#094777] bg-white hover:bg-[#094777]/5 px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-all active:scale-98 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#094777]" />
                <span>{isCompiling ? 'Compiling...' : 'Download CSV'}</span>
              </button>

              <button
                type="button"
                disabled={isCompiling}
                onClick={handleDownloadPDF}
                className="bg-[#094777] hover:bg-[#07385e] text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-all active:scale-98 disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>{isCompiling ? 'Compiling...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: PREVIEW & RECENT ================= */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 1: Scope Preview matching Reports_ed5992af.png */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Eye className="w-4 h-4 text-[#094777]" />
              <h3 className="text-sm font-bold text-slate-900">Scope Preview</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Selected Type</span>
                <span className="font-semibold text-slate-900">
                  {currentReportMeta.title}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Period</span>
                {/* Reads the two date inputs, so a preset or a typed range moves this row with them. */}
                <span className="font-semibold text-slate-900">
                  {prettyDate(startDate)} - {prettyDate(endDate)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Estimated Records</span>
                <span className="font-semibold text-[#094777]">
                  {currentReportMeta.recordsCount}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Includes</span>
                <span className="font-semibold text-slate-900 text-right">
                  {currentReportMeta.includes}
                </span>
              </div>
            </div>

            {/* Ready Status Callout */}
            <div className="mt-5 p-3 bg-emerald-50/70 border border-emerald-100 rounded-xl flex items-start gap-2.5 text-xs text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Ready to compile. Reports are generated in under 3 seconds.
              </span>
            </div>
          </div>

          {/* Card 2: Recent Downloads matching Reports_ed5992af.png */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[#094777]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Downloads
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewAllDownloadsOpen(true)}
                className="text-xs text-[#094777] font-semibold hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {/* The five newest entries of the one artifact list every surface shares. */}
              {artifacts.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between group"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#094777] transition-colors">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {artifactSize(item)} · {item.when}
                    </div>
                  </div>

                  {/* Archive references carried in from earlier sessions have no bytes in this console, so the
                      control that cannot write a file is rendered disabled rather than faking a download. */}
                  <button
                    type="button"
                    disabled={!item.bytes}
                    onClick={() => handleDownloadFile(item)}
                    title={
                      item.bytes
                        ? `Re-save ${item.name}`
                        : `${item.name} was compiled before this session - no bytes on hand. Recompile it from the builder.`
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#094777] hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ overlays: export history, automation, all downloads, pdf preview */}
      {/* ================= MODAL: EXPORT HISTORY ================= */}
      {exportHistoryModalOpen && (
        <Modal
          title="Export History"
          sub="Review and re-download completed compilation artifacts and reports."
          onClose={() => setExportHistoryModalOpen(false)}
          width="max-w-2xl"
        >
            <div className="overflow-auto max-h-96 border border-slate-100 rounded-xl">
              {/* Every row is a real entry of the shared artifact list, so files compiled in this session appear
                  here as soon as they are saved. */}
              <table className={T.table}>
                <thead className={T.thead}>
                  <tr className={T.headRow}>
                    <th className={T.th}>Report Name</th>
                    <th className={T.th}>Date Range</th>
                    <th className={T.th}>Format</th>
                    <th className={T.th}>Status</th>
                    <th className={T.thTrail}>Action</th>
                  </tr>
                </thead>
                <tbody className={T.tbody}>
                  {artifacts.map((item) => (
                    <tr key={item.id} className={T.row}>
                      <td className={`${T.td} font-semibold text-slate-900`}>
                        <div>{item.name}</div>
                        <div className="text-[11px] font-normal text-slate-400 mt-0.5">
                          {artifactSize(item)} · {item.when}
                        </div>
                      </td>
                      <td className={T.td}>{item.range}</td>
                      <td className={T.td}>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.kind === 'pdf'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {item.kind.toUpperCase()}
                        </span>
                      </td>
                      <td className={T.td}>
                        {/* Style follows the real state: bytes on hand read as ready, name-only records as archived. */}
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            item.bytes ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        >
                          {item.bytes ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Archive className="w-3 h-3" />
                          )}
                          <span>{item.bytes ? 'Ready' : 'Archived'}</span>
                        </span>
                      </td>
                      <td className={T.tdTrail}>
                        <button
                          type="button"
                          disabled={!item.bytes}
                          onClick={() => handleDownloadFile(item)}
                          title={
                            item.bytes
                              ? `Re-save ${item.name}`
                              : 'Compiled in an earlier session - this console kept the record, not the file'
                          }
                          className="text-[#094777] hover:underline font-semibold text-xs cursor-pointer disabled:text-slate-300 disabled:no-underline disabled:cursor-not-allowed"
                        >
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setExportHistoryModalOpen(false)}
                className="px-5 py-2 bg-[#094777] text-white text-xs font-semibold rounded-xl hover:bg-[#07385e] cursor-pointer"
              >
                Close
              </button>
            </div>
        </Modal>
      )}

      {/* ================= MODAL: SCHEDULE AUTOMATION ================= */}
      {scheduleModalOpen && (
        <Modal
          title="Schedule Report Automation"
          sub={`Automatically compile and deliver ${currentReportMeta.title} directly to email or webhook.`}
          onClose={() => setScheduleModalOpen(false)}
          width="max-w-md"
        >
            <form onSubmit={handleSaveAutomation} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Delivery Frequency
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {['Daily', 'Weekly', 'Monthly'].map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setScheduleFrequency(freq)}
                      className={`py-2 rounded-lg font-semibold text-center transition-colors cursor-pointer ${
                        scheduleFrequency === freq
                          ? 'bg-[#094777] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Destination Enterprise Email
                </label>
                <input
                  type="email"
                  value={scheduleEmail}
                  onChange={(e) => setScheduleEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094777]/20 focus:border-[#094777]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Compiled File Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['CSV', 'PDF'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setScheduleFormat(fmt)}
                      className={`py-2 rounded-lg font-semibold text-center transition-colors cursor-pointer ${
                        scheduleFormat === fmt
                          ? 'bg-[#094777] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-slate-600 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#094777] shrink-0" />
                <span>Next scheduled run: Monday at 08:00 AM UTC (Colombo HQ)</span>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#094777] text-white rounded-xl font-semibold hover:bg-[#07385e] shadow-xs cursor-pointer"
                >
                  Save Schedule
                </button>
              </div>
            </form>
        </Modal>
      )}

      {/* ================= MODAL: VIEW ALL DOWNLOADS ================= */}
      {viewAllDownloadsOpen && (
        <Modal
          title="All Compiled Downloads"
          sub="Access the complete repository of recent report artifacts."
          onClose={() => setViewAllDownloadsOpen(false)}
          width="max-w-lg"
        >
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
              {/* The whole artifact list; the card beside it shows only the five newest of these. */}
              {artifacts.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex items-center justify-between group"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 group-hover:text-[#094777]">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {artifactSize(item)} · Generated {item.when}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!item.bytes}
                    onClick={() => handleDownloadFile(item)}
                    title={
                      item.bytes
                        ? `Re-save ${item.name}`
                        : `${item.name} belongs to an earlier session - recompile it to get the file`
                    }
                    className="px-3 py-1 bg-slate-100 hover:bg-[#094777] hover:text-white rounded-lg text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-slate-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{item.bytes ? 'Download' : 'Archived'}</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setViewAllDownloadsOpen(false)}
                className="px-4 py-2 bg-[#094777] text-white text-xs font-semibold rounded-xl hover:bg-[#07385e] cursor-pointer"
              >
                Close
              </button>
            </div>
        </Modal>
      )}

      {/* ================= MODAL: PDF COMPILED PREVIEW ================= */}
      {/* Opens only once real bytes exist: compile produces the blob, and these tiles report what is in it. */}
      {pdfPreviewModalOpen && compiledPdf && (
        <Modal
          title="PDF Compilation Complete"
          sub={`${compiledPdf.name} · ${sizeOf(compiledPdf.blob.size)} — compiled and ready for print or archive.`}
          onClose={() => setPdfPreviewModalOpen(false)}
          width="max-w-2xl"
        >
            {/* Document card: every figure below is summed from the compiled rows or hashed from the compiled bytes,
                so the preview describes the file "Save PDF to Disk" is about to write. */}
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    AÉTHOS ENTERPRISE
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {currentReportMeta.title} • {dateRangeSummary}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Rows inside cover {DATA_RANGE}
                  </div>
                </div>
                <span className="text-[10px] font-mono bg-white px-2 py-1 rounded border border-slate-200 text-slate-600">
                  REF: RPT-202408-AET
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="bg-white p-3 rounded-lg border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    Gross Volume
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {lkr(EXPORT_TOTALS.gross)}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    Net Revenue
                  </div>
                  <div className="text-sm font-bold text-[#094777] mt-0.5">
                    {lkr(EXPORT_TOTALS.net)}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    Tax / VAT
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {lkr(EXPORT_TOTALS.tax)}
                  </div>
                </div>
              </div>

              {/* The extract this artifact really holds, stated against the population the catalog card claims. */}
              <div className="text-[11px] text-slate-500">
                {EXPORT_ROWS.length} rows compiled from a {currentReportMeta.recordsCount}{' '}
                population, after {lkr(EXPORT_TOTALS.discounts)} of discounts.
              </div>

              <div className="text-[11px] text-slate-500 italic">
                {compiledPdf.digest
                  ? `Compiled with cryptographic verification stamp: SHA256: ${compiledPdf.digest.slice(0, 8)}...${compiledPdf.digest.slice(-8)}`
                  : 'No verification stamp - this browser context exposes no SubtleCrypto, so nothing was hashed.'}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="text-xs text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Print Document
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPdfPreviewModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleSavePdf}
                  className="px-5 py-2 bg-[#094777] text-white text-xs font-semibold rounded-xl hover:bg-[#07385e] shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save PDF to Disk</span>
                </button>
              </div>
            </div>
        </Modal>
      )}
    </div>
  );
}
