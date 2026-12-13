import React, { useMemo, useState } from 'react';
import { Car, Plus, Receipt, Trash2 } from 'lucide-react';
import {
  ExpenseEntry,
  LoggedTrip,
  RegionConfig,
  SavedQuoteInvoice,
  StarterRoute,
  T2125Category,
} from '../types';
import { ONTARIO_HST_RATE, formatCAD, round2 } from '../utils/calculations';

interface ExpensesScreenProps {
  region: RegionConfig;
  routesForRegion: StarterRoute[];
  customRoutes: StarterRoute[];
  onAddCustomRoute: (label: string, roundTripKm: number) => void;
  onRemoveCustomRoute: (id: string) => void;
  expenses: ExpenseEntry[];
  onAddExpense: (entry: Omit<ExpenseEntry, 'id'>) => void;
  onDeleteExpense: (id: string) => void;
  trips: LoggedTrip[];
  onLogTrip: (trip: Omit<LoggedTrip, 'id'>) => void;
  onDeleteTrip: (id: string) => void;
  onUseRouteInQuote: (roundTripKm: number) => void;
  invoices: SavedQuoteInvoice[];
}

const T2125_CATEGORIES: T2125Category[] = [
  'Supplies',
  'Motor vehicle expenses',
  'Small tools & safety gear',
  'Advertising & admin',
];

