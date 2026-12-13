import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ActiveSupplyItem,
  BusinessProfile,
  CustomCompetitorPrice,
  CustomLineItem,
  EditedBenchmarkOverride,
  ExpenseEntry,
  JobTemplate,
  QuoteTierKey,
  RegionConfig,
  RegionId,
  SavedQuoteInvoice,
  ScopeAddonChip,
  StarterRoute,
  TierOverride,
  TradeId,
  TradePreset,
} from '../types';
import {
  DEFAULT_TIER_CONFIGS,
  ONTARIO_HST_RATE,
  calculateQuote,
  evaluateCompetitorPosition,
  formatCAD,
  formatCADWhole,
  formatPaymentMethodDetail,
  getEnabledBusinessMethods,
  getScaledBenchmark,
  normalizeBusinessProfile,
  round2,
} from '../utils/calculations';
import { PrintableDocumentData } from './PrintableDocumentModal';

interface QuoteScreenProps {
  region: RegionConfig;
  trade: TradePreset;
  routesForRegion: StarterRoute[];
  targetNetHourly: number;
  onChangeTargetNetHourly: (val: number) => void;
  vehicleRatePerKm: number;
  onChangeVehicleRatePerKm: (val: number) => void;
  taxSetAsidePct: number;
  onChangeTaxSetAsidePct: (val: number) => void;
  isHstRegistered: boolean;
  benchmarkOverride?: EditedBenchmarkOverride;
  hasCustomHourly?: boolean;
  onSaveBenchmarkOverride: (override: EditedBenchmarkOverride) => void;
  onResetRegionDefaults: () => void;
  competitorPrices: CustomCompetitorPrice[];
  onAddCompetitorPrice: (entry: Omit<CustomCompetitorPrice, 'id' | 'dateISO'>) => void;
  onRemoveCompetitorPrice: (id: string) => void;
  onLogSupplyToExpense: (expense: Omit<ExpenseEntry, 'id'>) => void;
  onSaveQuoteToInvoices: (draft: {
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
  }) => { ok: boolean; refCode?: string; reason?: string };
  interacEmail: string;
  businessProfile?: BusinessProfile;
  activeQuoteCount: number;
  isUnlocked: boolean;
  onOpenTaxRadar: () => void;
  onOpenPrintPreview: (doc: PrintableDocumentData) => void;
  nextRefCodePreview: string;
  // Draft state lifted to keep user inputs across tab switches within session
  selectedTemplateId: string;
  onSelectTemplateId: (id: string) => void;
  jobTitle: string;
  onChangeJobTitle: (val: string) => void;
  clientName: string;
  onChangeClientName: (val: string) => void;
  estimatedHours: number;
  onChangeEstimatedHours: (val: number) => void;
  minCalloutEnabled: boolean;
  onToggleMinCallout: (val: boolean) => void;
  roundTripKm: number;
  onChangeRoundTripKm: (val: number) => void;
  supplies: ActiveSupplyItem[];
  onChangeSupplies: React.Dispatch<React.SetStateAction<ActiveSupplyItem[]>>;
  selectedAddonIds: string[];
  onToggleAddonId: (id: string) => void;
  activeTierKey: QuoteTierKey;
  onChangeActiveTierKey: (key: QuoteTierKey) => void;
  notes: string;
  onChangeNotes: (val: string) => void;
  savedInvoices: SavedQuoteInvoice[];
  // Customizations persisted in localStorage
  customTemplates: JobTemplate[];
  onAddCustomTemplate: (tpl: Omit<JobTemplate, 'id' | 'isCustom'>) => JobTemplate;
  onDeleteCustomTemplate: (id: string) => void;
  customLineItems: CustomLineItem[];
  onChangeCustomLineItems: React.Dispatch<React.SetStateAction<CustomLineItem[]>>;
  customScopeChips: ScopeAddonChip[];
  onAddCustomScopeChip: (label: string, priceCAD: number) => ScopeAddonChip;
  onDeleteCustomScopeChip: (id: string) => void;
  tierOverrides: Partial<Record<QuoteTierKey, TierOverride>>;
  onUpdateTierOverride: (key: QuoteTierKey, patch: Partial<TierOverride>) => void;
  onResetTierPrice: (key: QuoteTierKey) => void;
}

