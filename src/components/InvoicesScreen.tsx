import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CopyPlus,
  DollarSign,
  Pencil,
  Plus,
  Printer,
  Send,
  Trash2,
} from 'lucide-react';
import {
  BusinessPaymentMethods,
  BusinessProfile,
  DueDatePreset,
  InvoiceLineItem,
  InvoicePayment,
  InvoiceStatus,
  PaymentMethod,
  RegionConfig,
  SavedQuoteInvoice,
  TradePreset,
} from '../types';
import {
  ALL_PAYMENT_METHODS,
  PAYMENT_METHOD_SHORT_LABELS,
  computeDueDateISO,
  formatCAD,
  formatPaymentMethodDetail,
  getEnabledBusinessMethods,
  getInvoiceEnabledMethods,
  getInvoiceLineItems,
  getInvoicePaymentSummary,
  normalizeBusinessProfile,
  recalculateInvoiceFinancials,
  round2,
} from '../utils/calculations';
import { PrintableDocumentData } from './PrintableDocumentModal';

interface InvoicesScreenProps {
  invoices: SavedQuoteInvoice[];
  regions: RegionConfig[];
  trades: TradePreset[];
  businessProfile: BusinessProfile;
  onChangeBusinessProfile: (patch: Partial<BusinessProfile>) => void;
  isHstRegistered: boolean;
  onUpdateInvoice: (id: string, updated: SavedQuoteInvoice) => void;
  onRecordPayment: (id: string, payment: Omit<InvoicePayment, 'id'>) => void;
  onDeletePayment: (invoiceId: string, paymentId: string) => void;
  onMarkSent: (id: string) => void;
  onCloneInvoice: (id: string) => { ok: boolean; refCode?: string; reason?: string };
  onDeleteInvoice: (id: string) => void;
  onOpenPrintPreview: (doc: PrintableDocumentData) => void;
  isUnlocked: boolean;
  onOpenTaxRadar: () => void;
}

type InvoiceFilter = 'all' | 'unpaid' | 'deposit_paid' | 'overdue' | 'paid';

const PAYMENT_MEMO_META: Record<
  PaymentMethod,
  { label: string; placeholder: string }
> = {
  'Interac e-Transfer': {
    label: 'Sender Name / e-Transfer Memo (optional)',
    placeholder: 'e.g. Sent by spouse / e-Transfer ref #',
  },
  PayPal: {
    label: 'PayPal Transaction ID / Sender (optional)',
    placeholder: 'e.g. PayPal Txn # or @handle',
  },
  Cash: {
    label: 'Cash Note / Receipt (optional)',
    placeholder: 'e.g. Paid exact cash on completion',
  },
  Cheque: {
    label: 'Cheque Number / Name (optional)',
    placeholder: 'e.g. Cheque #1042',
  },
  Other: {
    label: 'Reference / Payment Note (optional)',
    placeholder: 'e.g. Debit terminal auth # or bank draft ref',
  },
};

const STATUS_META: Record<
  InvoiceStatus,
  { label: string; textClass: string; Icon: typeof Clock }
> = {
  draft: { label: 'Draft', textClass: 'text-slate-600', Icon: Clock },
  sent: { label: 'Sent', textClass: 'text-amber-800', Icon: Send },
  deposit_paid: {
    label: 'Deposit Paid',
    textClass: 'text-teal-700',
    Icon: DollarSign,
  },
  paid: { label: 'Paid', textClass: 'text-teal-700', Icon: CheckCircle2 },
  overdue: { label: 'Overdue', textClass: 'text-red-700', Icon: AlertCircle },
};

