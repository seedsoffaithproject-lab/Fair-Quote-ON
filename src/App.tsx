/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  ChevronDown,
  FileText,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import regionsRaw from './data/regions.json';
import tradesRaw from './data/trades.json';
import {
  ActiveSupplyItem,
  ActiveTab,
  BusinessProfile,
  CustomCompetitorPrice,
  CustomLineItem,
  EditedBenchmarkOverride,
  ExpenseEntry,
  InvoiceLineItem,
  InvoicePayment,
  JobTemplate,
  LoggedTrip,
  QuoteTierKey,
  RegionConfig,
  RegionId,
  SavedQuoteInvoice,
  ScopeAddonChip,
  StarterRoute,
  TierOverride,
  TradeId,
  TradePreset,
} from './types';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import {
  DEFAULT_VEHICLE_YARDSTICK_PER_KM,
  computeDueDateISO,
  getDefaultPaymentMethods,
  getEnabledBusinessMethods,
  getInvoicePaymentSummary,
  getNextRefCode,
  getSuggestedHourlyForRegion,
  normalizeBusinessProfile,
  round2,
} from './utils/calculations';
import { QuoteScreen } from './components/QuoteScreen';
import { InvoicesScreen } from './components/InvoicesScreen';
import { ExpensesScreen } from './components/ExpensesScreen';
import { TaxRadarScreen } from './components/TaxRadarScreen';
import {
  PrintableDocumentData,
  PrintableDocumentModal,
} from './components/PrintableDocumentModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FirstTimeTour } from './components/FirstTimeTour';

const REGIONS = regionsRaw as RegionConfig[];
const TRADES = tradesRaw as TradePreset[];

const DEFAULT_REGION = REGIONS[0];
const DEFAULT_TRADE = TRADES[0];

const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: '',
  phone: '',
  townRegion: '',
  interacEmail: '',
  hstNumber: '',
  defaultPaymentNote: 'Due upon completion',
  paymentMethods: getDefaultPaymentMethods(''),
};

function buildInitialSupplies(trade: TradePreset): ActiveSupplyItem[] {
  return trade.defaultSupplies.map((item) => ({
    ...item,
    status: item.defaultStatus,
    loggedToExpenses: false,
  }));
}