export const ExpensesScreen: React.FC<ExpensesScreenProps> = ({
  region,
  routesForRegion,
  onAddCustomRoute,
  onRemoveCustomRoute,
  expenses,
  onAddExpense,
  onDeleteExpense,
  trips,
  onLogTrip,
  onDeleteTrip,
  onUseRouteInQuote,
  invoices,
}) => {
  const [dateISO, setDateISO] = useState(new Date().toISOString().slice(0, 10));
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [preTaxStr, setPreTaxStr] = useState('');
  const [hstStr, setHstStr] = useState('');
  const [category, setCategory] = useState<T2125Category>('Supplies');
  const [linkedJobRef, setLinkedJobRef] = useState('');

  // Custom route state
  const [showAddRoute, setShowAddRoute] = useState(false);
  const [newRouteLabel, setNewRouteLabel] = useState('');
  const [newRouteKm, setNewRouteKm] = useState('');
  const [tripLinkedJob, setTripLinkedJob] = useState('');
  const [routeFeedback, setRouteFeedback] = useState<string | null>(null);

  const handleAutoHst = () => {
    const pre = parseFloat(preTaxStr);
    if (!Number.isNaN(pre) && pre >= 0) {
      setHstStr(round2(pre * ONTARIO_HST_RATE).toFixed(2));
    }
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const pre = parseFloat(preTaxStr);
    const hst = hstStr.trim() === '' ? 0 : parseFloat(hstStr);
    if (!vendor.trim() || Number.isNaN(pre) || pre < 0) return;

    onAddExpense({
      dateISO,
      vendor: vendor.trim(),
      description: description.trim() || vendor.trim(),
      preTaxAmount: round2(pre),
      hstPaid: Number.isNaN(hst) || hst < 0 ? 0 : round2(hst),
      category,
      linkedJobRef: linkedJobRef || undefined,
    });

    setVendor('');
    setDescription('');
    setPreTaxStr('');
    setHstStr('');
  };

  const handleQuickLogRoute = (rt: StarterRoute) => {
    onLogTrip({
      dateISO: new Date().toISOString().slice(0, 10),
      routeLabel: rt.label,
      roundTripKm: rt.roundTripKm,
      regionId: region.id,
      linkedJobRef: tripLinkedJob || undefined,
    });
    setRouteFeedback(`Logged ${rt.roundTripKm} km (${rt.label})`);
    setTimeout(() => setRouteFeedback(null), 2400);
  };

  const handleCreateCustomRoute = (e: React.FormEvent) => {
    e.preventDefault();
    const km = parseFloat(newRouteKm);
    if (!newRouteLabel.trim() || Number.isNaN(km) || km <= 0) return;
    onAddCustomRoute(`${newRouteLabel.trim()} (${km} km)`, round2(km));
    setNewRouteLabel('');
    setNewRouteKm('');
    setShowAddRoute(false);
  };

  const totalReceiptsOut = useMemo(
    () => expenses.reduce((s, e) => s + e.preTaxAmount + e.hstPaid, 0),
    [expenses]
  );

  const totalKmLogged = useMemo(
    () => trips.reduce((s, t) => s + t.roundTripKm, 0),
    [trips]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: 5-Second Receipt Logger + Saved Receipt List */}
      <div className="lg:col-span-7 space-y-6">
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                5-Second Receipt Logger
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Snap-simple entry mapped to CRA Form T2125 categories. Supplies marked bought in Quote appear here automatically.
              </p>
            </div>
            <Receipt className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
          </div>

          <form onSubmit={handleSubmitExpense} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="exp-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Date
                </label>
                <input
                  id="exp-date"
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="exp-vendor" className="block text-xs font-medium text-slate-700 mb-1">
                  Vendor
                </label>
                <input
                  id="exp-vendor"
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="e.g. Home Hardware Paris, Canadian Tire, Petro-Canada"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <input
                  id="exp-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. 2 bags ice melt salt & gloves"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="exp-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  CRA Form T2125 Category
                </label>
                <select
                  id="exp-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as T2125Category)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                >
                  {T2125_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor="exp-pretax" className="block text-xs font-medium text-slate-700 mb-1">
                  Pre-Tax Amount (CAD)
                </label>
                <input
                  id="exp-pretax"
                  type="number"
                  min={0}
                  step={0.01}
                  value={preTaxStr}
                  onChange={(e) => setPreTaxStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="exp-hst" className="text-xs font-medium text-slate-700">
                    HST Paid (CAD)
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoHst}
                    className="text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    Calc 13%
                  </button>
                </div>
                <input
                  id="exp-hst"
                  type="number"
                  min={0}
                  step={0.01}
                  value={hstStr}
                  onChange={(e) => setHstStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exp-job" className="block text-xs font-medium text-slate-700 mb-1">
                  Linked Job (optional)
                </label>
                <select
                  id="exp-job"
                  value={linkedJobRef}
                  onChange={(e) => setLinkedJobRef(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                >
                  <option value="">General business</option>
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.refCode}>
                      {inv.refCode} · {inv.jobTitle}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Log Receipt</span>
            </button>
          </form>
        </section>

        {/* Receipts History */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Logged Receipts ({expenses.length})
            </h2>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
              {formatCAD(totalReceiptsOut)}
            </span>
          </div>

          {expenses.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              No receipts logged yet. Add one above or tap Mark bought on a supply in the Quote tab.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {exp.vendor} · {exp.description}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span>{exp.dateISO}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{exp.category}</span>
                      {exp.linkedJobRef && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono text-slate-700">{exp.linkedJobRef}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {formatCAD(exp.preTaxAmount + exp.hstPaid)}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                        HST {formatCAD(exp.hstPaid)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50"
                      aria-label={`Delete receipt ${exp.vendor}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* RIGHT: Quick-Tap Saved Round-Trip Routes & Km Log */}
      <div className="lg:col-span-5 space-y-6">
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Quick-Tap Round-Trip Routes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Starter routes for {region.shortLabel} plus your saved custom routes.
              </p>
            </div>
            <Car className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
          </div>

          <div className="flex items-center justify-between gap-2">
            <select
              value={tripLinkedJob}
              onChange={(e) => setTripLinkedJob(e.target.value)}
              aria-label="Link logged trip to job"
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
            >
              <option value="">Link trip to: General business</option>
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.refCode}>
                  {inv.refCode} · {inv.jobTitle}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowAddRoute((v) => !v)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {showAddRoute ? 'Close' : '+ Custom route'}
            </button>
          </div>

          {showAddRoute && (
            <form
              onSubmit={handleCreateCustomRoute}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5"
            >
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newRouteLabel}
                  onChange={(e) => setNewRouteLabel(e.target.value)}
                  placeholder="Route e.g. Drumbo to Ayr"
                  className="col-span-2 min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  required
                />
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={newRouteKm}
                  onChange={(e) => setNewRouteKm(e.target.value)}
                  placeholder="KM"
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[38px] rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Custom Route
              </button>
            </form>
          )}

          <div className="space-y-2">
            {routesForRegion.map((rt) => (
              <div
                key={rt.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{rt.label}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {rt.roundTripKm} km round trip{rt.isCustom ? ' · Custom' : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseRouteInQuote(rt.roundTripKm)}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Quote
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickLogRoute(rt)}
                    className="min-h-[36px] rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                  >
                    + Log km
                  </button>
                  {rt.isCustom && (
                    <button
                      type="button"
                      onClick={() => onRemoveCustomRoute(rt.id)}
                      className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700"
                      aria-label={`Remove ${rt.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {routeFeedback && (
            <div className="text-xs font-medium text-teal-800">{routeFeedback}</div>
          )}
        </section>

        {/* Business Km Log */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Business Km Log</h2>
            <span className="font-mono text-sm font-bold tabular-nums text-teal-800">
              {totalKmLogged.toFixed(1)} km total
            </span>
          </div>

          {trips.length === 0 ? (
            <p className="text-xs text-slate-500">
              Tap + Log km on any route above to track business mileage for CRA Form T2125.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {trips.map((trip) => (
                <div
                  key={trip.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{trip.routeLabel}</div>
                    <div className="text-slate-500">
                      {trip.dateISO}
                      {trip.linkedJobRef ? ` · ${trip.linkedJobRef}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {trip.roundTripKm} km
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteTrip(trip.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700"
                      aria-label="Delete trip"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