export const QuoteScreen: React.FC<QuoteScreenProps> = ({
  region,
  trade,
  routesForRegion,
  targetNetHourly,
  onChangeTargetNetHourly,
  vehicleRatePerKm,
  onChangeVehicleRatePerKm,
  taxSetAsidePct,
  onChangeTaxSetAsidePct,
  isHstRegistered,
  benchmarkOverride,
  hasCustomHourly,
  onSaveBenchmarkOverride,
  onResetRegionDefaults,
  competitorPrices,
  onAddCompetitorPrice,
  onRemoveCompetitorPrice,
  onLogSupplyToExpense,
  onSaveQuoteToInvoices,
  interacEmail,
  businessProfile,
  activeQuoteCount,
  isUnlocked,
  onOpenTaxRadar,
  onOpenPrintPreview,
  nextRefCodePreview,
  selectedTemplateId,
  onSelectTemplateId,
  jobTitle,
  onChangeJobTitle,
  clientName,
  onChangeClientName,
  estimatedHours,
  onChangeEstimatedHours,
  minCalloutEnabled,
  onToggleMinCallout,
  roundTripKm,
  onChangeRoundTripKm,
  supplies,
  onChangeSupplies,
  selectedAddonIds,
  onToggleAddonId,
  activeTierKey,
  onChangeActiveTierKey,
  notes,
  onChangeNotes,
  customTemplates,
  onAddCustomTemplate,
  onDeleteCustomTemplate,
  customLineItems,
  onChangeCustomLineItems,
  customScopeChips,
  onAddCustomScopeChip,
  onDeleteCustomScopeChip,
  tierOverrides,
  onUpdateTierOverride,
  onResetTierPrice,
}) => {
  // Add custom job template inline state
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplHours, setNewTplHours] = useState('2.5');
  const [newTplKm, setNewTplKm] = useState(String(region.defaultRoundTripKm));
  const [newTplNote, setNewTplNote] = useState('');

  // Add supply inline state
  const [showAddSupply, setShowAddSupply] = useState(false);
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newSupplyCost, setNewSupplyCost] = useState('15');
  const [newSupplyTaxable, setNewSupplyTaxable] = useState(true);

  // Add custom line item inline state
  const [showAddLineItem, setShowAddLineItem] = useState(false);
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemAmount, setNewItemAmount] = useState('35');
  const [newItemTaxable, setNewItemTaxable] = useState(true);

  // Add custom scope chip inline state
  const [showAddScopeChip, setShowAddScopeChip] = useState(false);
  const [newChipLabel, setNewChipLabel] = useState('');
  const [newChipPrice, setNewChipPrice] = useState('25');

  // Inline tier editor state
  const [editingTierKey, setEditingTierKey] = useState<QuoteTierKey | null>(null);

  // Edit benchmark inline state
  const [editingBenchmarks, setEditingBenchmarks] = useState(false);
  const scaledBenchmark = useMemo(
    () => getScaledBenchmark(trade, region, benchmarkOverride),
    [trade, region, benchmarkOverride]
  );
  const [benchLowDraft, setBenchLowDraft] = useState(String(scaledBenchmark.low));
  const [benchTypicalDraft, setBenchTypicalDraft] = useState(String(scaledBenchmark.typical));
  const [benchHighDraft, setBenchHighDraft] = useState(String(scaledBenchmark.high));

  // Add competing price spotted locally
  const [showAddCompetitor, setShowAddCompetitor] = useState(false);
  const [compName, setCompName] = useState('');
  const [compPrice, setCompPrice] = useState('');
  const [compNotes, setCompNotes] = useState('');

  // Feedback toasts
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const allJobTemplates = useMemo(
    () => [...trade.jobTemplates, ...customTemplates],
    [trade.jobTemplates, customTemplates]
  );

  const selectedTemplate = useMemo(
    () => allJobTemplates.find((t) => t.id === selectedTemplateId) || allJobTemplates[0],
    [allJobTemplates, selectedTemplateId]
  );

  const effectiveMinCalloutHours = selectedTemplate?.minCalloutHours ?? trade.minCalloutHours;

  const allScopeAddons = useMemo(
    () => [...trade.scopeAddons, ...customScopeChips],
    [trade.scopeAddons, customScopeChips]
  );

  const selectedAddons = useMemo(
    () => allScopeAddons.filter((a) => selectedAddonIds.includes(a.id)),
    [allScopeAddons, selectedAddonIds]
  );

  const selectedAddonTotalCAD = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.priceCAD, 0),
    [selectedAddons]
  );

  const calc = useMemo(
    () =>
      calculateQuote({
        estimatedHours,
        minCalloutEnabled,
        minCalloutHours: effectiveMinCalloutHours,
        targetNetHourly,
        roundTripKm,
        vehicleRatePerKm,
        taxSetAsidePct,
        supplies,
        selectedAddonTotalCAD,
        customLineItems,
        tierOverrides,
        isHstRegistered,
      }),
    [
      estimatedHours,
      minCalloutEnabled,
      effectiveMinCalloutHours,
      targetNetHourly,
      roundTripKm,
      vehicleRatePerKm,
      taxSetAsidePct,
      supplies,
      selectedAddonTotalCAD,
      customLineItems,
      tierOverrides,
      isHstRegistered,
    ]
  );

  const activeTier = useMemo(
    () => calc.tiers.find((t) => t.key === activeTierKey) || calc.tiers[1],
    [calc.tiers, activeTierKey]
  );

  const competitorEval = useMemo(
    () => evaluateCompetitorPosition(activeTier.preTaxTotal, calc.effectiveHours, scaledBenchmark),
    [activeTier.preTaxTotal, calc.effectiveHours, scaledBenchmark]
  );

  const localSpotPrices = useMemo(
    () =>
      competitorPrices.filter((c) => c.regionId === region.id && c.tradeId === trade.id),
    [competitorPrices, region.id, trade.id]
  );

  const handleSelectTemplate = (tplId: string) => {
    const tpl = allJobTemplates.find((t) => t.id === tplId);
    onSelectTemplateId(tplId);
    if (tpl) {
      onChangeJobTitle(tpl.name);
      onChangeEstimatedHours(tpl.defaultHours);
      if (tpl.defaultRoundTripKm !== undefined) {
        onChangeRoundTripKm(tpl.defaultRoundTripKm);
      }
    }
  };

  const handleSaveCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTplName.trim();
    const hours = parseFloat(newTplHours);
    const km = newTplKm.trim() === '' ? undefined : parseFloat(newTplKm);
    if (!trimmed || Number.isNaN(hours) || hours <= 0) return;

    const created = onAddCustomTemplate({
      name: trimmed,
      defaultHours: round2(hours),
      defaultRoundTripKm:
        km !== undefined && !Number.isNaN(km) && km >= 0 ? round2(km) : undefined,
      description: newTplNote.trim() || 'Custom saved job template',
    });

    onSelectTemplateId(created.id);
    onChangeJobTitle(created.name);
    onChangeEstimatedHours(created.defaultHours);
    if (created.defaultRoundTripKm !== undefined) {
      onChangeRoundTripKm(created.defaultRoundTripKm);
    }

    setNewTplName('');
    setNewTplHours('2.5');
    setNewTplKm(String(region.defaultRoundTripKm));
    setNewTplNote('');
    setShowAddTemplate(false);
  };

  const handleAddLineItem = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = newItemDesc.trim();
    const amount = parseFloat(newItemAmount);
    if (!desc || Number.isNaN(amount) || amount < 0) return;
    const item: CustomLineItem = {
      id: `cli_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      description: desc,
      amountCAD: round2(amount),
      taxableHST: newItemTaxable,
    };
    onChangeCustomLineItems((prev) => [...prev, item]);
    setNewItemDesc('');
    setNewItemAmount('35');
    setNewItemTaxable(true);
    setShowAddLineItem(false);
  };

  const handleSaveCustomScopeChip = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newChipLabel.trim();
    const price = parseFloat(newChipPrice);
    if (!label || Number.isNaN(price) || price < 0) return;
    const created = onAddCustomScopeChip(label, round2(price));
    onToggleAddonId(created.id);
    setNewChipLabel('');
    setNewChipPrice('25');
    setShowAddScopeChip(false);
  };

  const handleAddSupply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSupplyName.trim();
    const cost = parseFloat(newSupplyCost);
    if (!trimmed || Number.isNaN(cost) || cost < 0) return;

    const item: ActiveSupplyItem = {
      id: `sup_${Date.now()}`,
      name: trimmed,
      estimatedCostCAD: round2(cost),
      taxableHST: newSupplyTaxable,
      defaultStatus: 'Need to buy',
      status: 'Need to buy',
    };
    onChangeSupplies((prev) => [...prev, item]);
    setNewSupplyName('');
    setNewSupplyCost('15');
    setShowAddSupply(false);
  };

  const handleMarkSupplyBought = (item: ActiveSupplyItem) => {
    const preTax = round2(item.estimatedCostCAD);
    const hstPaid = item.taxableHST ? round2(preTax * ONTARIO_HST_RATE) : 0;
    onLogSupplyToExpense({
      dateISO: new Date().toISOString().slice(0, 10),
      vendor: 'Local Supply Store',
      description: `${item.name} (${jobTitle})`,
      preTaxAmount: preTax,
      hstPaid,
      category: 'Supplies',
      linkedJobRef: nextRefCodePreview,
    });
    onChangeSupplies((prev) =>
      prev.map((s) => (s.id === item.id ? { ...s, loggedToExpenses: true } : s))
    );
  };

  const handleOpenBenchmarkEditor = () => {
    setBenchLowDraft(String(scaledBenchmark.low));
    setBenchTypicalDraft(String(scaledBenchmark.typical));
    setBenchHighDraft(String(scaledBenchmark.high));
    setEditingBenchmarks(true);
  };

  const handleSaveBenchmarks = (e: React.FormEvent) => {
    e.preventDefault();
    const low = Math.max(1, Math.round(Number(benchLowDraft) || scaledBenchmark.low));
    const typical = Math.max(low, Math.round(Number(benchTypicalDraft) || scaledBenchmark.typical));
    const high = Math.max(typical, Math.round(Number(benchHighDraft) || scaledBenchmark.high));
    onSaveBenchmarkOverride({ low, typical, high });
    setEditingBenchmarks(false);
  };

  const handleSaveCompetitorSpot = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(compPrice);
    if (!compName.trim() || Number.isNaN(price) || price <= 0) return;
    onAddCompetitorPrice({
      regionId: region.id,
      tradeId: trade.id,
      competitorName: compName.trim(),
      priceCAD: round2(price),
      unitLabel: scaledBenchmark.unitLabel,
      notes: compNotes.trim(),
    });
    setCompName('');
    setCompPrice('');
    setCompNotes('');
    setShowAddCompetitor(false);
  };

  const handleCopySmsQuote = async () => {
    const addonsLine =
      activeTierKey !== 'basic' && selectedAddons.length > 0
        ? `\nIncluded scope add-ons: ${selectedAddons.map((a) => `${a.label} (+${formatCADWhole(a.priceCAD)})`).join(', ')}`
        : '';
    const customItemsLine =
      customLineItems.length > 0
        ? `\nCustom items & extras: ${customLineItems
            .map((item) => `${item.description} (${formatCAD(item.amountCAD)})`)
            .join(', ')}`
        : '';
    const taxLine = isHstRegistered
      ? `\nSubtotal: ${formatCAD(activeTier.preTaxTotal)} + Ontario HST (13%): ${formatCAD(activeTier.hstAmount)}\nTotal: ${formatCAD(activeTier.clientTotal)} CAD`
      : `\nTotal: ${formatCAD(activeTier.clientTotal)} CAD (no HST charged)`;

    const normProfile = normalizeBusinessProfile(businessProfile, interacEmail);
    const enabledMethods = getEnabledBusinessMethods(normProfile);
    const paymentText =
      enabledMethods.length > 0
        ? `Accepted payment: ${enabledMethods
            .map((m) => formatPaymentMethodDetail(m, normProfile, nextRefCodePreview).shortLine)
            .join(' | ')}`
        : 'Payment details provided on invoice.';

    const text = [
      `Hi ${clientName.trim() || 'there'} — here is your FairQuote ON estimate (${nextRefCodePreview}) for ${jobTitle}:`,
      `Package: ${activeTier.label} (${calc.effectiveHours} hrs est.) — ${activeTier.summary}${addonsLine}${customItemsLine}${taxLine}`,
      ``,
      `3-option comparison:`,
      ...calc.tiers.map(
        (t) => `• ${t.label}: ${formatCAD(t.clientTotal)} (${t.summary})`
      ),
      ``,
      `Reply here to confirm a time slot. ${paymentText}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('Copied quote for SMS / WhatsApp');
    } catch {
      setCopyFeedback('Ready to share — select text if clipboard is blocked');
    }
    setTimeout(() => setCopyFeedback(null), 2600);
  };

  const handleSaveToInvoices = () => {
    const profitBeforeTax = Math.max(
      0,
      activeTier.preTaxTotal - calc.suppliesOutOfPocketCost - calc.vehicleYardstickCost
    );
    const estTaxSetAside = round2(profitBeforeTax * (Math.max(0, taxSetAsidePct) / 100));

    const res = onSaveQuoteToInvoices({
      clientName: clientName.trim() || 'Local Client',
      clientContact: '',
      regionId: region.id,
      tradeId: trade.id,
      jobTitle,
      tierLabel: activeTier.label,
      tierSummary: activeTier.summary,
      hoursBilled: calc.effectiveHours,
      roundTripKm,
      suppliesCost: calc.suppliesOutOfPocketCost,
      vehicleYardstickCost: calc.vehicleYardstickCost,
      preTaxSubtotal: activeTier.preTaxTotal,
      hstCharged: activeTier.hstAmount,
      hstRegisteredAtIssue: isHstRegistered,
      clientTotal: activeTier.clientTotal,
      taxSetAsidePct,
      estimatedTaxSetAside: estTaxSetAside,
      estimatedNetTakeHome: activeTier.netTakeHome,
      addonsSummary:
        activeTierKey === 'basic' ? [] : selectedAddons.map((a) => `${a.label} (+$${a.priceCAD})`),
      customLineItems: customLineItems.length > 0 ? [...customLineItems] : undefined,
      notes: notes.trim(),
    });

    if (res.ok) {
      setSaveFeedback({ ok: true, message: `Saved ${res.refCode} to Invoices` });
    } else {
      setSaveFeedback({
        ok: false,
        message: res.reason || 'Free preview limit reached (3 active quotes).',
      });
    }
    setTimeout(() => setSaveFeedback(null), 4500);
  };

  const atPreviewLimit = !isUnlocked && activeQuoteCount >= 3;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Inputs, Supplies, Competitor Check & T2125 Checklist */}
      <div className="lg:col-span-7 space-y-6">
        {/* Section 1: Job Basics & Time/Travel Inputs */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Pre-Quote Profit Check
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {region.shortLabel} · {trade.label} · {region.estimateLabel}
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Next Ref: {nextRefCodePreview}
            </span>
          </div>

          {/* Starter Job Templates + Custom Job Template Builder */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-700">
              Starter Job Template
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {allJobTemplates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplate?.id;
                return (
                  <div
                    key={tpl.id}
                    className={`relative rounded-xl border transition-colors flex items-stretch ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/70 text-slate-900'
                        : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id)}
                      className="flex-1 min-h-[44px] text-left px-3 py-2.5 min-w-0"
                    >
                      <div className="text-xs font-semibold leading-snug truncate">
                        {tpl.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                        {tpl.defaultHours} hrs
                        {tpl.defaultRoundTripKm !== undefined
                          ? ` · ${tpl.defaultRoundTripKm} km`
                          : ' default'}
                      </div>
                    </button>
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomTemplate(tpl.id)}
                        className="min-w-[36px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-700 border-l border-slate-200/70 px-1.5"
                        aria-label={`Delete template ${tpl.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setNewTplKm(String(roundTripKm));
                  setShowAddTemplate((v) => !v);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <Plus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>{showAddTemplate ? 'Close Template Form' : 'Add Custom Job Template'}</span>
              </button>
            </div>

            {showAddTemplate && (
              <form
                onSubmit={handleSaveCustomTemplate}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Template Title
                    </label>
                    <input
                      type="text"
                      value={newTplName}
                      onChange={(e) => setNewTplName(e.target.value)}
                      placeholder="e.g. Basement Junk Clear-Out"
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Default Hours
                    </label>
                    <input
                      type="number"
                      min={0.25}
                      step={0.25}
                      value={newTplHours}
                      onChange={(e) => setNewTplHours(e.target.value)}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Round-Trip km
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={newTplKm}
                      onChange={(e) => setNewTplKm(e.target.value)}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
                  <input
                    type="text"
                    value={newTplNote}
                    onChange={(e) => setNewTplNote(e.target.value)}
                    placeholder="Optional note (e.g. Includes 1 load to transfer station)"
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowAddTemplate(false)}
                      className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Save Template
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Job Title & Client Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fq-job-title" className="block text-xs font-medium text-slate-700 mb-1">
                Job Description
              </label>
              <input
                id="fq-job-title"
                type="text"
                value={jobTitle}
                onChange={(e) => onChangeJobTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                placeholder="e.g. 3-Bed Standard Clean"
              />
            </div>
            <div>
              <label htmlFor="fq-client-name" className="block text-xs font-medium text-slate-700 mb-1">
                Client Name (optional)
              </label>
              <input
                id="fq-client-name"
                type="text"
                value={clientName}
                onChange={(e) => onChangeClientName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                placeholder="e.g. Sarah M. — Drumbo"
              />
            </div>
          </div>

          {/* Hours, Min Callout, Target Hourly */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="fq-hours" className="text-xs font-medium text-slate-700">
                  Estimated Hours
                </label>
                {minCalloutEnabled && calc.effectiveHours > estimatedHours && (
                  <span className="text-[11px] font-medium text-teal-800">
                    Billed at {calc.effectiveHours}h min
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeEstimatedHours(Math.max(0.5, round2(estimatedHours - 0.5)))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-[0.98]"
                  aria-label="Decrease hours by 0.5"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="fq-hours"
                  type="number"
                  min={0.25}
                  step={0.25}
                  value={estimatedHours}
                  onChange={(e) =>
                    onChangeEstimatedHours(Math.max(0.25, parseFloat(e.target.value) || 0.25))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onChangeEstimatedHours(round2(estimatedHours + 0.5))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-[0.98]"
                  aria-label="Increase hours by 0.5"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {trade.supportsMinCalloutToggle && (
                <label className="mt-2.5 inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={minCalloutEnabled}
                    onChange={(e) => onToggleMinCallout(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span className="text-xs text-slate-700">
                    Enforce {effectiveMinCalloutHours}-hour minimum call-out
                  </span>
                </label>
              )}
            </div>

            <div>
              <label htmlFor="fq-target-hourly" className="block text-xs font-medium text-slate-700 mb-1">
                Target Net Take-Home Pay (CAD / hr)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
                  $
                </span>
                <input
                  id="fq-target-hourly"
                  type="number"
                  min={15}
                  step={1}
                  value={targetNetHourly}
                  onChange={(e) =>
                    onChangeTargetNetHourly(Math.max(10, parseFloat(e.target.value) || 0))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-7 pr-12 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  / hr
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                After supplies, vehicle yardstick & tax set-aside
              </p>
            </div>
          </div>

          {/* Round-Trip KM, Vehicle Yardstick & Tax Set-Aside % */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="fq-km" className="block text-xs font-medium text-slate-700 mb-1">
                  Round-Trip Distance (km)
                </label>
                <input
                  id="fq-km"
                  type="number"
                  min={0}
                  step={1}
                  value={roundTripKm}
                  onChange={(e) =>
                    onChangeRoundTripKm(Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="fq-veh-rate" className="block text-xs font-medium text-slate-700 mb-1">
                  Vehicle Yardstick ($/km)
                </label>
                <input
                  id="fq-veh-rate"
                  type="number"
                  min={0}
                  step={0.01}
                  value={vehicleRatePerKm}
                  onChange={(e) =>
                    onChangeVehicleRatePerKm(Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="fq-tax-pct" className="block text-xs font-medium text-slate-700 mb-1">
                  Tax Set-Aside (%)
                </label>
                <input
                  id="fq-tax-pct"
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
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick-tap region routes */}
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1.5">
                <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Quick-fill {region.shortLabel} round trip:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {routesForRegion.map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => onChangeRoundTripKm(rt.roundTripKm)}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                      roundTripKm === rt.roundTripKm
                        ? 'border-teal-700 bg-teal-50 font-medium text-teal-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {rt.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Vehicle yardstick note: The 2026 prescribed limit ($0.73/km first 5,000 km; $0.67/km after) is used here strictly as an internal quoting estimate. On CRA Form T2125, sole proprietors deduct actual prorated motor-vehicle expenses using a business km log.
            </p>
          </div>
        </section>

        {/* Section 2: Job Supply Checklist */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Job Supply Checklist</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Items marked Need to buy add to job cost{' '}
                {isHstRegistered
                  ? '(pre-tax; 13% HST tracked as ITC)'
                  : '(incl. 13% Ontario HST)'}
                .
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddSupply((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add supply</span>
            </button>
          </div>

          {showAddSupply && (
            <form
              onSubmit={handleAddSupply}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newSupplyName}
                  onChange={(e) => setNewSupplyName(e.target.value)}
                  placeholder="Supply item name"
                  className="sm:col-span-2 min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  required
                />
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                    $
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={newSupplyCost}
                    onChange={(e) => setNewSupplyCost(e.target.value)}
                    placeholder="Cost"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-6 pr-3 font-mono text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                    required
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={newSupplyTaxable}
                    onChange={(e) => setNewSupplyTaxable(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>Subject to 13% Ontario HST</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSupply(false)}
                    className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save Supply
                  </button>
                </div>
              </div>
            </form>
          )}

          {supplies.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No supplies added yet. Tap Add supply if this job requires consumables.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {supplies.map((item) => {
                const needBuy = item.status === 'Need to buy';
                const itemOutOfPocket =
                  !isHstRegistered && item.taxableHST
                    ? round2(item.estimatedCostCAD * (1 + ONTARIO_HST_RATE))
                    : item.estimatedCostCAD;
                return (
                  <div
                    key={item.id}
                    className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900">{item.name}</div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        Est. {formatCAD(item.estimatedCostCAD)}
                        {item.taxableHST ? ' + 13% HST' : ' (no HST)'}
                        {needBuy && !isHstRegistered ? ` · ${formatCAD(itemOutOfPocket)} out of pocket` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSupplies((prev) =>
                              prev.map((s) =>
                                s.id === item.id ? { ...s, status: 'Have on hand' } : s
                              )
                            )
                          }
                          className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            !needBuy
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Have on hand
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeSupplies((prev) =>
                              prev.map((s) =>
                                s.id === item.id ? { ...s, status: 'Need to buy' } : s
                              )
                            )
                          }
                          className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            needBuy
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Need to buy
                        </button>
                      </div>

                      {needBuy && (
                        <button
                          type="button"
                          onClick={() => handleMarkSupplyBought(item)}
                          disabled={item.loggedToExpenses}
                          className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                            item.loggedToExpenses
                              ? 'bg-teal-50 text-teal-800 border border-teal-200'
                              : 'bg-teal-700 text-white hover:bg-teal-800'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {item.loggedToExpenses ? 'Logged to Expenses' : 'Mark bought → Log expense'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2b: Custom Line Items & Extras */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Custom Line Items & Extras</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Disposal fees, equipment rental, extra helper time, or travel surcharges added to this quote.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddLineItem((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Item</span>
            </button>
          </div>

          {showAddLineItem && (
            <form
              onSubmit={handleAddLineItem}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  placeholder="e.g. Dump disposal fee or trailer rental"
                  className="sm:col-span-2 min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  required
                />
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                    $
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={newItemAmount}
                    onChange={(e) => setNewItemAmount(e.target.value)}
                    placeholder="CAD"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-6 pr-3 font-mono text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                    required
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newItemTaxable}
                    onChange={(e) => setNewItemTaxable(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    Taxable (13% Ontario HST applies if HST-registered)
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddLineItem(false)}
                    className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save Item
                  </button>
                </div>
              </div>
            </form>
          )}

          {customLineItems.length === 0 ? (
            <p className="text-xs text-slate-500">
              No custom extras added yet. Use Add Item for one-off pass-through fees or custom charges.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {customLineItems.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.description}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.taxableHST ? 'Taxable (13% HST when registered)' : 'Non-taxable / no HST'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      +{formatCAD(item.amountCAD)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCustomLineItems((prev) => prev.filter((x) => x.id !== item.id))
                      }
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50"
                      aria-label={`Remove ${item.description}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Local Competitor Price Check */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Local Competitor Price Check</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {region.estimateLabel} · Scaled {region.multiplier}x for {region.shortLabel}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {!editingBenchmarks && (
                <button
                  type="button"
                  onClick={handleOpenBenchmarkEditor}
                  className="text-xs font-semibold text-teal-700 hover:underline min-h-[36px]"
                >
                  Edit benchmarks
                </button>
              )}
              {(benchmarkOverride || hasCustomHourly) && (
                <button
                  type="button"
                  onClick={onResetRegionDefaults}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset region defaults</span>
                </button>
              )}
            </div>
          </div>

          {scaledBenchmark.isPlaceholder && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                <strong>{scaledBenchmark.placeholderLabel || 'Sample placeholder — edit with local rates'}</strong>. Adjust low, typical, and high numbers to match operators near you.
              </span>
            </div>
          )}

          {editingBenchmarks ? (
            <form
              onSubmit={handleSaveBenchmarks}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
            >
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Low ({scaledBenchmark.unitLabel})
                  </label>
                  <input
                    type="number"
                    value={benchLowDraft}
                    onChange={(e) => setBenchLowDraft(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Typical ({scaledBenchmark.unitLabel})
                  </label>
                  <input
                    type="number"
                    value={benchTypicalDraft}
                    onChange={(e) => setBenchTypicalDraft(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    High ({scaledBenchmark.unitLabel})
                  </label>
                  <input
                    type="number"
                    value={benchHighDraft}
                    onChange={(e) => setBenchHighDraft(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm"
                    required
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBenchmarks(false)}
                  className="min-h-[36px] rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[36px] rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Save local range
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div>
                  <div className="text-[11px] text-slate-500">Low</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-slate-900 mt-0.5">
                    {formatCADWhole(scaledBenchmark.low)}
                  </div>
                  <div className="text-[10px] text-slate-500">{scaledBenchmark.unitLabel}</div>
                </div>
                <div className="border-x border-slate-200">
                  <div className="text-[11px] text-slate-500">Typical</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-teal-800 mt-0.5">
                    {formatCADWhole(scaledBenchmark.typical)}
                  </div>
                  <div className="text-[10px] text-slate-500">{scaledBenchmark.unitLabel}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">High</div>
                  <div className="font-mono text-sm font-bold tabular-nums text-slate-900 mt-0.5">
                    {formatCADWhole(scaledBenchmark.high)}
                  </div>
                  <div className="text-[10px] text-slate-500">{scaledBenchmark.unitLabel}</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  {competitorEval.flag === 'Under local low' && (
                    <TrendingDown className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
                  )}
                  {competitorEval.flag === 'In typical band' && (
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
                  )}
                  {competitorEval.flag === 'Above local high' && (
                    <TrendingUp className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`text-sm font-semibold ${
                      competitorEval.flag === 'Under local low'
                        ? 'text-red-700'
                        : competitorEval.flag === 'Above local high'
                        ? 'text-amber-800'
                        : 'text-teal-800'
                    }`}
                  >
                    {competitorEval.flag}
                  </span>
                </div>
                <p className="text-xs text-slate-600 font-mono tabular-nums">
                  Your {activeTier.label} quote: {formatCAD(competitorEval.comparableValue)}{' '}
                  {competitorEval.unitLabel}
                </p>
                {scaledBenchmark.secondaryNote && (
                  <p className="text-[11px] text-slate-500">
                    {scaledBenchmark.secondaryNote}
                    {scaledBenchmark.secondaryLow !== undefined &&
                    scaledBenchmark.secondaryTypical !== undefined &&
                    scaledBenchmark.secondaryHigh !== undefined
                      ? `: ${formatCADWhole(scaledBenchmark.secondaryLow)} / ${formatCADWhole(
                          scaledBenchmark.secondaryTypical
                        )} / ${formatCADWhole(scaledBenchmark.secondaryHigh)} ${
                          scaledBenchmark.secondaryUnitLabel || ''
                        }`
                      : ''}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Save real competing prices spotted locally */}
          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Real competing prices you spotted locally ({localSpotPrices.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAddCompetitor((v) => !v)}
                className="text-xs font-semibold text-slate-800 hover:text-teal-700 min-h-[36px]"
              >
                {showAddCompetitor ? 'Close' : '+ Log spotted price'}
              </button>
            </div>

            {showAddCompetitor && (
              <form
                onSubmit={handleSaveCompetitorSpot}
                className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3"
              >
                <input
                  type="text"
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Competitor / neighbourhood ad"
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  required
                />
                <input
                  type="number"
                  min={1}
                  step={0.01}
                  value={compPrice}
                  onChange={(e) => setCompPrice(e.target.value)}
                  placeholder={`Price CAD (${scaledBenchmark.unitLabel})`}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={compNotes}
                    onChange={(e) => setCompNotes(e.target.value)}
                    placeholder="Note (optional)"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white shrink-0"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {localSpotPrices.length > 0 && (
              <div className="mt-2 divide-y divide-slate-100">
                {localSpotPrices.map((cp) => (
                  <div
                    key={cp.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{cp.competitorName}</span>
                      {cp.notes && <span className="text-slate-500"> · {cp.notes}</span>}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatCADWhole(cp.priceCAD)} {cp.unitLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCompetitorPrice(cp.id)}
                        className="text-slate-400 hover:text-red-700 text-[11px]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Section 4: Job Tax-Deductible Checklist */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Job Tax-Deductible Checklist (CRA Form T2125)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isHstRegistered
                  ? 'HST-Registered mode: 13% HST paid on supplies is tracked separately as an Input Tax Credit (ITC) rather than inside your pre-tax expense deduction.'
                  : 'Small-supplier mode (not HST-registered): 13% HST paid on business supplies is included directly in your deductible business expense.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {trade.taxDeductiblePrompts.map((prompt) => (
              <div
                key={prompt.category}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1"
              >
                <div className="text-xs font-semibold text-slate-900">{prompt.category}</div>
                <div className="text-xs text-slate-700 leading-snug">{prompt.examples}</div>
                <div className="text-[11px] text-slate-500">{prompt.tip}</div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 pt-1">
            Estimate only — confirm rules with a tax preparer or CRA guidance; keep itemized receipts.
          </p>
        </section>
      </div>

      {/* RIGHT COLUMN: Dominant Visual Anchor — Live True Take-Home, Add-Ons, 3-Tier Builder & Actions */}
      <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
        {/* True Take-Home Readout */}
        <section className="rounded-2xl bg-slate-900 text-white p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-slate-300">
                {activeTier.label} Package · {calc.effectiveHours} hrs billed
              </div>
              <div className="mt-1 text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight text-white">
                {formatCAD(activeTier.clientTotal)}
              </div>
              <div className="mt-1 text-xs text-slate-300 font-mono tabular-nums">
                {isHstRegistered
                  ? `Includes ${formatCAD(activeTier.hstAmount)} Ontario HST (13%)`
                  : 'Client total (no HST charged)'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-teal-300">True Net Hourly</div>
              <div className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-teal-300">
                {formatCAD(activeTier.netHourly)}
              </div>
              <div className="text-[11px] text-slate-400">after costs & tax</div>
            </div>
          </div>

          {/* Transparent Dollar Breakdown */}
          <div className="border-t border-slate-800 pt-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-300">
              <span>Quote Subtotal (ex-HST)</span>
              <span className="font-mono tabular-nums font-medium text-white">
                {formatCAD(activeTier.preTaxTotal)}
              </span>
            </div>
            {customLineItems.length > 0 && (
              <div className="flex items-center justify-between text-slate-300">
                <span>
                  Includes Custom Extras ({customLineItems.length}{' '}
                  {customLineItems.length === 1 ? 'item' : 'items'})
                </span>
                <span className="font-mono tabular-nums text-teal-300">
                  {formatCAD(calc.customLineItemsTotalCAD)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-slate-300">
              <span>Supplies Needed ({supplies.filter((s) => s.status === 'Need to buy').length} items)</span>
              <span className="font-mono tabular-nums text-slate-200">
                − {formatCAD(calc.suppliesOutOfPocketCost)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>
                Vehicle Yardstick ({roundTripKm} km × ${vehicleRatePerKm.toFixed(2)})
              </span>
              <span className="font-mono tabular-nums text-slate-200">
                − {formatCAD(calc.vehicleYardstickCost)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Tax / CPP Set-Aside ({taxSetAsidePct}% of net profit)</span>
              <span className="font-mono tabular-nums text-slate-200">
                −{' '}
                {formatCAD(
                  round2(
                    Math.max(
                      0,
                      activeTier.preTaxTotal -
                        calc.suppliesOutOfPocketCost -
                        calc.vehicleYardstickCost
                    ) *
                      (taxSetAsidePct / 100)
                  )
                )}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-sm font-semibold text-teal-300">
              <span>True Take-Home Pay</span>
              <span className="font-mono tabular-nums">{formatCAD(activeTier.netTakeHome)}</span>
            </div>
          </div>
        </section>

        {/* Scope-Creep Add-On Chips + 3-Tier Quote Builder */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">One-Tap Scope-Creep Add-Ons</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap extras asked on-site so they never come out of your pocket.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 items-center">
              {allScopeAddons.map((addon) => {
                const active = selectedAddonIds.includes(addon.id);
                return (
                  <div key={addon.id} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => onToggleAddonId(addon.id)}
                      className={`min-h-[40px] inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors ${
                        addon.isCustom ? 'rounded-l-xl border-r-0' : 'rounded-xl'
                      } ${
                        active
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-white'
                      }`}
                    >
                      <span>{addon.label}</span>
                      <span className="font-mono tabular-nums">+{formatCADWhole(addon.priceCAD)}</span>
                    </button>
                    {addon.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomScopeChip(addon.id)}
                        className={`min-h-[40px] px-2 border rounded-r-xl flex items-center justify-center transition-colors ${
                          active
                            ? 'border-teal-700 bg-teal-800 text-teal-100 hover:text-white'
                            : 'border-slate-300 bg-slate-100 text-slate-500 hover:text-red-700'
                        }`}
                        aria-label={`Delete scope chip ${addon.label}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setShowAddScopeChip((v) => !v)}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-400 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Scope Chip</span>
              </button>
            </div>

            {showAddScopeChip && (
              <form
                onSubmit={handleSaveCustomScopeChip}
                className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newChipLabel}
                    onChange={(e) => setNewChipLabel(e.target.value)}
                    placeholder="Chip label e.g. Deck sweep"
                    className="col-span-2 min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    required
                  />
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                      +$
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={newChipPrice}
                      onChange={(e) => setNewChipPrice(e.target.value)}
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-7 pr-2 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                      required
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddScopeChip(false)}
                    className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[36px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save Chip
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 3-Tier Quote Builder (Editable Tiers) */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-sm font-bold text-slate-900">
                3-Tier Quote Builder (Editable)
              </h2>
              <span className="text-[11px] text-slate-500">Tap Edit on any tier</span>
            </div>
            <div className="space-y-2.5">
              {calc.tiers.map((tier) => {
                const selected = tier.key === activeTierKey;
                const isEditing = editingTierKey === tier.key;
                const override = tierOverrides[tier.key];
                const defaultCfg = DEFAULT_TIER_CONFIGS[tier.key];

                return (
                  <div
                    key={tier.key}
                    className={`rounded-xl border transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="p-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeActiveTierKey(tier.key)}
                        className="flex-1 text-left min-w-0 min-h-[44px]"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-slate-900">{tier.label}</span>
                          <span className="text-[11px] font-mono tabular-nums text-teal-800">
                            Net {formatCAD(tier.netHourly)}/hr
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            · {tier.isCustomPrice ? 'Custom price' : `${tier.multiplier.toFixed(2)}x`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{tier.summary}</p>
                      </button>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeActiveTierKey(tier.key)}
                          className="text-right"
                        >
                          <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                            {formatCAD(tier.clientTotal)}
                          </div>
                          {isHstRegistered && (
                            <div className="text-[10px] text-slate-500 font-mono">incl. HST</div>
                          )}
                        </button>
                        <div className="flex items-center gap-2">
                          {tier.isCustomPrice && (
                            <button
                              type="button"
                              onClick={() => onResetTierPrice(tier.key)}
                              className="text-[11px] font-medium text-amber-800 hover:underline min-h-[28px]"
                            >
                              Reset to formula
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTierKey((prev) => (prev === tier.key ? null : tier.key))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 min-h-[30px]"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>{isEditing ? 'Done' : 'Edit'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="border-t border-slate-200/80 bg-white/90 px-3 py-3 rounded-b-xl space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Tier Label
                            </label>
                            <input
                              type="text"
                              value={override?.label ?? defaultCfg.label}
                              onChange={(e) =>
                                onUpdateTierOverride(tier.key, { label: e.target.value })
                              }
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-teal-700 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Labour Multiplier ({defaultCfg.multiplier}x default)
                            </label>
                            <input
                              type="number"
                              min={0.25}
                              max={3}
                              step={0.05}
                              value={override?.multiplier ?? defaultCfg.multiplier}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!Number.isNaN(val) && val > 0) {
                                  onUpdateTierOverride(tier.key, {
                                    multiplier: val,
                                    lockedPriceCAD: undefined,
                                  });
                                }
                              }}
                              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            What&apos;s Included (short line)
                          </label>
                          <input
                            type="text"
                            value={override?.summary ?? defaultCfg.summary}
                            onChange={(e) =>
                              onUpdateTierOverride(tier.key, { summary: e.target.value })
                            }
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Exact Price Override (CAD ex-HST)
                            </label>
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                                $
                              </span>
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={
                                  override?.lockedPriceCAD !== undefined
                                    ? override.lockedPriceCAD
                                    : tier.preTaxTotal
                                }
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  if (raw === '') {
                                    onResetTierPrice(tier.key);
                                    return;
                                  }
                                  const val = parseFloat(raw);
                                  if (!Number.isNaN(val) && val >= 0) {
                                    onUpdateTierOverride(tier.key, {
                                      lockedPriceCAD: round2(val),
                                    });
                                    onChangeActiveTierKey(tier.key);
                                  }
                                }}
                                className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white pl-6 pr-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px]">
                            <span className="text-slate-500 font-mono">
                              Formula: {formatCAD(tier.formulaPreTaxTotal)}
                            </span>
                            {tier.isCustomPrice && (
                              <button
                                type="button"
                                onClick={() => onResetTierPrice(tier.key)}
                                className="min-h-[34px] rounded-lg border border-amber-300 bg-amber-50 px-2.5 font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                Reset to formula
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label htmlFor="fq-quote-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Quote Notes (optional)
            </label>
            <input
              id="fq-quote-notes"
              type="text"
              value={notes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder="e.g. Client provides driveway access; e-Transfer due on completion"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>

          {/* Share, Print & Save Actions */}
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopySmsQuote}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.99] transition"
              >
                <Copy className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span className="truncate">Copy SMS / WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPrintPreview({
                    docType: 'QUOTE',
                    refCode: nextRefCodePreview,
                    dateLabel: new Date().toISOString().slice(0, 10),
                    regionLabel: region.label,
                    tradeLabel: trade.label,
                    businessProfile,
                    clientName,
                    jobTitle,
                    tierLabel: activeTier.label,
                    tierSummary: activeTier.summary,
                    hoursBilled: calc.effectiveHours,
                    addonsSummary:
                      activeTierKey === 'basic'
                        ? []
                        : selectedAddons.map((a) => `${a.label} (+$${a.priceCAD})`),
                    customLineItems: customLineItems.length > 0 ? [...customLineItems] : undefined,
                    notes,
                    preTaxSubtotal: activeTier.preTaxTotal,
                    hstCharged: activeTier.hstAmount,
                    hstRegistered: isHstRegistered,
                    clientTotal: activeTier.clientTotal,
                    interacEmail,
                    acceptedPaymentMethods: getEnabledBusinessMethods(
                      normalizeBusinessProfile(businessProfile, interacEmail)
                    ),
                  })
                }
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 active:scale-[0.99] transition"
              >
                <Printer className="h-4 w-4 text-slate-700 shrink-0" aria-hidden="true" />
                <span>Printable View</span>
              </button>
            </div>

            {atPreviewLimit ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
                <div>
                  Free preview allows up to 3 active unpaid quotes/invoices. Unlock unlimited quotes in Tax Radar (demo toggle available).
                </div>
                <button
                  type="button"
                  onClick={onOpenTaxRadar}
                  className="inline-flex min-h-[36px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Open Tax Radar & Preview Toggle
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSaveToInvoices}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 active:scale-[0.99] transition"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Save Quote to Invoices ({nextRefCodePreview})</span>
              </button>
            )}

            {copyFeedback && (
              <div className="text-xs font-medium text-teal-800 text-center">{copyFeedback}</div>
            )}
            {saveFeedback && (
              <div
                className={`text-xs font-medium text-center ${
                  saveFeedback.ok ? 'text-teal-800' : 'text-red-700'
                }`}
              >
                {saveFeedback.message}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