export default function App() {
  // Persisted global settings & data
  const [regionId, setRegionId] = useLocalStorageState<RegionId>(
    'fq_region_id',
    DEFAULT_REGION.id
  );
  const [tradeId, setTradeId] = useLocalStorageState<TradeId>(
    'fq_trade_id',
    DEFAULT_TRADE.id
  );
  const [customHourlyTargets, setCustomHourlyTargets] = useLocalStorageState<
    Record<string, number>
  >('fq_custom_hourly_targets', {});
  const [benchmarkOverrides, setBenchmarkOverrides] = useLocalStorageState<
    Record<string, EditedBenchmarkOverride>
  >('fq_benchmark_overrides', {});
  const [competitorPrices, setCompetitorPrices] = useLocalStorageState<
    CustomCompetitorPrice[]
  >('fq_competitor_prices', []);
  const [invoices, setInvoices] = useLocalStorageState<SavedQuoteInvoice[]>(
    'fq_invoices',
    []
  );
  const [expenses, setExpenses] = useLocalStorageState<ExpenseEntry[]>(
    'fq_expenses',
    []
  );
  const [trips, setTrips] = useLocalStorageState<LoggedTrip[]>('fq_trips', []);
  const [customRoutes, setCustomRoutes] = useLocalStorageState<StarterRoute[]>(
    'fq_custom_routes',
    []
  );
  const [customTemplatesByTrade, setCustomTemplatesByTrade] =
    useLocalStorageState<Partial<Record<TradeId, JobTemplate[]>>>(
      'fq_custom_templates_by_trade',
      {}
    );
  const [customScopeChipsByTrade, setCustomScopeChipsByTrade] =
    useLocalStorageState<Partial<Record<TradeId, ScopeAddonChip[]>>>(
      'fq_custom_scope_chips_by_trade',
      {}
    );
  const [tierOverridesByTrade, setTierOverridesByTrade] = useLocalStorageState<
    Partial<Record<TradeId, Partial<Record<QuoteTierKey, TierOverride>>>>
  >('fq_tier_overrides_by_trade', {});
  const [customLineItems, setCustomLineItems] = useLocalStorageState<
    CustomLineItem[]
  >('fq_custom_line_items', []);
  const [isHstRegistered, setIsHstRegistered] = useLocalStorageState<boolean>(
    'fq_hst_registered',
    false
  );
  const [taxSetAsidePct, setTaxSetAsidePct] = useLocalStorageState<number>(
    'fq_tax_set_aside_pct',
    25
  );
  const [vehicleRatePerKm, setVehicleRatePerKm] = useLocalStorageState<number>(
    'fq_vehicle_rate_per_km',
    DEFAULT_VEHICLE_YARDSTICK_PER_KM
  );
  const [prior4QuarterRevenueCAD, setPrior4QuarterRevenueCAD] =
    useLocalStorageState<number>('fq_prior_4q_revenue', 0);
  const [legacyInteracEmail] = useLocalStorageState<string>(
    'fq_interac_email',
    ''
  );
  const [businessProfile, setBusinessProfile] =
    useLocalStorageState<BusinessProfile>('fq_business_profile', {
      ...DEFAULT_BUSINESS_PROFILE,
      interacEmail: legacyInteracEmail,
      paymentMethods: getDefaultPaymentMethods(legacyInteracEmail),
    });
  const normalizedBusinessProfile = useMemo(
    () => normalizeBusinessProfile(businessProfile, legacyInteracEmail),
    [businessProfile, legacyInteracEmail]
  );
  const [isUnlocked, setIsUnlocked] = useLocalStorageState<boolean>(
    'fq_unlocked_demo',
    false
  );

  // Active navigation, header dropdowns, first-time tour & modal state
  const [activeTab, setActiveTab] = useState<ActiveTab>('quote');
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('fq_tour_dismissed') !== 'true';
    } catch {
      return false;
    }
  });
  const [printDoc, setPrintDoc] = useState<PrintableDocumentData | null>(null);
  const [openMenu, setOpenMenu] = useState<'region' | 'trade' | null>(null);
  const headerSelectorsRef = useRef<HTMLDivElement>(null);

  const handleDismissTour = () => {
    try {
      window.localStorage.setItem('fq_tour_dismissed', 'true');
    } catch {
      // Ignore storage write errors
    }
    setTourOpen(false);
  };

  const handleFinishTour = () => {
    handleDismissTour();
    setActiveTab('quote');
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        headerSelectorsRef.current &&
        !headerSelectorsRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const activeRegion = useMemo(
    () => REGIONS.find((r) => r.id === regionId) || DEFAULT_REGION,
    [regionId]
  );
  const activeTrade = useMemo(
    () => TRADES.find((t) => t.id === tradeId) || DEFAULT_TRADE,
    [tradeId]
  );

  const overrideKey = `${activeRegion.id}:${activeTrade.id}`;
  const targetNetHourly =
    customHourlyTargets[overrideKey] ??
    getSuggestedHourlyForRegion(activeTrade, activeRegion);

  const customTemplatesForTrade = customTemplatesByTrade[activeTrade.id] || [];
  const customScopeChipsForTrade = customScopeChipsByTrade[activeTrade.id] || [];
  const tierOverridesForTrade = tierOverridesByTrade[activeTrade.id] || {};

  // Quote draft state preserved across tab switches
  const initialTemplate = activeTrade.jobTemplates[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplate?.id || ''
  );
  const [jobTitle, setJobTitle] = useState<string>(
    initialTemplate?.name || activeTrade.label
  );
  const [clientName, setClientName] = useState<string>('');
  const [estimatedHours, setEstimatedHours] = useState<number>(
    initialTemplate?.defaultHours ?? 2
  );
  const [minCalloutEnabled, setMinCalloutEnabled] = useState<boolean>(
    activeTrade.defaultMinCalloutEnabled
  );
  const [roundTripKm, setRoundTripKm] = useState<number>(
    activeRegion.defaultRoundTripKm
  );
  const [supplies, setSupplies] = useState<ActiveSupplyItem[]>(() =>
    buildInitialSupplies(activeTrade)
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [activeTierKey, setActiveTierKey] = useState<QuoteTierKey>('standard');
  const [notes, setNotes] = useState<string>('');

  const routesForRegion = useMemo<StarterRoute[]>(
    () => [...activeRegion.starterRoutes, ...customRoutes],
    [activeRegion.starterRoutes, customRoutes]
  );

  const activeQuoteCount = useMemo(
    () =>
      invoices.filter(
        (i) => getInvoicePaymentSummary(i).computedStatus !== 'paid'
      ).length,
    [invoices]
  );

  const nextRefCodePreview = useMemo(
    () => getNextRefCode(invoices, 2026),
    [invoices]
  );

  // Header selector handlers
  const handleChangeRegion = (newRegionId: RegionId) => {
    const nextReg = REGIONS.find((r) => r.id === newRegionId);
    if (!nextReg) return;
    setRegionId(newRegionId);
    setRoundTripKm(nextReg.defaultRoundTripKm);
    setOpenMenu(null);
  };

  const handleChangeTrade = (newTradeId: TradeId) => {
    const nextTrade = TRADES.find((t) => t.id === newTradeId);
    if (!nextTrade) return;
    setTradeId(newTradeId);
    const tpl = nextTrade.jobTemplates[0];
    setSelectedTemplateId(tpl?.id || '');
    setJobTitle(tpl?.name || nextTrade.label);
    setEstimatedHours(tpl?.defaultHours ?? 2);
    setMinCalloutEnabled(nextTrade.defaultMinCalloutEnabled);
    setSupplies(buildInitialSupplies(nextTrade));
    setSelectedAddonIds([]);
    setOpenMenu(null);
  };

  const handleChangeBusinessProfile = (patch: Partial<BusinessProfile>) => {
    setBusinessProfile((prev) => {
      const normalizedPrev = normalizeBusinessProfile(prev, legacyInteracEmail);
      return normalizeBusinessProfile(
        {
          ...normalizedPrev,
          ...patch,
          paymentMethods: patch.paymentMethods
            ? patch.paymentMethods
            : normalizedPrev.paymentMethods,
        },
        legacyInteracEmail
      );
    });
  };

  const handleChangeTargetNetHourly = (val: number) => {
    setCustomHourlyTargets((prev) => ({
      ...prev,
      [overrideKey]: val,
    }));
  };

  const handleSaveBenchmarkOverride = (override: EditedBenchmarkOverride) => {
    setBenchmarkOverrides((prev) => ({
      ...prev,
      [overrideKey]: override,
    }));
  };

  const handleResetRegionDefaults = () => {
    setBenchmarkOverrides((prev) => {
      const next = { ...prev };
      delete next[overrideKey];
      return next;
    });
    setCustomHourlyTargets((prev) => {
      const next = { ...prev };
      delete next[overrideKey];
      return next;
    });
    setRoundTripKm(activeRegion.defaultRoundTripKm);
  };

  const handleAddCustomTemplate = (
    tpl: Omit<JobTemplate, 'id' | 'isCustom'>
  ): JobTemplate => {
    const created: JobTemplate = {
      ...tpl,
      id: `ctpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      isCustom: true,
    };
    setCustomTemplatesByTrade((prev) => ({
      ...prev,
      [activeTrade.id]: [...(prev[activeTrade.id] || []), created],
    }));
    return created;
  };

  const handleDeleteCustomTemplate = (id: string) => {
    setCustomTemplatesByTrade((prev) => ({
      ...prev,
      [activeTrade.id]: (prev[activeTrade.id] || []).filter((t) => t.id !== id),
    }));
    if (selectedTemplateId === id) {
      const fallback = activeTrade.jobTemplates[0];
      if (fallback) {
        setSelectedTemplateId(fallback.id);
        setJobTitle(fallback.name);
        setEstimatedHours(fallback.defaultHours);
      }
    }
  };

  const handleAddCustomScopeChip = (
    label: string,
    priceCAD: number
  ): ScopeAddonChip => {
    const created: ScopeAddonChip = {
      id: `cchip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      priceCAD,
      isCustom: true,
    };
    setCustomScopeChipsByTrade((prev) => ({
      ...prev,
      [activeTrade.id]: [...(prev[activeTrade.id] || []), created],
    }));
    return created;
  };

  const handleDeleteCustomScopeChip = (id: string) => {
    setCustomScopeChipsByTrade((prev) => ({
      ...prev,
      [activeTrade.id]: (prev[activeTrade.id] || []).filter((c) => c.id !== id),
    }));
    setSelectedAddonIds((prev) => prev.filter((x) => x !== id));
  };

  const handleUpdateTierOverride = (
    key: QuoteTierKey,
    patch: Partial<TierOverride>
  ) => {
    setTierOverridesByTrade((prev) => {
      const existingTrade = prev[activeTrade.id] || {};
      const existingTier = existingTrade[key] || {};
      return {
        ...prev,
        [activeTrade.id]: {
          ...existingTrade,
          [key]: {
            ...existingTier,
            ...patch,
          },
        },
      };
    });
  };

  const handleResetTierPrice = (key: QuoteTierKey) => {
    setTierOverridesByTrade((prev) => {
      const existingTrade = prev[activeTrade.id] || {};
      const existingTier = existingTrade[key];
      if (!existingTier) return prev;
      const nextTier: TierOverride = { ...existingTier };
      delete nextTier.lockedPriceCAD;
      return {
        ...prev,
        [activeTrade.id]: {
          ...existingTrade,
          [key]: nextTier,
        },
      };
    });
  };

  const handleAddCompetitorPrice = (
    entry: Omit<CustomCompetitorPrice, 'id' | 'dateISO'>
  ) => {
    setCompetitorPrices((prev) => [
      {
        ...entry,
        id: `cp_${Date.now()}`,
        dateISO: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
  };

  const handleRemoveCompetitorPrice = (id: string) => {
    setCompetitorPrices((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleAddonId = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddExpense = (entry: Omit<ExpenseEntry, 'id'>) => {
    setExpenses((prev) => [
      {
        ...entry,
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      },
      ...prev,
    ]);
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const handleAddCustomRoute = (label: string, km: number) => {
    setCustomRoutes((prev) => [
      ...prev,
      {
        id: `custom_rt_${Date.now()}`,
        label,
        roundTripKm: km,
        isCustom: true,
      },
    ]);
  };

  const handleRemoveCustomRoute = (id: string) => {
    setCustomRoutes((prev) => prev.filter((r) => r.id !== id));
  };

  const handleLogTrip = (trip: Omit<LoggedTrip, 'id'>) => {
    setTrips((prev) => [
      {
        ...trip,
        id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      },
      ...prev,
    ]);
  };

  const handleDeleteTrip = (id: string) => {
    setTrips((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSaveQuoteToInvoices = (draft: {
    clientName: string;
    clientContact: string;
    regionId: RegionId;
    tradeId: TradeId;
    jobTitle: string;
    tierLabel: string;
    tierSummary?: string;
    hoursBilled: number;
    roundTripKm: number;
    suppliesCost: number;
    vehicleYardstickCost: number;
    preTaxSubtotal: number;
    hstCharged: number;
    hstRegisteredAtIssue: boolean;
    clientTotal: number;
    taxSetAsidePct: number;
    estimatedTaxSetAside: number;
    estimatedNetTakeHome: number;
    addonsSummary: string[];
    customLineItems?: CustomLineItem[];
    notes: string;
  }): { ok: boolean; refCode?: string; reason?: string } => {
    if (!isUnlocked && activeQuoteCount >= 3) {
      return {
        ok: false,
        reason:
          'Free preview limit reached (3 active unpaid quotes). Unlock demo in Tax Radar.',
      };
    }

    const refCode = getNextRefCode(invoices, 2026);
    const todayISO = new Date().toISOString().slice(0, 10);
    const customItems = draft.customLineItems || [];
    const customSum = round2(customItems.reduce((s, c) => s + c.amountCAD, 0));
    const basePkgAmount = round2(Math.max(0, draft.preTaxSubtotal - customSum));
    const lineItems: InvoiceLineItem[] = [
      {
        id: `ili_base_${Date.now()}`,
        description: `${draft.jobTitle} (${draft.tierLabel})`,
        quantity: 1,
        unitPriceCAD: basePkgAmount,
        taxableHST: true,
      },
      ...customItems.map((c) => ({
        id: c.id,
        description: c.description,
        quantity: 1,
        unitPriceCAD: c.amountCAD,
        taxableHST: c.taxableHST,
      })),
    ];

    const created: SavedQuoteInvoice = {
      id: `inv_${Date.now()}`,
      refCode,
      createdAtISO: new Date().toISOString(),
      issueDateISO: todayISO,
      dueDatePreset: 'receipt',
      dueDateISO: computeDueDateISO(todayISO, 'receipt'),
      ...draft,
      lineItems,
      discountType: 'flat',
      discountValue: 0,
      acceptedPaymentMethods: getEnabledBusinessMethods(
        normalizedBusinessProfile
      ),
      payments: [],
      status: 'quote',
    };
    setInvoices((prev) => [created, ...prev]);
    return { ok: true, refCode };
  };

  const handleUpdateInvoice = (id: string, updated: SavedQuoteInvoice) => {
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? updated : inv)));
  };

  const handleRecordPayment = (
    id: string,
    payment: Omit<InvoicePayment, 'id'>
  ) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== id) return inv;
        const newPayment: InvoicePayment = {
          ...payment,
          id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        };
        const nextPayments = [...(inv.payments || []), newPayment];
        const totalPaid = round2(
          nextPayments.reduce((s, p) => s + Math.max(0, p.amountCAD), 0)
        );
        const isFullyPaid = inv.clientTotal > 0 && totalPaid >= inv.clientTotal - 0.005;
        return {
          ...inv,
          payments: nextPayments,
          status: isFullyPaid ? 'paid' : 'sent',
          paidAtISO: isFullyPaid ? payment.dateISO : inv.paidAtISO,
        };
      })
    );
  };

  const handleDeletePayment = (invoiceId: string, paymentId: string) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const nextPayments = (inv.payments || []).filter(
          (p) => p.id !== paymentId
        );
        const totalPaid = round2(
          nextPayments.reduce((s, p) => s + Math.max(0, p.amountCAD), 0)
        );
        const isFullyPaid = inv.clientTotal > 0 && totalPaid >= inv.clientTotal - 0.005;
        return {
          ...inv,
          payments: nextPayments,
          status: isFullyPaid ? 'paid' : nextPayments.length > 0 ? 'sent' : inv.status === 'paid' ? 'sent' : inv.status,
          paidAtISO: isFullyPaid ? inv.paidAtISO : undefined,
        };
      })
    );
  };

  const handleMarkSent = (id: string) => {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id && inv.status === 'quote' ? { ...inv, status: 'sent' } : inv
      )
    );
  };

  const handleCloneInvoice = (
    id: string
  ): { ok: boolean; refCode?: string; reason?: string } => {
    if (!isUnlocked && activeQuoteCount >= 3) {
      return {
        ok: false,
        reason:
          'Free preview allows up to 3 active unpaid quotes. Unlock demo in Tax Radar.',
      };
    }
    const source = invoices.find((i) => i.id === id);
    if (!source) return { ok: false, reason: 'Invoice not found' };

    const refCode = getNextRefCode(invoices, 2026);
    const todayISO = new Date().toISOString().slice(0, 10);
    const preset = source.dueDatePreset || 'receipt';
    const cloned: SavedQuoteInvoice = {
      ...source,
      id: `inv_${Date.now()}`,
      refCode,
      createdAtISO: new Date().toISOString(),
      issueDateISO: todayISO,
      dueDatePreset: preset,
      dueDateISO: computeDueDateISO(todayISO, preset),
      payments: [],
      status: 'quote',
      paidAtISO: undefined,
    };
    setInvoices((prev) => [cloned, ...prev]);
    return { ok: true, refCode };
  };

  const handleDeleteInvoice = (id: string) => {
    setInvoices((prev) => prev.filter((i) => i.id !== id));
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof Calculator;
    badge?: number;
  }[] = [
    { id: 'quote', label: 'Quote', icon: Calculator },
    {
      id: 'invoices',
      label: 'Invoices',
      icon: FileText,
      badge: activeQuoteCount > 0 ? activeQuoteCount : undefined,
    },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'tax', label: 'Tax Radar', icon: ShieldCheck },
  ];

  const effectiveInteracEmail =
    normalizedBusinessProfile.paymentMethods?.interac.email.trim() ||
    normalizedBusinessProfile.interacEmail.trim() ||
    legacyInteracEmail;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Compact Header with Brand + Wrapping Region & Trade Selectors */}
      <header className="no-print bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-4">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              FairQuote ON
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap mr-1">
                {isHstRegistered ? 'HST 13% On' : 'Small Supplier'} · Tax Jar{' '}
                {taxSetAsidePct}%
              </span>
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="inline-flex min-h-[36px] items-center rounded-full border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-white hover:border-teal-700 transition-colors whitespace-nowrap shrink-0"
              >
                ? Tour
              </button>
              <PWAInstallButton />
            </div>
          </div>

          <div
            ref={headerSelectorsRef}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {/* Wrapping Region Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Ontario Region"
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'region'}
                onClick={() =>
                  setOpenMenu((prev) => (prev === 'region' ? null : 'region'))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-white focus:border-teal-700 focus:outline-none transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-slate-500 leading-none mb-0.5">
                    Ontario Region
                  </div>
                  <div className="text-[11px] sm:text-xs font-medium text-slate-900 leading-snug whitespace-normal break-words">
                    {activeRegion.label}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                    openMenu === 'region' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'region' && (
                <div
                  role="listbox"
                  aria-label="Ontario Regions"
                  className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-slate-200 bg-white shadow-lg py-1"
                >
                  {REGIONS.map((reg) => {
                    const selected = reg.id === activeRegion.id;
                    return (
                      <button
                        key={reg.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleChangeRegion(reg.id)}
                        className={`w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          selected
                            ? 'bg-teal-50 font-semibold text-teal-900'
                            : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span className="leading-snug">{reg.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-slate-500">
                          {reg.multiplier}x
                          {selected && (
                            <Check className="h-3.5 w-3.5 text-teal-700" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Wrapping Trade Preset Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Trade Preset"
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'trade'}
                onClick={() =>
                  setOpenMenu((prev) => (prev === 'trade' ? null : 'trade'))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-white focus:border-teal-700 focus:outline-none transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-slate-500 leading-none mb-0.5">
                    Trade Preset
                  </div>
                  <div className="text-[11px] sm:text-xs font-medium text-slate-900 leading-snug whitespace-normal break-words">
                    {activeTrade.label}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                    openMenu === 'trade' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'trade' && (
                <div
                  role="listbox"
                  aria-label="Trade Presets"
                  className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-slate-200 bg-white shadow-lg py-1"
                >
                  {TRADES.map((trd) => {
                    const selected = trd.id === activeTrade.id;
                    return (
                      <button
                        key={trd.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleChangeTrade(trd.id)}
                        className={`w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          selected
                            ? 'bg-teal-50 font-semibold text-teal-900'
                            : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span className="leading-snug">{trd.label}</span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="no-print flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-24">
        {activeTab === 'quote' && (
          <QuoteScreen
            region={activeRegion}
            trade={activeTrade}
            routesForRegion={routesForRegion}
            targetNetHourly={targetNetHourly}
            onChangeTargetNetHourly={handleChangeTargetNetHourly}
            vehicleRatePerKm={vehicleRatePerKm}
            onChangeVehicleRatePerKm={setVehicleRatePerKm}
            taxSetAsidePct={taxSetAsidePct}
            onChangeTaxSetAsidePct={setTaxSetAsidePct}
            isHstRegistered={isHstRegistered}
            benchmarkOverride={benchmarkOverrides[overrideKey]}
            hasCustomHourly={customHourlyTargets[overrideKey] !== undefined}
            onSaveBenchmarkOverride={handleSaveBenchmarkOverride}
            onResetRegionDefaults={handleResetRegionDefaults}
            competitorPrices={competitorPrices}
            onAddCompetitorPrice={handleAddCompetitorPrice}
            onRemoveCompetitorPrice={handleRemoveCompetitorPrice}
            onLogSupplyToExpense={handleAddExpense}
            onSaveQuoteToInvoices={handleSaveQuoteToInvoices}
            interacEmail={effectiveInteracEmail}
            businessProfile={normalizedBusinessProfile}
            activeQuoteCount={activeQuoteCount}
            isUnlocked={isUnlocked}
            onOpenTaxRadar={() => setActiveTab('tax')}
            onOpenPrintPreview={setPrintDoc}
            nextRefCodePreview={nextRefCodePreview}
            selectedTemplateId={selectedTemplateId}
            onSelectTemplateId={setSelectedTemplateId}
            jobTitle={jobTitle}
            onChangeJobTitle={setJobTitle}
            clientName={clientName}
            onChangeClientName={setClientName}
            estimatedHours={estimatedHours}
            onChangeEstimatedHours={setEstimatedHours}
            minCalloutEnabled={minCalloutEnabled}
            onToggleMinCallout={setMinCalloutEnabled}
            roundTripKm={roundTripKm}
            onChangeRoundTripKm={setRoundTripKm}
            supplies={supplies}
            onChangeSupplies={setSupplies}
            selectedAddonIds={selectedAddonIds}
            onToggleAddonId={handleToggleAddonId}
            activeTierKey={activeTierKey}
            onChangeActiveTierKey={setActiveTierKey}
            notes={notes}
            onChangeNotes={setNotes}
            savedInvoices={invoices}
            customTemplates={customTemplatesForTrade}
            onAddCustomTemplate={handleAddCustomTemplate}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
            customLineItems={customLineItems}
            onChangeCustomLineItems={setCustomLineItems}
            customScopeChips={customScopeChipsForTrade}
            onAddCustomScopeChip={handleAddCustomScopeChip}
            onDeleteCustomScopeChip={handleDeleteCustomScopeChip}
            tierOverrides={tierOverridesForTrade}
            onUpdateTierOverride={handleUpdateTierOverride}
            onResetTierPrice={handleResetTierPrice}
          />
        )}

        {activeTab === 'invoices' && (
          <InvoicesScreen
            invoices={invoices}
            regions={REGIONS}
            trades={TRADES}
            businessProfile={normalizedBusinessProfile}
            onChangeBusinessProfile={handleChangeBusinessProfile}
            isHstRegistered={isHstRegistered}
            onUpdateInvoice={handleUpdateInvoice}
            onRecordPayment={handleRecordPayment}
            onDeletePayment={handleDeletePayment}
            onMarkSent={handleMarkSent}
            onCloneInvoice={handleCloneInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onOpenPrintPreview={setPrintDoc}
            isUnlocked={isUnlocked}
            onOpenTaxRadar={() => setActiveTab('tax')}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesScreen
            region={activeRegion}
            routesForRegion={routesForRegion}
            customRoutes={customRoutes}
            onAddCustomRoute={handleAddCustomRoute}
            onRemoveCustomRoute={handleRemoveCustomRoute}
            expenses={expenses}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            trips={trips}
            onLogTrip={handleLogTrip}
            onDeleteTrip={handleDeleteTrip}
            onUseRouteInQuote={(km) => {
              setRoundTripKm(km);
              setActiveTab('quote');
            }}
            invoices={invoices}
          />
        )}

        {activeTab === 'tax' && (
          <TaxRadarScreen
            invoices={invoices}
            expenses={expenses}
            trips={trips}
            taxSetAsidePct={taxSetAsidePct}
            onChangeTaxSetAsidePct={setTaxSetAsidePct}
            isHstRegistered={isHstRegistered}
            onToggleHstRegistered={setIsHstRegistered}
            prior4QuarterRevenueCAD={prior4QuarterRevenueCAD}
            onChangePrior4QuarterRevenueCAD={setPrior4QuarterRevenueCAD}
            isUnlocked={isUnlocked}
            onToggleUnlocked={setIsUnlocked}
            activeQuoteCount={activeQuoteCount}
          />
        )}
      </main>

      {/* Fixed 4-Tab Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-teal-700 ${
                  active
                    ? 'text-teal-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-teal-700"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[11px] leading-tight whitespace-nowrap">
                  {item.label}
                  {item.badge !== undefined ? ` (${item.badge})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* First-Time Tour Bottom Sheet */}
      <FirstTimeTour
        isOpen={tourOpen}
        onSkip={handleDismissTour}
        onFinish={handleFinishTour}
        onSwitchTab={setActiveTab}
      />

      {/* Print Preview Modal */}
      <PrintableDocumentModal
        data={printDoc}
        onClose={() => setPrintDoc(null)}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