export const InvoicesScreen: React.FC<InvoicesScreenProps> = ({
  invoices,
  regions,
  trades,
  businessProfile,
  onChangeBusinessProfile,
  isHstRegistered,
  onUpdateInvoice,
  onRecordPayment,
  onDeletePayment,
  onMarkSent,
  onCloneInvoice,
  onDeleteInvoice,
  onOpenPrintPreview,
  isUnlocked,
  onOpenTaxRadar,
}) => {
  const normProfile = useMemo(
    () => normalizeBusinessProfile(businessProfile),
    [businessProfile]
  );
  const pm = normProfile.paymentMethods!;
  const enabledBizMethods = useMemo(
    () => getEnabledBusinessMethods(normProfile),
    [normProfile]
  );

  const [businessExpanded, setBusinessExpanded] = useState(
    !normProfile.interacEmail.trim() &&
      !normProfile.businessName.trim() &&
      enabledBizMethods.length <= 1
  );
  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Active expanded panels per invoice
  const [editingId, setEditingId] = useState<string | null>(null);
  const [paymentPanelId, setPaymentPanelId] = useState<string | null>(null);

  // Record payment form state
  const [payAmountStr, setPayAmountStr] = useState('');
  const [payDateISO, setPayDateISO] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Interac e-Transfer');
  const [payMemo, setPayMemo] = useState('');

  // Add line item form inside invoice editor
  const [newLineDesc, setNewLineDesc] = useState('');
  const [newLineQty, setNewLineQty] = useState('1');
  const [newLinePrice, setNewLinePrice] = useState('40');
  const [newLineTaxable, setNewLineTaxable] = useState(true);

  const enrichedInvoices = useMemo(() => {
    const sorted = [...invoices].sort((a, b) =>
      b.createdAtISO.localeCompare(a.createdAtISO)
    );
    return sorted.map((inv) => ({
      inv,
      summary: getInvoicePaymentSummary(inv),
    }));
  }, [invoices]);

  const counts = useMemo(() => {
    let unpaid = 0;
    let depositPaid = 0;
    let overdue = 0;
    let paid = 0;
    let awaitingBalance = 0;
    let paidReceived = 0;

    for (const { summary } of enrichedInvoices) {
      awaitingBalance += summary.remainingBalance;
      paidReceived += summary.amountPaid;
      if (summary.computedStatus === 'paid') paid += 1;
      else unpaid += 1;
      if (summary.computedStatus === 'deposit_paid') depositPaid += 1;
      if (summary.computedStatus === 'overdue') overdue += 1;
    }

    return {
      all: enrichedInvoices.length,
      unpaid,
      depositPaid,
      overdue,
      paid,
      awaitingBalance: round2(awaitingBalance),
      paidReceived: round2(paidReceived),
    };
  }, [enrichedInvoices]);

  const filteredInvoices = useMemo(() => {
    if (filter === 'unpaid') {
      return enrichedInvoices.filter((x) => x.summary.computedStatus !== 'paid');
    }
    if (filter === 'deposit_paid') {
      return enrichedInvoices.filter(
        (x) => x.summary.computedStatus === 'deposit_paid'
      );
    }
    if (filter === 'overdue') {
      return enrichedInvoices.filter((x) => x.summary.computedStatus === 'overdue');
    }
    if (filter === 'paid') {
      return enrichedInvoices.filter((x) => x.summary.computedStatus === 'paid');
    }
    return enrichedInvoices;
  }, [enrichedInvoices, filter]);

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setStatusNote(label);
    } catch {
      setStatusNote('Copy unavailable in this browser frame');
    }
    setTimeout(() => {
      setCopiedId(null);
      setStatusNote(null);
    }, 2600);
  };

  const effectiveEmail =
    pm.interac.email.trim() || 'your-email@example.ca';
  const senderLabel = normProfile.businessName.trim() || 'FairQuote ON';

  const updatePaymentMethods = (patch: Partial<BusinessPaymentMethods>) => {
    const nextPm: BusinessPaymentMethods = {
      ...pm,
      ...patch,
    };
    onChangeBusinessProfile({
      paymentMethods: nextPm,
      interacEmail: nextPm.interac.email,
    });
  };

  const getShortMethodLabel = (method: PaymentMethod) => {
    if (method === 'Other' && pm.other.label.trim()) {
      return pm.other.label.trim();
    }
    return PAYMENT_METHOD_SHORT_LABELS[method];
  };

  const collapsedMethodsSummary =
    enabledBizMethods.length > 0
      ? enabledBizMethods.map(getShortMethodLabel).join(', ')
      : 'No payment methods enabled';

  const buildSummaryCopy = (
    inv: SavedQuoteInvoice,
    summary: ReturnType<typeof getInvoicePaymentSummary>
  ) => {
    const lines = getInvoiceLineItems(inv);
    const itemsText = lines
      .map(
        (l) =>
          `• ${l.description}${l.quantity !== 1 ? ` × ${l.quantity}` : ''}: ${formatCAD(
            round2(l.quantity * l.unitPriceCAD)
          )}`
      )
      .join('\n');
    const paidLine =
      summary.amountPaid > 0
        ? `\nPaid so far: ${formatCAD(summary.amountPaid)}\nBalance due: ${formatCAD(
            summary.remainingBalance
          )} CAD`
        : `\nBalance due: ${formatCAD(summary.remainingBalance)} CAD`;

    const invMethods = getInvoiceEnabledMethods(inv, normProfile);
    const paymentLines =
      invMethods.length > 0
        ? invMethods.map(
            (m) => `• ${formatPaymentMethodDetail(m, normProfile, inv.refCode).shortLine}`
          )
        : [`• Contact ${senderLabel} for payment details (Ref: ${inv.refCode})`];

    return [
      `Hi ${inv.clientName} — here is your invoice ${inv.refCode} from ${senderLabel}:`,
      `Job: ${inv.jobTitle} (Issued ${summary.issueDateISO}, Due ${summary.dueDateISO})`,
      itemsText,
      inv.hstRegisteredAtIssue
        ? `Subtotal: ${formatCAD(inv.preTaxSubtotal)} + HST (13%): ${formatCAD(
            inv.hstCharged
          )}\nTotal: ${formatCAD(inv.clientTotal)} CAD`
        : `Total: ${formatCAD(inv.clientTotal)} CAD (no HST charged)`,
      paidLine,
      ``,
      `Accepted payment options (Ref ${inv.refCode}):`,
      ...paymentLines,
      normProfile.defaultPaymentNote.trim() || '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildThankYouReceipt = (
    inv: SavedQuoteInvoice,
    _summary: ReturnType<typeof getInvoicePaymentSummary>
  ) => {
    const paymentBreakdown =
      inv.payments && inv.payments.length > 0
        ? inv.payments
            .map(
              (p) =>
                `${formatCAD(p.amountCAD)} via ${p.method}${
                  p.senderMemo ? ` (${p.senderMemo})` : ''
                } on ${p.dateISO}`
            )
            .join('; ')
        : `${formatCAD(inv.clientTotal)} via ${
            getInvoiceEnabledMethods(inv, normProfile)[0] || 'Interac e-Transfer'
          }`;
    return [
      `Hi ${inv.clientName} — thank you for your payment!`,
      `Receipt ${inv.refCode} · ${inv.jobTitle}`,
      `Paid in full: ${formatCAD(inv.clientTotal)} CAD (${paymentBreakdown}). Balance due: $0.00.`,
      inv.hstRegisteredAtIssue && normProfile.hstNumber.trim()
        ? `HST # ${normProfile.hstNumber.trim()}`
        : '',
      `Appreciate your business — ${senderLabel}${
        normProfile.phone.trim() ? ` (${normProfile.phone.trim()})` : ''
      }`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const buildFollowUp = (
    inv: SavedQuoteInvoice,
    remainingBalance: number,
    days: 3 | 7
  ) => {
    const invMethods = getInvoiceEnabledMethods(inv, normProfile);
    const methodsText =
      invMethods.length > 0
        ? invMethods
            .map((m) => formatPaymentMethodDetail(m, normProfile, inv.refCode).shortLine)
            .join(' | ')
        : `contact me for payment options (ref ${inv.refCode})`;

    if (days === 3) {
      return `Hi ${inv.clientName} — friendly 3-day check-in on invoice ${inv.refCode} for ${inv.jobTitle}. Remaining balance is ${formatCAD(
        remainingBalance
      )} CAD. Accepted payment options: ${methodsText}. Thanks so much! — ${senderLabel}`;
    }
    return `Hi ${inv.clientName} — quick 7-day reminder for invoice ${inv.refCode} (${inv.jobTitle}). Remaining balance due is ${formatCAD(
      remainingBalance
    )} CAD. Accepted payment options: ${methodsText}. Let me know if you have any questions! — ${senderLabel}`;
  };

  const handleClone = (id: string) => {
    const res = onCloneInvoice(id);
    if (res.ok) {
      setStatusNote(`Cloned repeat job as ${res.refCode}`);
    } else {
      setStatusNote(res.reason || 'Free preview limit reached (3 active quotes).');
    }
    setTimeout(() => setStatusNote(null), 3500);
  };

  const openPaymentPanel = (inv: SavedQuoteInvoice, remainingBalance: number) => {
    if (paymentPanelId === inv.id) {
      setPaymentPanelId(null);
      return;
    }
    const invMethods = getInvoiceEnabledMethods(inv, normProfile);
    setPaymentPanelId(inv.id);
    setPayAmountStr(remainingBalance > 0 ? remainingBalance.toFixed(2) : '');
    setPayDateISO(new Date().toISOString().slice(0, 10));
    setPayMethod(invMethods[0] || 'Interac e-Transfer');
    setPayMemo('');
  };

  const handleSubmitPayment = (
    e: React.FormEvent,
    inv: SavedQuoteInvoice
  ) => {
    e.preventDefault();
    const amt = parseFloat(payAmountStr);
    if (Number.isNaN(amt) || amt <= 0) return;
    onRecordPayment(inv.id, {
      dateISO: payDateISO || new Date().toISOString().slice(0, 10),
      amountCAD: round2(amt),
      method: payMethod,
      senderMemo: payMemo.trim() || undefined,
    });
    setPayAmountStr('');
    setPayMemo('');
    setPaymentPanelId(null);
    setStatusNote(`Recorded ${formatCAD(amt)} payment on ${inv.refCode}`);
    setTimeout(() => setStatusNote(null), 2600);
  };

  const updateInvoiceWithLines = (
    inv: SavedQuoteInvoice,
    nextLineItems: InvoiceLineItem[],
    nextDiscountType: 'flat' | 'percent',
    nextDiscountValue: number,
    nextHstRegistered: boolean,
    extraPatch?: Partial<SavedQuoteInvoice>
  ) => {
    const fin = recalculateInvoiceFinancials({
      lineItems: nextLineItems,
      discountType: nextDiscountType,
      discountValue: nextDiscountValue,
      hstRegistered: nextHstRegistered,
      suppliesCost: inv.suppliesCost,
      vehicleYardstickCost: inv.vehicleYardstickCost,
      taxSetAsidePct: inv.taxSetAsidePct,
    });

    onUpdateInvoice(inv.id, {
      ...inv,
      ...extraPatch,
      lineItems: nextLineItems,
      discountType: nextDiscountType,
      discountValue: nextDiscountValue,
      hstRegisteredAtIssue: nextHstRegistered,
      preTaxSubtotal: fin.preTaxSubtotal,
      hstCharged: fin.hstCharged,
      clientTotal: fin.clientTotal,
      estimatedTaxSetAside: fin.estimatedTaxSetAside,
      estimatedNetTakeHome: fin.estimatedNetTakeHome,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Row: Collapsible "My Business Info" + Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Building2
                className="h-5 w-5 text-teal-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  My Business Info
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  {normProfile.businessName.trim() || 'Add your name'} ·{' '}
                  {collapsedMethodsSummary}
                  {normProfile.townRegion.trim()
                    ? ` · ${normProfile.townRegion.trim()}`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBusinessExpanded((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0"
            >
              <span>{businessExpanded ? 'Collapse' : 'Edit Info'}</span>
              {businessExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {businessExpanded && (
            <div className="border-t border-slate-100 pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="biz-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Business or Personal Name
                  </label>
                  <input
                    id="biz-name"
                    type="text"
                    value={normProfile.businessName}
                    onChange={(e) =>
                      onChangeBusinessProfile({ businessName: e.target.value })
                    }
                    placeholder="e.g. Maple Lawn & Handyman"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="biz-phone"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="biz-phone"
                    type="tel"
                    value={normProfile.phone}
                    onChange={(e) =>
                      onChangeBusinessProfile({ phone: e.target.value })
                    }
                    placeholder="e.g. 519-555-0148"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="biz-town"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Town / Region
                  </label>
                  <input
                    id="biz-town"
                    type="text"
                    value={normProfile.townRegion}
                    onChange={(e) =>
                      onChangeBusinessProfile({ townRegion: e.target.value })
                    }
                    placeholder="e.g. Drumbo / Brant County, ON"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Accepted Payment Methods */}
              <div className="border-t border-slate-100 pt-3 space-y-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Accepted Payment Methods
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Choose which methods clients see by default on invoices and follow-ups.
                  </p>
                </div>

                <div className="space-y-2">
                  {/* Interac e-Transfer */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={pm.interac.enabled}
                        onChange={(e) =>
                          updatePaymentMethods({
                            interac: { ...pm.interac, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Interac e-Transfer
                      </span>
                    </label>
                    {pm.interac.enabled && (
                      <div>
                        <label
                          htmlFor="biz-interac"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          e-Transfer Email
                        </label>
                        <input
                          id="biz-interac"
                          type="email"
                          value={pm.interac.email}
                          onChange={(e) =>
                            updatePaymentMethods({
                              interac: { ...pm.interac, email: e.target.value },
                            })
                          }
                          placeholder="name@example.ca"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* PayPal */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={pm.paypal.enabled}
                        onChange={(e) =>
                          updatePaymentMethods({
                            paypal: { ...pm.paypal, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        PayPal
                      </span>
                    </label>
                    {pm.paypal.enabled && (
                      <div>
                        <label
                          htmlFor="biz-paypal"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          PayPal Email or paypal.me Handle
                        </label>
                        <input
                          id="biz-paypal"
                          type="text"
                          value={pm.paypal.handle}
                          onChange={(e) =>
                            updatePaymentMethods({
                              paypal: { ...pm.paypal, handle: e.target.value },
                            })
                          }
                          placeholder="e.g. paypal.me/yourname or name@example.ca"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Cash */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={pm.cash.enabled}
                        onChange={(e) =>
                          updatePaymentMethods({
                            cash: { ...pm.cash, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Cash
                      </span>
                    </label>
                    {pm.cash.enabled && (
                      <div>
                        <label
                          htmlFor="biz-cash"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Optional Cash Note
                        </label>
                        <input
                          id="biz-cash"
                          type="text"
                          value={pm.cash.note}
                          onChange={(e) =>
                            updatePaymentMethods({
                              cash: { ...pm.cash, note: e.target.value },
                            })
                          }
                          placeholder="Exact cash accepted on completion"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Cheque */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={pm.cheque.enabled}
                        onChange={(e) =>
                          updatePaymentMethods({
                            cheque: { ...pm.cheque, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Cheque
                      </span>
                    </label>
                    {pm.cheque.enabled && (
                      <div>
                        <label
                          htmlFor="biz-cheque"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Payable To Name
                        </label>
                        <input
                          id="biz-cheque"
                          type="text"
                          value={pm.cheque.payableTo}
                          onChange={(e) =>
                            updatePaymentMethods({
                              cheque: { ...pm.cheque, payableTo: e.target.value },
                            })
                          }
                          placeholder="e.g. Jordan Smith or Maple Lawn Care"
                          className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Other */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={pm.other.enabled}
                        onChange={(e) =>
                          updatePaymentMethods({
                            other: { ...pm.other, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Other (e.g. debit terminal or bank draft)
                      </span>
                    </label>
                    {pm.other.enabled && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="biz-other-label"
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Method Label
                          </label>
                          <input
                            id="biz-other-label"
                            type="text"
                            value={pm.other.label}
                            onChange={(e) =>
                              updatePaymentMethods({
                                other: { ...pm.other, label: e.target.value },
                              })
                            }
                            placeholder="e.g. Debit Terminal / Bank Draft"
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="biz-other-inst"
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Payment Instructions
                          </label>
                          <input
                            id="biz-other-inst"
                            type="text"
                            value={pm.other.instructions}
                            onChange={(e) =>
                              updatePaymentMethods({
                                other: {
                                  ...pm.other,
                                  instructions: e.target.value,
                                },
                              })
                            }
                            placeholder="e.g. Tap debit/credit on completion"
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                {isHstRegistered && (
                  <div>
                    <label
                      htmlFor="biz-hst"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      HST Registration Number (optional)
                    </label>
                    <input
                      id="biz-hst"
                      type="text"
                      value={normProfile.hstNumber}
                      onChange={(e) =>
                        onChangeBusinessProfile({ hstNumber: e.target.value })
                      }
                      placeholder="e.g. 123456789 RT0001"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                  </div>
                )}
                <div className={isHstRegistered ? '' : 'sm:col-span-2'}>
                  <label
                    htmlFor="biz-note"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Default Payment Note
                  </label>
                  <input
                    id="biz-note"
                    type="text"
                    value={normProfile.defaultPaymentNote}
                    onChange={(e) =>
                      onChangeBusinessProfile({
                        defaultPaymentNote: e.target.value,
                      })
                    }
                    placeholder="Due upon completion"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-slate-900 text-white p-5 sm:p-6 grid grid-cols-2 gap-4">
          <div>
            <div className="text-xs text-slate-300">Remaining Balance</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-white">
              {formatCAD(counts.awaitingBalance)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {counts.unpaid} open
              {counts.overdue > 0 ? ` · ${counts.overdue} overdue` : ''}
              {!isUnlocked ? ' · 3 max preview' : ''}
            </div>
          </div>
          <div className="border-l border-slate-800 pl-4">
            <div className="text-xs text-teal-300">Paid Received</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-teal-300">
              {formatCAD(counts.paidReceived)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {counts.paid} paid in full
              {counts.depositPaid > 0 ? ` · ${counts.depositPaid} deposit` : ''}
            </div>
          </div>
        </section>
      </div>

      {/* Filter Bar & Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1 gap-0.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'unpaid', label: `Unpaid (${counts.unpaid})` },
              { id: 'deposit_paid', label: `Deposit (${counts.depositPaid})` },
              { id: 'overdue', label: `Overdue (${counts.overdue})` },
              { id: 'paid', label: `Paid (${counts.paid})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {statusNote && (
          <div className="text-xs font-medium text-teal-800">{statusNote}</div>
        )}
      </div>

      {/* Invoice Cards */}
      {filteredInvoices.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            No quotes or invoices match this view
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Build a job on the Quote tab and tap Save Quote to Invoices to generate a sequential FQ-2026 reference, or switch filters above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filteredInvoices.map(({ inv, summary }) => {
            const reg = regions.find((r) => r.id === inv.regionId);
            const trd = trades.find((t) => t.id === inv.tradeId);
            const statusMeta = STATUS_META[summary.computedStatus];
            const StatusIcon = statusMeta.Icon;
            const isPaid = summary.computedStatus === 'paid';
            const isEditing = editingId === inv.id;
            const isRecordingPayment = paymentPanelId === inv.id;
            const lines = getInvoiceLineItems(inv);

            return (
              <article
                key={inv.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4"
              >
                {/* Top: Ref, Status, Title & Balance */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">
                        {inv.refCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Due {summary.dueDateISO}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${statusMeta.textClass}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{statusMeta.label}</span>
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-slate-900 truncate">
                      {inv.jobTitle}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {inv.clientName}
                      {inv.clientAddress ? ` (${inv.clientAddress})` : ''} ·{' '}
                      {inv.tierLabel} · {trd?.label || 'Trade'}
                    </p>
                    {inv.tierSummary && (
                      <p className="text-xs text-slate-500 mt-0.5">{inv.tierSummary}</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {formatCAD(inv.clientTotal)}
                    </div>
                    {summary.amountPaid > 0 && !isPaid ? (
                      <div className="text-[11px] font-mono font-semibold text-teal-800 tabular-nums">
                        Bal: {formatCAD(summary.remainingBalance)}
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono text-slate-500">
                        {inv.hstRegisteredAtIssue
                          ? `incl. ${formatCAD(inv.hstCharged)} HST`
                          : 'No HST charged'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Line Items Summary */}
                <div className="text-xs text-slate-600 space-y-0.5">
                  {lines.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        {line.description}
                        {line.quantity !== 1 ? ` × ${line.quantity}` : ''}
                      </span>
                      <span className="font-mono tabular-nums text-slate-800 shrink-0">
                        {formatCAD(round2(line.quantity * line.unitPriceCAD))}
                      </span>
                    </div>
                  ))}
                  {inv.discountValue !== undefined && inv.discountValue > 0 && (
                    <div className="flex items-center justify-between gap-2 text-teal-800">
                      <span>
                        Discount (
                        {inv.discountType === 'percent'
                          ? `${inv.discountValue}%`
                          : formatCAD(inv.discountValue)}
                        )
                      </span>
                      <span>Applied</span>
                    </div>
                  )}
                </div>

                {/* Per-Invoice Accepted Payment Method Quick Toggles */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Accepted on this invoice (tap to toggle):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_PAYMENT_METHODS.map((method) => {
                      const invMethods = getInvoiceEnabledMethods(inv, normProfile);
                      const active = invMethods.includes(method);
                      return (
                        <button
                          key={method}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            const nextMethods = active
                              ? invMethods.filter((m) => m !== method)
                              : ALL_PAYMENT_METHODS.filter(
                                  (m) => m === method || invMethods.includes(m)
                                );
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              acceptedPaymentMethods: nextMethods,
                            });
                          }}
                          className={`min-h-[32px] rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-teal-700 bg-teal-50 text-teal-900'
                              : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-white hover:text-slate-700'
                          }`}
                        >
                          {getShortMethodLabel(method)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Progress & Private Note Hint */}
                {inv.payments && inv.payments.length > 0 && (
                  <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 px-3 py-2 text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-semibold text-teal-900">
                      <span>Payments Recorded ({inv.payments.length})</span>
                      <span className="font-mono tabular-nums">
                        Paid {formatCAD(summary.amountPaid)} · Bal{' '}
                        {formatCAD(summary.remainingBalance)}
                      </span>
                    </div>
                    {inv.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-teal-900/90"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="shrink-0 font-mono text-teal-800">{p.dateISO}</span>
                          <span className="shrink-0 rounded border border-teal-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-teal-900">
                            {p.method}
                          </span>
                          {p.senderMemo && (
                            <span className="truncate text-teal-900/80">· {p.senderMemo}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-medium">
                            {formatCAD(p.amountCAD)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeletePayment(inv.id, p.id)}
                            className="text-teal-700 hover:text-red-700"
                            aria-label="Remove payment"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {inv.privateNotes && (
                  <div className="text-[11px] text-slate-500">
                    Private note: {inv.privateNotes}
                  </div>
                )}

                {/* Profit & Tax Set-Aside Line */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                  <span className="text-slate-600">
                    Est. take-home:{' '}
                    <strong className="font-mono text-slate-900">
                      {formatCAD(inv.estimatedNetTakeHome)}
                    </strong>
                  </span>
                  <span className="text-slate-600">
                    Tax jar ({inv.taxSetAsidePct}%):{' '}
                    <strong className="font-mono text-slate-900">
                      {formatCAD(inv.estimatedTaxSetAside)}
                    </strong>
                  </span>
                </div>

                {/* Primary Actions */}
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isPaid && (
                      <button
                        type="button"
                        onClick={() =>
                          openPaymentPanel(inv, summary.remainingBalance)
                        }
                        className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                      >
                        <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isRecordingPayment
                            ? 'Close Payment'
                            : summary.amountPaid > 0
                            ? 'Record Balance'
                            : 'Record Payment'}
                        </span>
                      </button>
                    )}

                    {!isPaid && summary.computedStatus === 'draft' && (
                      <button
                        type="button"
                        onClick={() => onMarkSent(inv.id)}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Send className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                        <span>Mark Sent</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setEditingId((prev) => (prev === inv.id ? null : inv.id))
                      }
                      className={`min-h-[40px] inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                        isEditing
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isEditing ? 'Done' : 'Edit'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleClone(inv.id)}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      title="Clone as repeat job with next FQ number"
                    >
                      <CopyPlus className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                      <span>Repeat</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenPrintPreview({
                          docType: 'INVOICE',
                          refCode: inv.refCode,
                          dateLabel: summary.issueDateISO,
                          dueDateLabel: summary.dueDateISO,
                          regionLabel: reg?.label || 'Ontario',
                          tradeLabel: trd?.label || 'Local Trade',
                          businessProfile: normProfile,
                          clientName: inv.clientName,
                          clientContact: inv.clientContact,
                          clientAddress: inv.clientAddress,
                          jobTitle: inv.jobTitle,
                          tierLabel: inv.tierLabel,
                          tierSummary: inv.tierSummary,
                          hoursBilled: inv.hoursBilled,
                          addonsSummary: inv.addonsSummary,
                          lineItems: lines,
                          customLineItems: inv.customLineItems,
                          discountAmount:
                            inv.discountValue && inv.discountValue > 0
                              ? recalculateInvoiceFinancials({
                                  lineItems: lines,
                                  discountType: inv.discountType || 'flat',
                                  discountValue: inv.discountValue,
                                  hstRegistered: inv.hstRegisteredAtIssue,
                                  suppliesCost: inv.suppliesCost,
                                  vehicleYardstickCost: inv.vehicleYardstickCost,
                                  taxSetAsidePct: inv.taxSetAsidePct,
                                }).discountAmount
                              : 0,
                          discountLabel:
                            inv.discountType === 'percent' && inv.discountValue
                              ? `${inv.discountValue}%`
                              : undefined,
                          notes: inv.notes,
                          preTaxSubtotal: inv.preTaxSubtotal,
                          hstCharged: inv.hstCharged,
                          hstRegistered: inv.hstRegisteredAtIssue,
                          clientTotal: inv.clientTotal,
                          interacEmail: effectiveEmail,
                          acceptedPaymentMethods: getInvoiceEnabledMethods(
                            inv,
                            normProfile
                          ),
                          payments: inv.payments,
                          amountPaid: summary.amountPaid,
                          remainingBalance: summary.remainingBalance,
                          isPaid,
                          paidAtLabel: inv.paidAtISO?.slice(0, 10),
                        })
                      }
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      aria-label={`Print ${inv.refCode}`}
                    >
                      <Printer className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                      <span>Print / PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteInvoice(inv.id)}
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-slate-400 hover:text-red-700 hover:border-red-200"
                      aria-label={`Delete ${inv.refCode}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Quick Share & Follow-up Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `${inv.id}_summary`,
                          buildSummaryCopy(inv, summary),
                          `Copied summary for ${inv.refCode}`
                        )
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-200"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {copiedId === `${inv.id}_summary`
                          ? 'Copied!'
                          : 'Copy Summary'}
                      </span>
                    </button>

                    {isPaid ? (
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `${inv.id}_ty`,
                            buildThankYouReceipt(inv, summary),
                            `Copied thank-you receipt for ${inv.refCode}`
                          )
                        }
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {copiedId === `${inv.id}_ty`
                            ? 'Copied!'
                            : 'Copy Thank-You Receipt'}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `${inv.id}_3d`,
                              buildFollowUp(inv, summary.remainingBalance, 3),
                              `Copied 3-day follow-up for ${inv.refCode}`
                            )
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-200"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {copiedId === `${inv.id}_3d`
                              ? 'Copied!'
                              : '3-day follow-up'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `${inv.id}_7d`,
                              buildFollowUp(inv, summary.remainingBalance, 7),
                              `Copied 7-day follow-up for ${inv.refCode}`
                            )
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-200"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {copiedId === `${inv.id}_7d`
                              ? 'Copied!'
                              : '7-day follow-up'}
                          </span>
                        </button>
                      </>
                    )}
                  </div>

                  {!isUnlocked && counts.unpaid >= 3 && !isPaid && (
                    <button
                      type="button"
                      onClick={onOpenTaxRadar}
                      className="text-[11px] font-medium text-amber-800 hover:underline"
                    >
                      At 3 active preview quotes — tap to unlock in Tax Radar
                    </button>
                  )}
                </div>

                {/* Record Payment Panel (Supports Partial Deposits) */}
                {isRecordingPayment && !isPaid && (
                  <form
                    onSubmit={(e) => handleSubmitPayment(e, inv)}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        Record Payment / Deposit (Bal: {formatCAD(summary.remainingBalance)})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPayAmountStr(round2(inv.clientTotal * 0.3).toFixed(2))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          30% Deposit ({formatCAD(round2(inv.clientTotal * 0.3))})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPayAmountStr(summary.remainingBalance.toFixed(2))
                          }
                          className="rounded-lg border border-teal-700 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                        >
                          Full Balance
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Amount (CAD)
                        </label>
                        <input
                          type="number"
                          min={0.01}
                          step={0.01}
                          max={summary.remainingBalance + 0.01}
                          value={payAmountStr}
                          onChange={(e) => setPayAmountStr(e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={payDateISO}
                          onChange={(e) => setPayDateISO(e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Method
                        </label>
                        <select
                          value={payMethod}
                          onChange={(e) =>
                            setPayMethod(e.target.value as PaymentMethod)
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                        >
                          {ALL_PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        {PAYMENT_MEMO_META[payMethod].label}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                        <input
                          type="text"
                          value={payMemo}
                          onChange={(e) => setPayMemo(e.target.value)}
                          placeholder={PAYMENT_MEMO_META[payMethod].placeholder}
                          className="flex-1 min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] rounded-lg bg-teal-700 px-3.5 text-xs font-semibold text-white hover:bg-teal-800 shrink-0"
                        >
                          Save Payment
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Full Invoice Editor Panel */}
                {isEditing && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-4">
                    <div className="text-xs font-bold text-slate-900">
                      Edit Invoice Details & Line Items
                    </div>

                    {/* Client & Address */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Client Name
                        </label>
                        <input
                          type="text"
                          value={inv.clientName}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              clientName: e.target.value,
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Client Phone / Email
                        </label>
                        <input
                          type="text"
                          value={inv.clientContact}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              clientContact: e.target.value,
                            })
                          }
                          placeholder="e.g. 519-555-0192 or email"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Job Address / Town
                        </label>
                        <input
                          type="text"
                          value={inv.clientAddress || ''}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              clientAddress: e.target.value,
                            })
                          }
                          placeholder="e.g. 42 Oxford St, Drumbo"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Job Title
                        </label>
                        <input
                          type="text"
                          value={inv.jobTitle}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              jobTitle: e.target.value,
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                    </div>

                    {/* Issue Date & Due Date Preset */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Issue Date
                        </label>
                        <input
                          type="date"
                          value={summary.issueDateISO}
                          onChange={(e) => {
                            const nextIssue = e.target.value;
                            const preset = inv.dueDatePreset || 'receipt';
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              issueDateISO: nextIssue,
                              dueDateISO: computeDueDateISO(
                                nextIssue,
                                preset,
                                inv.dueDateISO
                              ),
                            });
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Due Date Preset
                        </label>
                        <select
                          value={inv.dueDatePreset || 'receipt'}
                          onChange={(e) => {
                            const preset = e.target.value as DueDatePreset;
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              dueDatePreset: preset,
                              dueDateISO: computeDueDateISO(
                                summary.issueDateISO,
                                preset,
                                summary.dueDateISO
                              ),
                            });
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
                        >
                          <option value="receipt">Due on receipt</option>
                          <option value="net7">Net 7 days</option>
                          <option value="net14">Net 14 days</option>
                          <option value="custom">Custom date</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Due Date
                        </label>
                        <input
                          type="date"
                          value={summary.dueDateISO}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              dueDatePreset: 'custom',
                              dueDateISO: e.target.value,
                            })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                    </div>

                    {/* Editable Line Items */}
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-800">
                          Line Items
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={inv.hstRegisteredAtIssue}
                            onChange={(e) =>
                              updateInvoiceWithLines(
                                inv,
                                lines,
                                inv.discountType || 'flat',
                                inv.discountValue || 0,
                                e.target.checked
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                          />
                          <span>Apply 13% HST</span>
                        </label>
                      </div>

                      {lines.map((line) => (
                        <div
                          key={line.id}
                          className="grid grid-cols-12 gap-1.5 items-center bg-white rounded-lg border border-slate-200 p-2"
                        >
                          <input
                            type="text"
                            value={line.description}
                            onChange={(e) => {
                              const next = lines.map((l) =>
                                l.id === line.id
                                  ? { ...l, description: e.target.value }
                                  : l
                              );
                              updateInvoiceWithLines(
                                inv,
                                next,
                                inv.discountType || 'flat',
                                inv.discountValue || 0,
                                inv.hstRegisteredAtIssue
                              );
                            }}
                            className="col-span-5 min-h-[34px] rounded border border-slate-200 px-2 text-xs"
                            aria-label="Line description"
                          />
                          <input
                            type="number"
                            min={0.25}
                            step={0.25}
                            value={line.quantity}
                            onChange={(e) => {
                              const q = parseFloat(e.target.value);
                              const next = lines.map((l) =>
                                l.id === line.id
                                  ? { ...l, quantity: Number.isNaN(q) ? 1 : q }
                                  : l
                              );
                              updateInvoiceWithLines(
                                inv,
                                next,
                                inv.discountType || 'flat',
                                inv.discountValue || 0,
                                inv.hstRegisteredAtIssue
                              );
                            }}
                            className="col-span-2 min-h-[34px] rounded border border-slate-200 px-1.5 font-mono text-xs text-center"
                            aria-label="Quantity"
                          />
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={line.unitPriceCAD}
                            onChange={(e) => {
                              const p = parseFloat(e.target.value);
                              const next = lines.map((l) =>
                                l.id === line.id
                                  ? {
                                      ...l,
                                      unitPriceCAD: Number.isNaN(p) ? 0 : p,
                                    }
                                  : l
                              );
                              updateInvoiceWithLines(
                                inv,
                                next,
                                inv.discountType || 'flat',
                                inv.discountValue || 0,
                                inv.hstRegisteredAtIssue
                              );
                            }}
                            className="col-span-3 min-h-[34px] rounded border border-slate-200 px-1.5 font-mono text-xs text-right"
                            aria-label="Unit price CAD"
                          />
                          <div className="col-span-2 flex items-center justify-end gap-1">
                            <input
                              type="checkbox"
                              checked={line.taxableHST}
                              title="Subject to 13% HST"
                              onChange={(e) => {
                                const next = lines.map((l) =>
                                  l.id === line.id
                                    ? { ...l, taxableHST: e.target.checked }
                                    : l
                                );
                                updateInvoiceWithLines(
                                  inv,
                                  next,
                                  inv.discountType || 'flat',
                                  inv.discountValue || 0,
                                  inv.hstRegisteredAtIssue
                                );
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next = lines.filter((l) => l.id !== line.id);
                                updateInvoiceWithLines(
                                  inv,
                                  next,
                                  inv.discountType || 'flat',
                                  inv.discountValue || 0,
                                  inv.hstRegisteredAtIssue
                                );
                              }}
                              className="text-slate-400 hover:text-red-700 p-1"
                              aria-label="Delete line item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {/* Add Line Item Inline */}
                      <div className="grid grid-cols-12 gap-1.5 items-center pt-1">
                        <input
                          type="text"
                          value={newLineDesc}
                          onChange={(e) => setNewLineDesc(e.target.value)}
                          placeholder="New item description"
                          className="col-span-5 min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
                        />
                        <input
                          type="number"
                          min={0.25}
                          step={0.25}
                          value={newLineQty}
                          onChange={(e) => setNewLineQty(e.target.value)}
                          placeholder="Qty"
                          className="col-span-2 min-h-[36px] rounded-lg border border-slate-300 bg-white px-1.5 font-mono text-xs text-center"
                        />
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={newLinePrice}
                          onChange={(e) => setNewLinePrice(e.target.value)}
                          placeholder="Price"
                          className="col-span-3 min-h-[36px] rounded-lg border border-slate-300 bg-white px-1.5 font-mono text-xs text-right"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const desc = newLineDesc.trim();
                            const qty = parseFloat(newLineQty) || 1;
                            const price = parseFloat(newLinePrice);
                            if (!desc || Number.isNaN(price) || price < 0) return;
                            const next: InvoiceLineItem[] = [
                              ...lines,
                              {
                                id: `ili_${Date.now()}`,
                                description: desc,
                                quantity: round2(qty),
                                unitPriceCAD: round2(price),
                                taxableHST: newLineTaxable,
                              },
                            ];
                            updateInvoiceWithLines(
                              inv,
                              next,
                              inv.discountType || 'flat',
                              inv.discountValue || 0,
                              inv.hstRegisteredAtIssue
                            );
                            setNewLineDesc('');
                            setNewLineQty('1');
                            setNewLinePrice('40');
                          }}
                          className="col-span-2 min-h-[36px] inline-flex items-center justify-center gap-0.5 rounded-lg bg-slate-900 px-2 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                        <input
                          type="checkbox"
                          checked={newLineTaxable}
                          onChange={(e) => setNewLineTaxable(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>New item is taxable (13% HST when registered)</span>
                      </label>
                    </div>

                    {/* Discount */}
                    <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Discount Type
                        </label>
                        <select
                          value={inv.discountType || 'flat'}
                          onChange={(e) =>
                            updateInvoiceWithLines(
                              inv,
                              lines,
                              e.target.value as 'flat' | 'percent',
                              inv.discountValue || 0,
                              inv.hstRegisteredAtIssue
                            )
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-xs"
                        >
                          <option value="flat">Flat CAD ($)</option>
                          <option value="percent">Percentage (%)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Discount Amount
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={inv.discountValue ?? 0}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            updateInvoiceWithLines(
                              inv,
                              lines,
                              inv.discountType || 'flat',
                              Number.isNaN(val) ? 0 : val,
                              inv.hstRegisteredAtIssue
                            );
                          }}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                        />
                      </div>
                    </div>

                    {/* Client-Visible Notes & Private Job Notes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-slate-200 pt-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Client Notes (shown on invoice)
                        </label>
                        <input
                          type="text"
                          value={inv.notes}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              notes: e.target.value,
                            })
                          }
                          placeholder="e.g. Gate code / completion details"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Private Job Notes (never shown to client)
                        </label>
                        <input
                          type="text"
                          value={inv.privateNotes || ''}
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              ...inv,
                              privateNotes: e.target.value,
                            })
                          }
                          placeholder="Internal reminder / gate note"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
