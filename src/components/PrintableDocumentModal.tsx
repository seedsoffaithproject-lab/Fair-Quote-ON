import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  BusinessProfile,
  CustomLineItem,
  InvoiceLineItem,
  InvoicePayment,
  PaymentMethod,
} from '../types';
import {
  formatCAD,
  formatPaymentMethodDetail,
  getEnabledBusinessMethods,
  normalizeBusinessProfile,
  round2,
} from '../utils/calculations';

export interface PrintableDocumentData {
  docType: 'QUOTE' | 'INVOICE';
  refCode: string;
  dateLabel: string;
  dueDateLabel?: string;
  regionLabel: string;
  tradeLabel: string;
  businessProfile?: BusinessProfile;
  clientName: string;
  clientContact?: string;
  clientAddress?: string;
  jobTitle: string;
  tierLabel: string;
  tierSummary?: string;
  hoursBilled: number;
  addonsSummary: string[];
  lineItems?: InvoiceLineItem[];
  customLineItems?: CustomLineItem[];
  discountAmount?: number;
  discountLabel?: string;
  notes: string;
  preTaxSubtotal: number;
  hstCharged: number;
  hstRegistered: boolean;
  clientTotal: number;
  interacEmail: string;
  acceptedPaymentMethods?: PaymentMethod[];
  payments?: InvoicePayment[];
  amountPaid?: number;
  remainingBalance?: number;
  isPaid?: boolean;
  paidAtLabel?: string;
}

interface PrintableDocumentModalProps {
  data: PrintableDocumentData | null;
  onClose: () => void;
}

