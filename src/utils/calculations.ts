import {
  ActiveSupplyItem,
  BenchmarkRange,
  BusinessPaymentMethods,
  BusinessProfile,
  CustomLineItem,
  DueDatePreset,
  EditedBenchmarkOverride,
  ExpenseEntry,
  InvoiceLineItem,
  InvoiceStatus,
  LoggedTrip,
  PaymentMethod,
  QuoteTierKey,
  QuoteTierOption,
  RegionConfig,
  SavedQuoteInvoice,
  T2125Category,
  TierOverride,
  TradePreset,
} from '../types';

export const ONTARIO_HST_RATE = 0.13;
export const DEFAULT_VEHICLE_YARDSTICK_PER_KM = 0.73;
export const SMALL_SUPPLIER_THRESHOLD_CAD = 30000;
export const THRESHOLD_AMBER_CAD = 22500;
export const THRESHOLD_RED_CAD = 27500;

export function formatCAD(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatCADWhole(value: number): string {
  return formatCAD(Math.round(value), 0);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getScaledBenchmark(
  trade: TradePreset,
  region: RegionConfig,
  override?: EditedBenchmarkOverride
): BenchmarkRange {
  const base = trade.baseBenchmark;
  const mult = region.multiplier;

  const low = override ? override.low : Math.round(base.low * mult);
  const typical = override ? override.typical : Math.round(base.typical * mult);
  const high = override ? override.high : Math.round(base.high * mult);

  return {
    ...base,
    low,
    typical,
    high,
    secondaryLow:
      base.secondaryLow !== undefined ? Math.round(base.secondaryLow * mult) : undefined,
    secondaryTypical:
      base.secondaryTypical !== undefined ? Math.round(base.secondaryTypical * mult) : undefined,
    secondaryHigh:
      base.secondaryHigh !== undefined ? Math.round(base.secondaryHigh * mult) : undefined,
  };
}

export function getSuggestedHourlyForRegion(trade: TradePreset, region: RegionConfig): number {
  return Math.round(trade.suggestedTargetHourlyCAD * region.multiplier);
}

export interface QuoteCalculationInput {
  estimatedHours: number;
  minCalloutEnabled: boolean;
  minCalloutHours: number;
  targetNetHourly: number;
  roundTripKm: number;
  vehicleRatePerKm: number;
  taxSetAsidePct: number;
  supplies: ActiveSupplyItem[];
  selectedAddonTotalCAD: number;
  customLineItems?: CustomLineItem[];
  tierOverrides?: Partial<Record<QuoteTierKey, TierOverride>>;
  isHstRegistered: boolean;
}

export interface QuoteCalculationResult {
  effectiveHours: number;
  suppliesPreTax: number;
  suppliesHst: number;
  suppliesOutOfPocketCost: number;
  vehicleYardstickCost: number;
  customLineItemsTotalCAD: number;
  customLineItemsTaxableCAD: number;
  targetNetTakeHome: number;
  standardPreTaxQuote: number;
  tiers: QuoteTierOption[];
}

export const DEFAULT_TIER_CONFIGS: Record<
  QuoteTierKey,
  { label: string; summary: string; multiplier: number; includeAddons: boolean }
> = {
  basic: {
    label: 'Basic',
    summary: 'Core essentials only — streamlined scope, excludes optional add-ons',
    multiplier: 0.85,
    includeAddons: false,
  },
  standard: {
    label: 'Standard',
    summary: 'Full requested job + selected add-ons at your target take-home rate',
    multiplier: 1.0,
    includeAddons: true,
  },
  thorough: {
    label: 'Thorough',
    summary: 'Priority detail finish, extra care margin & selected add-ons',
    multiplier: 1.25,
    includeAddons: true,
  },
};

export function calculateQuote(input: QuoteCalculationInput): QuoteCalculationResult {
  const rawHours = Math.max(0.25, input.estimatedHours);
  const effectiveHours = input.minCalloutEnabled
    ? Math.max(rawHours, input.minCalloutHours)
    : rawHours;

  const needToBuy = input.supplies.filter((s) => s.status === 'Need to buy');
  const suppliesPreTax = round2(
    needToBuy.reduce((sum, item) => sum + Math.max(0, item.estimatedCostCAD), 0)
  );
  const suppliesHst = round2(
    needToBuy.reduce(
      (sum, item) => sum + (item.taxableHST ? Math.max(0, item.estimatedCostCAD) * ONTARIO_HST_RATE : 0),
      0
    )
  );
  // If NOT HST-registered, 13% HST paid on supplies is part of the worker's real material cost.
  // If HST-registered, HST paid on supplies is tracked as an Input Tax Credit (ITC).
  const suppliesOutOfPocketCost = input.isHstRegistered
    ? suppliesPreTax
    : round2(suppliesPreTax + suppliesHst);

  const vehicleYardstickCost = round2(Math.max(0, input.roundTripKm) * Math.max(0, input.vehicleRatePerKm));
  const taxRate = Math.min(0.65, Math.max(0, input.taxSetAsidePct) / 100);

  const customItems = input.customLineItems || [];
  const customLineItemsTotalCAD = round2(
    customItems.reduce((sum, item) => sum + Math.max(0, item.amountCAD), 0)
  );
  const customLineItemsTaxableCAD = round2(
    customItems.reduce(
      (sum, item) => sum + (item.taxableHST ? Math.max(0, item.amountCAD) : 0),
      0
    )
  );

  const targetNetTakeHome = round2(effectiveHours * Math.max(0, input.targetNetHourly));
  const neededProfitBeforeTax = taxRate < 1 ? targetNetTakeHome / (1 - taxRate) : targetNetTakeHome;

  // Standard quote covers materials, vehicle yardstick, tax set-aside, target net labour, plus chosen add-ons & custom items
  const baseLabourAndCosts = suppliesOutOfPocketCost + vehicleYardstickCost + neededProfitBeforeTax;
  const standardPreTaxQuote = round2(
    baseLabourAndCosts + Math.max(0, input.selectedAddonTotalCAD) + customLineItemsTotalCAD
  );

  const buildTier = (key: QuoteTierKey): QuoteTierOption => {
    const base = DEFAULT_TIER_CONFIGS[key];
    const override = input.tierOverrides?.[key];

    const label = override?.label?.trim() ? override.label : base.label;
    const summary = override?.summary?.trim() ? override.summary : base.summary;
    const multiplier =
      override?.multiplier !== undefined && Number.isFinite(override.multiplier)
        ? Math.max(0.1, override.multiplier)
        : base.multiplier;

    const baseServicePreTax = round2(
      suppliesOutOfPocketCost +
        vehicleYardstickCost +
        neededProfitBeforeTax * multiplier +
        (base.includeAddons ? Math.max(0, input.selectedAddonTotalCAD) : 0)
    );
    const formulaPreTaxTotal = round2(baseServicePreTax + customLineItemsTotalCAD);

    const isCustomPrice =
      override?.lockedPriceCAD !== undefined &&
      Number.isFinite(override.lockedPriceCAD) &&
      override.lockedPriceCAD >= 0;

    const preTax = isCustomPrice ? round2(override!.lockedPriceCAD!) : formulaPreTaxTotal;

    let hstAmount = 0;
    if (input.isHstRegistered) {
      if (isCustomPrice) {
        // When user locks a custom total pre-tax price, apply 13% HST across the custom quote
        hstAmount = round2(preTax * ONTARIO_HST_RATE);
      } else {
        hstAmount = round2((baseServicePreTax + customLineItemsTaxableCAD) * ONTARIO_HST_RATE);
      }
    }

    const clientTotal = round2(preTax + hstAmount);
    const profitBeforeTax = Math.max(0, preTax - suppliesOutOfPocketCost - vehicleYardstickCost);
    const taxSetAside = round2(profitBeforeTax * taxRate);
    const netTakeHome = round2(preTax - suppliesOutOfPocketCost - vehicleYardstickCost - taxSetAside);
    const netHourly = effectiveHours > 0 ? round2(netTakeHome / effectiveHours) : 0;

    return {
      key,
      label,
      summary,
      multiplier,
      isCustomPrice,
      formulaPreTaxTotal,
      preTaxTotal: preTax,
      hstAmount,
      clientTotal,
      netTakeHome,
      netHourly,
    };
  };

  const tiers: QuoteTierOption[] = [
    buildTier('basic'),
    buildTier('standard'),
    buildTier('thorough'),
  ];

  return {
    effectiveHours,
    suppliesPreTax,
    suppliesHst,
    suppliesOutOfPocketCost,
    vehicleYardstickCost,
    customLineItemsTotalCAD,
    customLineItemsTaxableCAD,
    targetNetTakeHome,
    standardPreTaxQuote,
    tiers,
  };
}

export type CompetitorFlag = 'Under local low' | 'In typical band' | 'Above local high';

export function evaluateCompetitorPosition(
  preTaxQuote: number,
  effectiveHours: number,
  benchmark: BenchmarkRange
): {
  comparableValue: number;
  unitLabel: string;
  flag: CompetitorFlag;
} {
  const comparableValue =
    benchmark.unit === 'per_hr'
      ? effectiveHours > 0
        ? round2(preTaxQuote / effectiveHours)
        : preTaxQuote
      : round2(preTaxQuote);

  let flag: CompetitorFlag = 'In typical band';
  if (comparableValue < benchmark.low) {
    flag = 'Under local low';
  } else if (comparableValue > benchmark.high) {
    flag = 'Above local high';
  }

  return {
    comparableValue,
    unitLabel: benchmark.unitLabel,
    flag,
  };
}

export function getNextRefCode(items: SavedQuoteInvoice[], year = 2026): string {
  const prefix = `FQ-${year}-`;
  let maxNum = 0;
  for (const item of items) {
    if (item.refCode.startsWith(prefix)) {
      const parsed = parseInt(item.refCode.slice(prefix.length), 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export interface TaxRadarSummary {
  paidRevenueExHst: number;
  hstCollected: number;
  totalDeductibleExpensesPreTax: number;
  totalExpensesWithHst: number;
  hstPaidOnReceipts: number;
  netHstOwing: number;
  netBusinessProfit: number;
  suggestedTaxSetAside: number;
  safeToSpend: number;
  rolling4QuarterRevenue: number;
  thresholdPct: number;
  thresholdState: 'normal' | 'amber' | 'red';
  totalBusinessKm: number;
  categoryTotals: Record<T2125Category, { count: number; preTax: number; hstPaid: number; totalOutOfPocket: number }>;
}

const CATEGORIES: T2125Category[] = [
  'Supplies',
  'Motor vehicle expenses',
  'Small tools & safety gear',
  'Advertising & admin',
];

export function computeDueDateISO(issueDateISO: string, preset: DueDatePreset, customDueISO?: string): string {
  if (preset === 'custom' && customDueISO) return customDueISO;
  const base = new Date(`${issueDateISO}T12:00:00`);
  if (Number.isNaN(base.getTime())) return issueDateISO;
  const days = preset === 'net7' ? 7 : preset === 'net14' ? 14 : 0;
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function getInvoiceLineItems(inv: SavedQuoteInvoice): InvoiceLineItem[] {
  if (inv.lineItems && inv.lineItems.length > 0) {
    return inv.lineItems;
  }
  const customItems = inv.customLineItems || [];
  const customSum = round2(customItems.reduce((s, item) => s + item.amountCAD, 0));
  const baseAmount = round2(Math.max(0, inv.preTaxSubtotal - customSum));
  const items: InvoiceLineItem[] = [
    {
      id: `${inv.id}_base`,
      description: `${inv.jobTitle} (${inv.tierLabel})`,
      quantity: 1,
      unitPriceCAD: baseAmount,
      taxableHST: true,
    },
  ];
  for (const c of customItems) {
    items.push({
      id: c.id,
      description: c.description,
      quantity: 1,
      unitPriceCAD: c.amountCAD,
      taxableHST: c.taxableHST,
    });
  }
  return items;
}

export function getInvoicePaymentSummary(inv: SavedQuoteInvoice): {
  amountPaid: number;
  remainingBalance: number;
  paidFraction: number;
  computedStatus: InvoiceStatus;
  dueDateISO: string;
  issueDateISO: string;
} {
  const issueDateISO = inv.issueDateISO || inv.createdAtISO.slice(0, 10);
  const dueDateISO =
    inv.dueDateISO ||
    computeDueDateISO(issueDateISO, inv.dueDatePreset || 'receipt');

  const payments = inv.payments;
  const rawPaid =
    payments && payments.length > 0
      ? round2(payments.reduce((s, p) => s + Math.max(0, p.amountCAD), 0))
      : inv.status === 'paid' && !payments
      ? inv.clientTotal
      : 0;

  const amountPaid = round2(Math.min(inv.clientTotal, rawPaid));
  const remainingBalance = round2(Math.max(0, inv.clientTotal - amountPaid));
  const paidFraction =
    inv.clientTotal > 0
      ? Math.min(1, amountPaid / inv.clientTotal)
      : inv.status === 'paid'
      ? 1
      : 0;

  const todayISO = new Date().toISOString().slice(0, 10);
  let computedStatus: InvoiceStatus = 'draft';
  if (inv.clientTotal > 0 && remainingBalance <= 0.005) {
    computedStatus = 'paid';
  } else if (inv.status === 'paid' && !payments) {
    computedStatus = 'paid';
  } else if (remainingBalance > 0.005 && dueDateISO < todayISO) {
    computedStatus = 'overdue';
  } else if (amountPaid > 0) {
    computedStatus = 'deposit_paid';
  } else if (inv.status === 'sent') {
    computedStatus = 'sent';
  } else {
    computedStatus = 'draft';
  }

  return {
    amountPaid,
    remainingBalance,
    paidFraction,
    computedStatus,
    dueDateISO,
    issueDateISO,
  };
}

export function recalculateInvoiceFinancials(params: {
  lineItems: InvoiceLineItem[];
  discountType: 'flat' | 'percent';
  discountValue: number;
  hstRegistered: boolean;
  suppliesCost: number;
  vehicleYardstickCost: number;
  taxSetAsidePct: number;
}): {
  grossSubtotal: number;
  discountAmount: number;
  preTaxSubtotal: number;
  hstCharged: number;
  clientTotal: number;
  estimatedTaxSetAside: number;
  estimatedNetTakeHome: number;
} {
  const grossSubtotal = round2(
    params.lineItems.reduce(
      (s, item) => s + Math.max(0, item.quantity) * Math.max(0, item.unitPriceCAD),
      0
    )
  );
  const taxableGross = round2(
    params.lineItems.reduce(
      (s, item) =>
        s +
        (item.taxableHST
          ? Math.max(0, item.quantity) * Math.max(0, item.unitPriceCAD)
          : 0),
      0
    )
  );

  const safeDiscountVal = Math.max(0, params.discountValue);
  const discountAmount =
    params.discountType === 'percent'
      ? round2((grossSubtotal * Math.min(100, safeDiscountVal)) / 100)
      : round2(Math.min(grossSubtotal, safeDiscountVal));

  const preTaxSubtotal = round2(Math.max(0, grossSubtotal - discountAmount));

  let hstCharged = 0;
  if (params.hstRegistered && preTaxSubtotal > 0 && grossSubtotal > 0) {
    const taxableAfterDiscount = taxableGross * (preTaxSubtotal / grossSubtotal);
    hstCharged = round2(taxableAfterDiscount * ONTARIO_HST_RATE);
  }

  const clientTotal = round2(preTaxSubtotal + hstCharged);
  const profitBeforeTax = Math.max(
    0,
    preTaxSubtotal - params.suppliesCost - params.vehicleYardstickCost
  );
  const taxRate = Math.min(0.65, Math.max(0, params.taxSetAsidePct) / 100);
  const estimatedTaxSetAside = round2(profitBeforeTax * taxRate);
  const estimatedNetTakeHome = round2(
    preTaxSubtotal -
      params.suppliesCost -
      params.vehicleYardstickCost -
      estimatedTaxSetAside
  );

  return {
    grossSubtotal,
    discountAmount,
    preTaxSubtotal,
    hstCharged,
    clientTotal,
    estimatedTaxSetAside,
    estimatedNetTakeHome,
  };
}

export function computeTaxRadar(
  invoices: SavedQuoteInvoice[],
  expenses: ExpenseEntry[],
  trips: LoggedTrip[],
  taxSetAsidePct: number,
  isHstRegistered: boolean,
  prior4QuarterRevenueCAD = 0
): TaxRadarSummary {
  // Feed ONLY paid amounts (including partial deposits) into Tax Radar
  const invoicePayments = invoices.map((inv) => {
    const { paidFraction, amountPaid } = getInvoicePaymentSummary(inv);
    const paidExHst = round2(inv.preTaxSubtotal * paidFraction);
    const paidHst = round2(inv.hstCharged * paidFraction);
    const latestPaymentDate =
      inv.payments && inv.payments.length > 0
        ? inv.payments[inv.payments.length - 1].dateISO
        : inv.paidAtISO || inv.createdAtISO;
    return { inv, paidFraction, amountPaid, paidExHst, paidHst, latestPaymentDate };
  });

  const paidRevenueExHst = round2(
    invoicePayments.reduce((s, item) => s + item.paidExHst, 0)
  );
  const hstCollected = round2(
    invoicePayments.reduce((s, item) => s + item.paidHst, 0)
  );

  const categoryTotals: Record<
    T2125Category,
    { count: number; preTax: number; hstPaid: number; totalOutOfPocket: number }
  > = {
    Supplies: { count: 0, preTax: 0, hstPaid: 0, totalOutOfPocket: 0 },
    'Motor vehicle expenses': { count: 0, preTax: 0, hstPaid: 0, totalOutOfPocket: 0 },
    'Small tools & safety gear': { count: 0, preTax: 0, hstPaid: 0, totalOutOfPocket: 0 },
    'Advertising & admin': { count: 0, preTax: 0, hstPaid: 0, totalOutOfPocket: 0 },
  };

  let totalDeductibleExpensesPreTax = 0;
  let totalExpensesWithHst = 0;
  let hstPaidOnReceipts = 0;

  for (const exp of expenses) {
    const cat = CATEGORIES.includes(exp.category) ? exp.category : 'Supplies';
    const pre = Math.max(0, exp.preTaxAmount);
    const hst = Math.max(0, exp.hstPaid);
    totalDeductibleExpensesPreTax += pre;
    hstPaidOnReceipts += hst;
    totalExpensesWithHst += pre + hst;

    categoryTotals[cat].count += 1;
    categoryTotals[cat].preTax = round2(categoryTotals[cat].preTax + pre);
    categoryTotals[cat].hstPaid = round2(categoryTotals[cat].hstPaid + hst);
    categoryTotals[cat].totalOutOfPocket = round2(categoryTotals[cat].totalOutOfPocket + pre + hst);
  }

  totalDeductibleExpensesPreTax = round2(totalDeductibleExpensesPreTax);
  hstPaidOnReceipts = round2(hstPaidOnReceipts);
  totalExpensesWithHst = round2(totalExpensesWithHst);

  // Non-HST-registered sole props deduct the full receipt amount including HST;
  // HST-registered businesses deduct pre-tax expenses and remit (HST Collected - HST Paid).
  const deductibleExpensesForIncomeTax = isHstRegistered
    ? totalDeductibleExpensesPreTax
    : totalExpensesWithHst;

  const netBusinessProfit = round2(Math.max(0, paidRevenueExHst - deductibleExpensesForIncomeTax));
  const suggestedTaxSetAside = round2(netBusinessProfit * (Math.max(0, taxSetAsidePct) / 100));
  const netHstOwing = round2(hstCollected - hstPaidOnReceipts);
  const safeToSpend = round2(Math.max(0, netBusinessProfit - suggestedTaxSetAside));

  // Rolling 4 quarters = paid amounts within 365 days + any prior 4-quarter baseline entered
  const now = Date.now();
  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  const recentPaidRevenue = invoicePayments
    .filter((item) => {
      if (item.paidExHst <= 0) return false;
      const ts = new Date(item.latestPaymentDate).getTime();
      return Number.isNaN(ts) || now - ts <= oneYearMs;
    })
    .reduce((s, item) => s + item.paidExHst, 0);

  const rolling4QuarterRevenue = round2(recentPaidRevenue + Math.max(0, prior4QuarterRevenueCAD));
  const thresholdPct = Math.min(100, Math.round((rolling4QuarterRevenue / SMALL_SUPPLIER_THRESHOLD_CAD) * 100));

  let thresholdState: 'normal' | 'amber' | 'red' = 'normal';
  if (rolling4QuarterRevenue >= THRESHOLD_RED_CAD) {
    thresholdState = 'red';
  } else if (rolling4QuarterRevenue >= THRESHOLD_AMBER_CAD) {
    thresholdState = 'amber';
  }

  const totalBusinessKm = round2(
    trips.reduce((s, t) => s + Math.max(0, t.roundTripKm), 0)
  );

  return {
    paidRevenueExHst,
    hstCollected,
    totalDeductibleExpensesPreTax,
    totalExpensesWithHst,
    hstPaidOnReceipts,
    netHstOwing,
    netBusinessProfit,
    suggestedTaxSetAside,
    safeToSpend,
    rolling4QuarterRevenue,
    thresholdPct,
    thresholdState,
    totalBusinessKm,
    categoryTotals,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildT2125Csv(
  summary: TaxRadarSummary,
  expenses: ExpenseEntry[],
  trips: LoggedTrip[],
  isHstRegistered: boolean
): string {
  const lines: string[] = [];
  lines.push('FairQuote ON — CRA Form T2125 & Ontario HST Summary');
  lines.push(`HST Registration Status,${isHstRegistered ? 'HST Registered (13%)' : 'Small Supplier (Under $30,000 / Not Registered)'}`);
  lines.push(`Paid Revenue (Ex-HST),${summary.paidRevenueExHst.toFixed(2)}`);
  lines.push(`HST Collected on Invoices,${summary.hstCollected.toFixed(2)}`);
  lines.push(`HST Paid on Receipts,${summary.hstPaidOnReceipts.toFixed(2)}`);
  lines.push(`Net HST Owing / (Refund),${summary.netHstOwing.toFixed(2)}`);
  lines.push(`Total Business Kilometres Logged,${summary.totalBusinessKm.toFixed(1)}`);
  lines.push('');

  lines.push('SUMMARY BY CRA FORM T2125 CATEGORY');
  lines.push('T2125 Category,Receipt Count,Pre-Tax CAD,HST Paid CAD,Total CAD');
  for (const cat of CATEGORIES) {
    const c = summary.categoryTotals[cat];
    lines.push(
      [
        escapeCsvCell(cat),
        c.count,
        c.preTax.toFixed(2),
        c.hstPaid.toFixed(2),
        c.totalOutOfPocket.toFixed(2),
      ].join(',')
    );
  }
  lines.push('');

  lines.push('ITEMIZED RECEIPTS (GROUPED BY T2125 CATEGORY)');
  lines.push('T2125 Category,Date,Vendor,Description,Linked Job Ref,Pre-Tax CAD,HST Paid CAD,Total CAD');
  for (const cat of CATEGORIES) {
    const catExpenses = expenses
      .filter((e) => e.category === cat)
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    for (const exp of catExpenses) {
      lines.push(
        [
          escapeCsvCell(exp.category),
          escapeCsvCell(exp.dateISO),
          escapeCsvCell(exp.vendor),
          escapeCsvCell(exp.description),
          escapeCsvCell(exp.linkedJobRef || ''),
          exp.preTaxAmount.toFixed(2),
          exp.hstPaid.toFixed(2),
          (exp.preTaxAmount + exp.hstPaid).toFixed(2),
        ].join(',')
      );
    }
  }
  lines.push('');

  lines.push('LOGGED BUSINESS ROUND-TRIP ROUTES');
  lines.push('Date,Route Description,Round-Trip KM,Linked Job Ref');
  for (const trip of trips) {
    lines.push(
      [
        escapeCsvCell(trip.dateISO),
        escapeCsvCell(trip.routeLabel),
        trip.roundTripKm.toFixed(1),
        escapeCsvCell(trip.linkedJobRef || ''),
      ].join(',')
    );
  }

  return lines.join('\n');
}

export const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'Interac e-Transfer',
  'PayPal',
  'Cash',
  'Cheque',
  'Other',
];

export const PAYMENT_METHOD_SHORT_LABELS: Record<PaymentMethod, string> = {
  'Interac e-Transfer': 'e-Transfer',
  PayPal: 'PayPal',
  Cash: 'Cash',
  Cheque: 'Cheque',
  Other: 'Other',
};

export function getDefaultPaymentMethods(legacyInteracEmail = ''): BusinessPaymentMethods {
  return {
    interac: { enabled: true, email: legacyInteracEmail },
    paypal: { enabled: false, handle: '' },
    cash: { enabled: false, note: 'Exact cash accepted on completion' },
    cheque: { enabled: false, payableTo: '' },
    other: { enabled: false, label: 'Debit / Bank Draft', instructions: '' },
  };
}

export function normalizeBusinessProfile(
  profile?: Partial<BusinessProfile>,
  legacyInteracEmail = ''
): BusinessProfile {
  const interacFallback = profile?.interacEmail ?? legacyInteracEmail ?? '';
  const defaults = getDefaultPaymentMethods(interacFallback);
  const pm = profile?.paymentMethods;
  const paymentMethods: BusinessPaymentMethods = {
    interac: {
      enabled: pm?.interac?.enabled ?? true,
      email: pm?.interac?.email ?? interacFallback,
    },
    paypal: {
      enabled: pm?.paypal?.enabled ?? defaults.paypal.enabled,
      handle: pm?.paypal?.handle ?? defaults.paypal.handle,
    },
    cash: {
      enabled: pm?.cash?.enabled ?? defaults.cash.enabled,
      note: pm?.cash?.note ?? defaults.cash.note,
    },
    cheque: {
      enabled: pm?.cheque?.enabled ?? defaults.cheque.enabled,
      payableTo: pm?.cheque?.payableTo ?? defaults.cheque.payableTo,
    },
    other: {
      enabled: pm?.other?.enabled ?? defaults.other.enabled,
      label: pm?.other?.label ?? defaults.other.label,
      instructions: pm?.other?.instructions ?? defaults.other.instructions,
    },
  };

  return {
    businessName: profile?.businessName ?? '',
    phone: profile?.phone ?? '',
    townRegion: profile?.townRegion ?? '',
    interacEmail: paymentMethods.interac.email,
    hstNumber: profile?.hstNumber ?? '',
    defaultPaymentNote:
      profile?.defaultPaymentNote ?? 'Due upon completion',
    paymentMethods,
  };
}

export function getEnabledBusinessMethods(profile: BusinessProfile): PaymentMethod[] {
  const pm = normalizeBusinessProfile(profile).paymentMethods!;
  const enabled: PaymentMethod[] = [];
  if (pm.interac.enabled) enabled.push('Interac e-Transfer');
  if (pm.paypal.enabled) enabled.push('PayPal');
  if (pm.cash.enabled) enabled.push('Cash');
  if (pm.cheque.enabled) enabled.push('Cheque');
  if (pm.other.enabled) enabled.push('Other');
  return enabled;
}

export function getInvoiceEnabledMethods(
  inv: Pick<SavedQuoteInvoice, 'acceptedPaymentMethods'>,
  profile: BusinessProfile
): PaymentMethod[] {
  if (inv.acceptedPaymentMethods !== undefined) {
    return inv.acceptedPaymentMethods;
  }
  return getEnabledBusinessMethods(profile);
}

export function formatPaymentMethodDetail(
  method: PaymentMethod,
  profile: BusinessProfile,
  refCode: string
): { title: string; detail: string; shortLine: string } {
  const norm = normalizeBusinessProfile(profile);
  const pm = norm.paymentMethods!;
  switch (method) {
    case 'Interac e-Transfer': {
      const email = pm.interac.email.trim() || 'your-email@example.ca';
      return {
        title: 'Interac e-Transfer',
        detail: `Send to ${email} · include ${refCode} in the transfer message`,
        shortLine: `Interac e-Transfer: ${email} (ref ${refCode})`,
      };
    }
    case 'PayPal': {
      const handle = pm.paypal.handle.trim() || 'PayPal handle provided on request';
      return {
        title: 'PayPal',
        detail: `${handle} · include ${refCode} in the note`,
        shortLine: `PayPal: ${handle} (ref ${refCode})`,
      };
    }
    case 'Cash': {
      const note = pm.cash.note.trim() || 'Exact cash accepted on completion';
      return {
        title: 'Cash',
        detail: note,
        shortLine: `Cash: ${note}`,
      };
    }
    case 'Cheque': {
      const payableTo =
        pm.cheque.payableTo.trim() ||
        norm.businessName.trim() ||
        'Payable name provided on request';
      return {
        title: 'Cheque',
        detail: `Payable to ${payableTo} · memo ${refCode}`,
        shortLine: `Cheque payable to: ${payableTo} (memo ${refCode})`,
      };
    }
    case 'Other': {
      const label = pm.other.label.trim() || 'Other Payment';
      const instructions =
        pm.other.instructions.trim() || 'Instructions provided upon confirmation';
      return {
        title: label,
        detail: `${instructions} · ref ${refCode}`,
        shortLine: `${label}: ${instructions} (ref ${refCode})`,
      };
    }
  }
}
