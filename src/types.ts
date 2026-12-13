export type RegionId = 'rural_small_town' | 'mid_size_city' | 'gta_ottawa';

export type TradeId =
  | 'house_cleaning'
  | 'lawn_snow'
  | 'handyperson'
  | 'mobile_auto'
  | 'pet_care'
  | 'custom_trade';

export type T2125Category =
  | 'Supplies'
  | 'Motor vehicle expenses'
  | 'Small tools & safety gear'
  | 'Advertising & admin';

export type SupplyStatus = 'Have on hand' | 'Need to buy';

export type QuoteTierKey = 'basic' | 'standard' | 'thorough';

export interface StarterRoute {
  id: string;
  label: string;
  roundTripKm: number;
  isCustom?: boolean;
}

export interface RegionConfig {
  id: RegionId;
  label: string;
  shortLabel: string;
  multiplier: number;
  hstRate: number;
  estimateLabel: string;
  defaultRoundTripKm: number;
  starterRoutes: StarterRoute[];
}

export interface JobTemplate {
  id: string;
  name: string;
  defaultHours: number;
  minCalloutHours?: number;
  defaultRoundTripKm?: number;
  description: string;
  isCustom?: boolean;
}

export interface SupplyChecklistItem {
  id: string;
  name: string;
  estimatedCostCAD: number;
  taxableHST: boolean;
  defaultStatus: SupplyStatus;
}

export interface ActiveSupplyItem extends SupplyChecklistItem {
  status: SupplyStatus;
  loggedToExpenses?: boolean;
}

export interface ScopeAddonChip {
  id: string;
  label: string;
  priceCAD: number;
  isCustom?: boolean;
}

export interface CustomLineItem {
  id: string;
  description: string;
  amountCAD: number;
  taxableHST: boolean;
}

export interface TierOverride {
  label?: string;
  summary?: string;
  multiplier?: number;
  lockedPriceCAD?: number;
}

export interface BenchmarkRange {
  unit: 'per_hr' | 'per_job';
  unitLabel: string;
  low: number;
  typical: number;
  high: number;
  secondaryNote?: string;
  secondaryLow?: number;
  secondaryTypical?: number;
  secondaryHigh?: number;
  secondaryUnitLabel?: string;
  isPlaceholder?: boolean;
  placeholderLabel?: string;
}

export interface TaxDeductiblePrompt {
  category: T2125Category;
  examples: string;
  tip: string;
}

export interface TradePreset {
  id: TradeId;
  label: string;
  suggestedTargetHourlyCAD: number;
  supportsMinCalloutToggle: boolean;
  defaultMinCalloutEnabled: boolean;
  minCalloutHours: number;
  jobTemplates: JobTemplate[];
  defaultSupplies: SupplyChecklistItem[];
  scopeAddons: ScopeAddonChip[];
  baseBenchmark: BenchmarkRange;
  taxDeductiblePrompts: TaxDeductiblePrompt[];
}

export interface CustomCompetitorPrice {
  id: string;
  regionId: RegionId;
  tradeId: TradeId;
  competitorName: string;
  priceCAD: number;
  unitLabel: string;
  notes: string;
  dateISO: string;
}

export interface QuoteTierOption {
  key: QuoteTierKey;
  label: string;
  summary: string;
  multiplier: number;
  isCustomPrice: boolean;
  formulaPreTaxTotal: number;
  preTaxTotal: number;
  hstAmount: number;
  clientTotal: number;
  netTakeHome: number;
  netHourly: number;
}

export type InvoiceStatus = 'draft' | 'sent' | 'deposit_paid' | 'paid' | 'overdue';

export type DueDatePreset = 'receipt' | 'net7' | 'net14' | 'custom';

export type PaymentMethod =
  | 'Interac e-Transfer'
  | 'PayPal'
  | 'Cash'
  | 'Cheque'
  | 'Other';

export interface BusinessPaymentMethods {
  interac: { enabled: boolean; email: string };
  paypal: { enabled: boolean; handle: string };
  cash: { enabled: boolean; note: string };
  cheque: { enabled: boolean; payableTo: string };
  other: { enabled: boolean; label: string; instructions: string };
}

export interface BusinessProfile {
  businessName: string;
  phone: string;
  townRegion: string;
  interacEmail: string;
  hstNumber: string;
  defaultPaymentNote: string;
  paymentMethods?: BusinessPaymentMethods;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCAD: number;
  taxableHST: boolean;
}

export interface InvoicePayment {
  id: string;
  dateISO: string;
  amountCAD: number;
  method: PaymentMethod;
  senderMemo?: string;
}

export interface SavedQuoteInvoice {
  id: string;
  refCode: string; // e.g. FQ-2026-001
  createdAtISO: string;
  issueDateISO?: string;
  dueDatePreset?: DueDatePreset;
  dueDateISO?: string;
  clientName: string;
  clientContact: string;
  clientAddress?: string;
  regionId: RegionId;
  tradeId: TradeId;
  jobTitle: string;
  tierLabel: string;
  tierSummary?: string;
  hoursBilled: number;
  roundTripKm: number;
  suppliesCost: number;
  vehicleYardstickCost: number;
  lineItems?: InvoiceLineItem[];
  discountType?: 'flat' | 'percent';
  discountValue?: number;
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
  privateNotes?: string;
  acceptedPaymentMethods?: PaymentMethod[];
  payments?: InvoicePayment[];
  status: 'quote' | 'sent' | 'paid';
  paidAtISO?: string;
}

export interface ExpenseEntry {
  id: string;
  dateISO: string;
  vendor: string;
  description: string;
  preTaxAmount: number;
  hstPaid: number;
  category: T2125Category;
  linkedJobRef?: string;
}

export interface LoggedTrip {
  id: string;
  dateISO: string;
  routeLabel: string;
  roundTripKm: number;
  regionId: RegionId;
  linkedJobRef?: string;
}

export interface EditedBenchmarkOverride {
  low: number;
  typical: number;
  high: number;
}

export type ActiveTab = 'quote' | 'invoices' | 'expenses' | 'tax';