export const PrintableDocumentModal: React.FC<PrintableDocumentModalProps> = ({
  data,
  onClose,
}) => {
  if (!data) return null;

  const profile = normalizeBusinessProfile(data.businessProfile, data.interacEmail);
  const enabledMethods =
    data.acceptedPaymentMethods !== undefined
      ? data.acceptedPaymentMethods
      : getEnabledBusinessMethods(profile);
  const remaining =
    data.remainingBalance !== undefined
      ? data.remainingBalance
      : data.isPaid
      ? 0
      : data.clientTotal;
  const paidAmount =
    data.amountPaid !== undefined
      ? data.amountPaid
      : data.isPaid
      ? data.clientTotal
      : 0;
  const showPaidStamp =
    data.docType === 'INVOICE' && (data.isPaid || (data.clientTotal > 0 && remaining <= 0.005));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto">
        <div className="no-print flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="text-sm font-semibold text-slate-900">
            Print Preview · {data.refCode}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
              aria-label="Close print preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative p-6 sm:p-8 space-y-6 text-slate-900">
          {/* Header: From Business Details + Document Ref + PAID stamp */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-teal-700">
                {profile?.businessName?.trim() || 'FairQuote ON'} · {data.tradeLabel}
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {data.docType === 'QUOTE' ? 'Service Quote' : 'Service Invoice'}
              </h2>
              <div className="text-xs text-slate-600 space-y-0.5">
                {(profile?.townRegion?.trim() || data.regionLabel) && (
                  <div>{profile?.townRegion?.trim() || data.regionLabel}</div>
                )}
                {profile?.phone?.trim() && <div>Tel: {profile.phone.trim()}</div>}
                {data.hstRegistered && profile?.hstNumber?.trim() && (
                  <div className="font-mono">HST #: {profile.hstNumber.trim()}</div>
                )}
              </div>
            </div>

            <div className="sm:text-right font-mono text-xs space-y-1">
              <div className="font-semibold text-slate-900 text-sm">{data.refCode}</div>
              <div className="text-slate-600">Issued: {data.dateLabel}</div>
              {data.dueDateLabel && (
                <div className="text-slate-600">Due: {data.dueDateLabel}</div>
              )}
              {showPaidStamp && (
                <div className="inline-block mt-1 border-2 border-teal-700 px-3 py-1 font-sans text-xs font-bold tracking-widest text-teal-800 uppercase">
                  PAID{data.paidAtLabel ? ` · ${data.paidAtLabel}` : ''}
                </div>
              )}
            </div>
          </div>

          {/* Bill To & Service Package */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Prepared For</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {data.clientName.trim() || 'Valued Client'}
              </div>
              {data.clientContact?.trim() && (
                <div className="text-xs text-slate-600 mt-0.5">{data.clientContact.trim()}</div>
              )}
              {data.clientAddress?.trim() && (
                <div className="text-xs text-slate-600">{data.clientAddress.trim()}</div>
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500">Service Package</div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {data.jobTitle} · {data.tierLabel}
              </div>
              {data.tierSummary && (
                <div className="mt-0.5 text-xs text-slate-600">{data.tierSummary}</div>
              )}
            </div>
          </div>

          {/* Itemized Lines */}
          <div className="border-t border-b border-slate-200 py-4 space-y-2.5 text-sm">
            {data.lineItems && data.lineItems.length > 0 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-500 pb-1 border-b border-slate-100">
                  <div className="col-span-6">Description</div>
                  <div className="col-span-2 text-right">Qty</div>
                  <div className="col-span-2 text-right">Rate</div>
                  <div className="col-span-2 text-right">Amount</div>
                </div>
                {data.lineItems.map((line) => {
                  const lineTotal = round2(line.quantity * line.unitPriceCAD);
                  return (
                    <div
                      key={line.id}
                      className="grid grid-cols-12 gap-2 items-baseline text-xs sm:text-sm"
                    >
                      <div className="col-span-6 text-slate-800">
                        {line.description}
                        {data.hstRegistered && !line.taxableHST && (
                          <span className="text-[11px] text-slate-500"> (no HST)</span>
                        )}
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                        {line.quantity}
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                        {formatCAD(line.unitPriceCAD)}
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatCAD(lineTotal)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              (() => {
                const items = data.customLineItems || [];
                const customSum = items.reduce((s, x) => s + x.amountCAD, 0);
                const canItemize = items.length > 0 && data.preTaxSubtotal >= customSum;
                const basePackageAmount = canItemize
                  ? data.preTaxSubtotal - customSum
                  : data.preTaxSubtotal;

                return (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-700">
                        {data.jobTitle} ({data.tierLabel} · {data.hoursBilled} hrs estimated)
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {formatCAD(basePackageAmount)}
                      </span>
                    </div>
                    {items.length > 0 && canItemize && (
                      <div className="space-y-1.5 pt-1">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 text-xs text-slate-700"
                          >
                            <span>
                              {item.description}
                              {data.hstRegistered && !item.taxableHST ? ' (no HST)' : ''}
                            </span>
                            <span className="font-mono tabular-nums text-slate-900">
                              {formatCAD(item.amountCAD)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {items.length > 0 && !canItemize && (
                      <div className="text-xs text-slate-500">
                        Custom line items included:{' '}
                        {items
                          .map((item) => `${item.description} (${formatCAD(item.amountCAD)})`)
                          .join(', ')}
                      </div>
                    )}
                  </>
                );
              })()
            )}

            {data.addonsSummary.length > 0 && (
              <div className="text-xs text-slate-500 pt-1">
                Included scope add-ons: {data.addonsSummary.join(', ')}
              </div>
            )}
            {data.notes && (
              <div className="text-xs text-slate-600 pt-1">Notes: {data.notes}</div>
            )}
          </div>

          {/* Totals, Discounts, Payments & Balance Due */}
          <div className="space-y-2 text-sm max-w-xs ml-auto">
            {data.discountAmount !== undefined && data.discountAmount > 0 && (
              <div className="flex items-center justify-between text-teal-800 text-xs">
                <span>Discount{data.discountLabel ? ` (${data.discountLabel})` : ''}</span>
                <span className="font-mono tabular-nums">− {formatCAD(data.discountAmount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCAD(data.preTaxSubtotal)}</span>
            </div>
            {data.hstRegistered ? (
              <div className="flex items-center justify-between text-slate-600">
                <span>Ontario HST (13%)</span>
                <span className="font-mono tabular-nums">{formatCAD(data.hstCharged)}</span>
              </div>
            ) : (
              <div className="text-xs text-slate-500 text-right">
                Small supplier — no HST charged
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Total (CAD)</span>
              <span className="font-mono tabular-nums">{formatCAD(data.clientTotal)}</span>
            </div>

            {paidAmount > 0 && (
              <>
                <div className="flex items-center justify-between text-xs text-teal-800">
                  <span>Payments Received</span>
                  <span className="font-mono tabular-nums">− {formatCAD(paidAmount)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                  <span>Balance Due</span>
                  <span className="font-mono tabular-nums">{formatCAD(remaining)}</span>
                </div>
              </>
            )}
          </div>

          {/* Recorded Payments Breakdown */}
          {data.payments && data.payments.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">Payments Recorded</div>
              {data.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-slate-700">
                  <span>
                    {p.dateISO} · {p.method}
                    {p.senderMemo ? ` (${p.senderMemo})` : ''}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatCAD(p.amountCAD)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Payment Instructions */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900">
                {showPaidStamp ? 'Payment Confirmation' : 'Accepted Payment Methods'}
              </div>
              {!showPaidStamp && (
                <div className="font-mono text-slate-800">
                  Balance Due: <strong>{formatCAD(remaining)} CAD</strong> · Ref{' '}
                  <strong>{data.refCode}</strong>
                </div>
              )}
            </div>
            {showPaidStamp ? (
              <div>
                Thank you! Paid in full ({formatCAD(data.clientTotal)} CAD). Reference: {data.refCode}.
              </div>
            ) : enabledMethods.length === 0 ? (
              <div>
                Please contact {profile.businessName.trim() || 'us'} for payment details and quote{' '}
                <strong className="font-mono">{data.refCode}</strong>.
              </div>
            ) : (
              <>
                <ul className="space-y-1.5">
                  {enabledMethods.map((method) => {
                    const info = formatPaymentMethodDetail(method, profile, data.refCode);
                    return (
                      <li key={method} className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2">
                        <span className="font-semibold text-slate-900 shrink-0">{info.title}:</span>
                        <span className="text-slate-700">{info.detail}</span>
                      </li>
                    );
                  })}
                </ul>
                {profile.defaultPaymentNote?.trim() && (
                  <div className="text-slate-500 pt-1 border-t border-slate-200/70">
                    {profile.defaultPaymentNote.trim()}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
