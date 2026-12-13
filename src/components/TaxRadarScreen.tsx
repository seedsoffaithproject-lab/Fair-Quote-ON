import React, { useMemo } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  LockOpen,
  ShieldAlert,
} from 'lucide-react';
import { ExpenseEntry, LoggedTrip, SavedQuoteInvoice, T2125Category } from '../types';
import {
  SMALL_SUPPLIER_THRESHOLD_CAD,
  THRESHOLD_AMBER_CAD,
  THRESHOLD_RED_CAD,
  buildT2125Csv,
  computeTaxRadar,
  formatCAD,
} from '../utils/calculations';

interface TaxRadarScreenProps {
  invoices: SavedQuoteInvoice[];
  expenses: ExpenseEntry[];
  trips: LoggedTrip[];
  taxSetAsidePct: number;
  onChangeTaxSetAsidePct: (val: number) => void;
  isHstRegistered: boolean;
  onToggleHstRegistered: (val: boolean) => void;
  prior4QuarterRevenueCAD: number;
  onChangePrior4QuarterRevenueCAD: (val: number) => void;
  isUnlocked: boolean;
  onToggleUnlocked: (val: boolean) => void;
  activeQuoteCount: number;
}

const CATEGORIES: T2125Category[] = [
  'Supplies',
  'Motor vehicle expenses',
  'Small tools & safety gear',
  'Advertising & admin',
];

export const TaxRadarScreen: React.FC<TaxRadarScreenProps> = ({
  invoices,
  expenses,
  trips,
  taxSetAsidePct,
  onChangeTaxSetAsidePct,
  isHstRegistered,
  onToggleHstRegistered,
  prior4QuarterRevenueCAD,
  onChangePrior4QuarterRevenueCAD,
  isUnlocked,
  onToggleUnlocked,
  activeQuoteCount,
}) => {
  const summary = useMemo(
    () =>
      computeTaxRadar(
        invoices,
        expenses,
        trips,
        taxSetAsidePct,
        isHstRegistered,
        prior4QuarterRevenueCAD
      ),
    [invoices, expenses, trips, taxSetAsidePct, isHstRegistered, prior4QuarterRevenueCAD]
  );

  const handleExportCsv = () => {
    const csv = buildT2125Csv(summary, expenses, trips, isHstRegistered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `fairquote-on-t2125-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const thresholdBarColor =
    summary.thresholdState === 'red'
      ? 'bg-red-600'
      : summary.thresholdState === 'amber'
      ? 'bg-amber-500'
      : 'bg-teal-600';

  const thresholdStatusText =
    summary.thresholdState === 'red'
      ? 'At or near $30,000 mandatory HST registration limit'
      : summary.thresholdState === 'amber'
      ? 'Approaching $30,000 Ontario small-supplier threshold'
      : 'Under $30,000 small-supplier threshold';

  const safeToSpendRatio =
    summary.netBusinessProfit > 0
      ? Math.round((summary.safeToSpend / summary.netBusinessProfit) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Editable Tax-Jar Meter + $30,000 Rolling Threshold + HST Toggle */}
        <div className="lg:col-span-7 space-y-6">
          {/* Editable Tax-Jar Meter */}
          <section className="rounded-2xl bg-slate-900 text-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-white">
                  Ontario Tax & CPP Set-Aside Jar
                </h1>
                <p className="text-xs text-slate-300 mt-0.5">
                  Calculated from paid invoices minus logged T2125 expenses.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="tr-tax-pct" className="text-xs text-slate-300">
                  Set-aside %
                </label>
                <input
                  id="tr-tax-pct"
                  type="number"
                  min={0}
                  max={60}
                  step={1}
                  value={taxSetAsidePct}
                  onChange={(e) =>
                    onChangeTaxSetAsidePct(
                      Math.min(60, Math.max(0, parseFloat(e.target.value) || 0))
                    )
                  }
                  className="w-16 min-h-[38px] rounded-lg border border-slate-700 bg-slate-800 px-2 text-center font-mono text-sm font-semibold tabular-nums text-white focus:border-teal-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="rounded-xl bg-slate-800/80 p-3.5">
                <div className="text-xs text-slate-300">Total Paid Revenue</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
                  {formatCAD(summary.paidRevenueExHst)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">Ex-HST settled jobs</div>
              </div>

              <div className="rounded-xl bg-slate-800/80 p-3.5">
                <div className="text-xs text-amber-300">Suggested Tax / CPP Jar</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-300">
                  {formatCAD(summary.suggestedTaxSetAside)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {taxSetAsidePct}% of {formatCAD(summary.netBusinessProfit)} net
                </div>
              </div>

              <div className="rounded-xl bg-teal-900/50 border border-teal-700/60 p-3.5">
                <div className="text-xs text-teal-200">Estimated Safe-to-Spend</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-teal-300">
                  {formatCAD(summary.safeToSpend)}
                </div>
                <div className="mt-0.5 text-[11px] text-teal-200/80">
                  {safeToSpendRatio}% of net profit kept
                </div>
              </div>
            </div>

            {/* Visual Meter Bar */}
            <div className="space-y-1.5">
              <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-teal-500 h-full transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, safeToSpendRatio))}%` }}
                  title="Estimated safe-to-spend"
                />
                <div
                  className="bg-amber-400 h-full transition-all duration-200"
                  style={{
                    width: `${
                      summary.netBusinessProfit > 0
                        ? Math.min(100, 100 - safeToSpendRatio)
                        : 0
                    }%`,
                  }}
                  title="Suggested tax/CPP set-aside"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Safe-to-spend ({safeToSpendRatio}%)</span>
                <span>Tax / CPP jar ({summary.netBusinessProfit > 0 ? 100 - safeToSpendRatio : 0}%)</span>
              </div>
            </div>
          </section>

          {/* Rolling 4-Quarter CAD $30,000 Small-Supplier HST Threshold Bar & Toggle */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Rolling 4-Quarter $30,000 HST Radar
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  CRA requires HST registration once taxable revenue exceeds CAD $30,000 over 4 consecutive quarters.
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-base font-bold text-slate-900">
                  {formatCAD(summary.rolling4QuarterRevenue, 0)}
                </div>
                <div className="text-[11px] text-slate-500">
                  of {formatCAD(SMALL_SUPPLIER_THRESHOLD_CAD, 0)}
                </div>
              </div>
            </div>

            {/* Progress Bar with explicit Amber ($22.5k) and Red ($27.5k) states */}
            <div className="space-y-2">
              <div className="relative h-4 w-full rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${thresholdBarColor}`}
                  style={{ width: `${summary.thresholdPct}%` }}
                />
                {/* Markers at $22.5k (75%) and $27.5k (91.7%) */}
                <div
                  className="absolute top-0 bottom-0 w-px bg-amber-700/60"
                  style={{ left: `${(THRESHOLD_AMBER_CAD / SMALL_SUPPLIER_THRESHOLD_CAD) * 100}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-px bg-red-700/70"
                  style={{ left: `${(THRESHOLD_RED_CAD / SMALL_SUPPLIER_THRESHOLD_CAD) * 100}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    summary.thresholdState === 'red'
                      ? 'text-red-700'
                      : summary.thresholdState === 'amber'
                      ? 'text-amber-800'
                      : 'text-teal-800'
                  }`}
                >
                  {summary.thresholdState === 'red' && (
                    <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  {summary.thresholdState === 'amber' && (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  {summary.thresholdState === 'normal' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{thresholdStatusText}</span>
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Amber $22,500 · Red $27,500
                </span>
              </div>
            </div>

            {/* Optional prior-quarter revenue offset */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label htmlFor="tr-prior-rev" className="text-xs font-medium text-slate-800">
                  Prior quarters revenue (before FairQuote ON)
                </label>
                <p className="text-[11px] text-slate-500">
                  Add year-to-date gross side-hustle revenue if starting mid-year.
                </p>
              </div>
              <div className="relative w-full sm:w-36 shrink-0">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                  $
                </span>
                <input
                  id="tr-prior-rev"
                  type="number"
                  min={0}
                  step={100}
                  value={prior4QuarterRevenueCAD}
                  onChange={(e) =>
                    onChangePrior4QuarterRevenueCAD(
                      Math.max(0, parseFloat(e.target.value) || 0)
                    )
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-6 pr-3 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            {/* HST Registered (13%) Toggle */}
            <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">HST Registered (13%)</div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Adds 13% Ontario HST to new quotes & invoices and tracks HST collected minus HST paid on receipts.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isHstRegistered}
                onClick={() => onToggleHstRegistered(!isHstRegistered)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                  isHstRegistered
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {isHstRegistered ? 'HST Registered: ON (13%)' : 'Small Supplier: OFF'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
              <div>
                <div className="text-[11px] text-slate-500">HST Collected</div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900 mt-0.5">
                  {formatCAD(summary.hstCollected)}
                </div>
              </div>
              <div className="border-x border-slate-200">
                <div className="text-[11px] text-slate-500">HST Paid (Receipts)</div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900 mt-0.5">
                  {formatCAD(summary.hstPaidOnReceipts)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Net HST Owing</div>
                <div className="font-mono text-sm font-bold tabular-nums text-teal-800 mt-0.5">
                  {formatCAD(summary.netHstOwing)}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: CRA Form T2125 Export + Calm Membership Card */}
        <div className="lg:col-span-5 space-y-6">
          {/* CRA T2125 Summary & One-Tap CSV Export */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  CRA Form T2125 Breakdown
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grouped by T2125 category plus total logged business km.
                </p>
              </div>
              <ShieldAlert className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
            </div>

            <div className="divide-y divide-slate-100">
              {CATEGORIES.map((cat) => {
                const row = summary.categoryTotals[cat];
                return (
                  <div key={cat} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{cat}</div>
                      <div className="text-slate-500">
                        {row.count} {row.count === 1 ? 'receipt' : 'receipts'} · HST{' '}
                        <span className="font-mono">{formatCAD(row.hstPaid)}</span>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {formatCAD(isHstRegistered ? row.preTax : row.totalOutOfPocket)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {isHstRegistered ? 'pre-tax' : 'incl. HST'}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">Total Business Kilometres</div>
                  <div className="text-slate-500">{trips.length} logged trips</div>
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-teal-800">
                  {summary.totalBusinessKm.toFixed(1)} km
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 active:scale-[0.99] transition"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export T2125 & Mileage CSV</span>
            </button>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Estimate only — confirm rules with a tax preparer or CRA guidance; keep itemized receipts.
            </p>
          </section>

          {/* Calm Membership Card */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">FairQuote ON Membership</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Free preview (up to 3 active quotes) — CAD $9.99/month after 14-day free trial, cancel anytime.
                </p>
              </div>
              {isUnlocked ? (
                <LockOpen className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-5 w-5 text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-semibold text-slate-900">
                  {isUnlocked ? 'Demo State: Unlocked (Unlimited Quotes)' : `Demo State: Free Preview (${activeQuoteCount}/3 active quotes)`}
                </div>
                <div className="text-slate-500 mt-0.5">
                  Local-only demo switch — no card or sign-in needed.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleUnlocked(!isUnlocked)}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors shrink-0 ${
                  isUnlocked
                    ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                {isUnlocked ? 'Switch to Preview' : 'Unlock Demo'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
