'use client';
// ============================================================
// Jascube HMS — Billing Page
// Connected to: /billing/:id/folio · /billing/invoice · /billing/payment
// ============================================================

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { billingApi, bookingsApi, type Invoice } from '@/lib/api/client';
import { format, parseISO } from 'date-fns';
import { useSearchParams } from 'next/navigation';

const PAY_STATUS: Record<string, { label: string; pill: string }> = {
  UNPAID:   { label: 'Unpaid',   pill: 'pill-danger'  },
  PARTIAL:  { label: 'Partial',  pill: 'pill-warning' },
  PAID:     { label: 'Paid',     pill: 'pill-success' },
  REFUNDED: { label: 'Refunded', pill: 'pill-muted'   },
};

export default function BillingPage() {
  const params = useSearchParams();
  const qc     = useQueryClient();
  const [activeBookingId, setActiveBookingId] = useState<string>(params.get('bookingId') ?? '');
  const [payAmount, setPayAmount]   = useState('');
  const [payMethod, setPayMethod]   = useState('CASH');
  const [payRef, setPayRef]         = useState('');
  const [showPay, setShowPay]       = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const { data: invoices, isLoading: invoicesLoading } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => billingApi.getInvoices({ limit: 20 }).then(r => r.data),
  });

  const { data: folio } = useQuery({
    queryKey: ['folio', activeBookingId],
    queryFn: () => billingApi.getFolio(activeBookingId).then(r => r.data),
    enabled: !!activeBookingId,
  });

  const generateMut = useMutation({
    mutationFn: (bookingId: string) => billingApi.generateInvoice(bookingId),
    onSuccess: () => { toast.success('Invoice generated'); qc.invalidateQueries({ queryKey: ['invoices'] }); },
    onError:   (e: any) => toast.error(e?.response?.data?.message ?? 'Failed'),
  });

  const payMut = useMutation({
    mutationFn: billingApi.recordPayment,
    onSuccess: () => {
      toast.success('Payment recorded');
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['folio'] });
      setShowPay(false); setPayAmount(''); setPayRef(''); setSelectedInvoice(null);
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Payment failed'),
  });

  const fmtNgn  = (v?: number) => v != null ? `₦${Number(v).toLocaleString()}` : '—';
  const fmtDate = (d?: string) => { try { return format(parseISO(d!), 'MMM d, yyyy'); } catch { return d ?? '—'; } };

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Billing & Payments</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Folio management, invoices, and payment processing</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: activeBookingId ? '1fr 360px' : '1fr', gap: 20 }}>

        {/* Invoice list */}
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center' }}>
            <input className="input" style={{ maxWidth: 260 }} placeholder="Enter Booking ID to view folio…"
                   value={activeBookingId} onChange={e => setActiveBookingId(e.target.value)} />
          </div>

          <div className="table-container">
            <div className="table-head-row" style={{ gridTemplateColumns: '110px 1fr 120px 120px 90px 80px' }}>
              <span>Invoice #</span><span>Guest</span><span>Total</span><span>Balance</span><span>Due</span><span>Status</span>
            </div>
            {invoicesLoading ? (
              Array(6).fill(0).map((_, i) => (
                <div key={i} className="table-data-row" style={{ gridTemplateColumns: '110px 1fr 120px 120px 90px 80px' }}>
                  {Array(6).fill(0).map((_, j) => <div key={j} className="skeleton" style={{ height: 14 }} />)}
                </div>
              ))
            ) : invoices?.data.map((inv: Invoice) => {
              const sm = PAY_STATUS[inv.status] ?? PAY_STATUS.UNPAID;
              return (
                <div key={inv.id} className="table-data-row"
                     style={{ gridTemplateColumns: '110px 1fr 120px 120px 90px 80px' }}
                     onClick={() => { setSelectedInvoice(inv); setShowPay(inv.status !== 'PAID'); }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>{inv.invoiceNumber}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Booking invoice</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', fontSize: 13 }}>{fmtNgn(inv.totalNgn)}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: inv.balanceNgn > 0 ? 'var(--danger)' : 'var(--success)', fontSize: 13 }}>{fmtNgn(inv.balanceNgn)}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{inv.dueDate ? fmtDate(inv.dueDate) : '—'}</span>
                  <span><span className={`pill ${sm.pill}`}>{sm.label}</span></span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Folio panel */}
        {activeBookingId && folio && (
          <div>
            <div className="card card-gold" style={{ padding: '20px 22px' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 400, margin: '0 0 16px' }}>
                Folio — {folio.booking?.guest?.firstName} {folio.booking?.guest?.lastName}
              </h3>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 16, fontFamily: 'var(--font-mono)' }}>
                Room {folio.booking?.room?.number} · {folio.booking?.bookingRef}
              </div>

              {/* Items */}
              <div style={{ marginBottom: 16 }}>
                {folio.booking?.folioItems?.map((item: any) => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
                    <div>
                      <div style={{ color: 'var(--text-primary)' }}>{item.description}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {item.quantity}× ₦{Number(item.unitPrice).toLocaleString()} + VAT ₦{Number(item.vatAmount).toLocaleString()}
                      </div>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', fontWeight: 500 }}>
                      {fmtNgn(item.totalPrice + item.vatAmount)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              {[
                { label: 'Subtotal', value: fmtNgn(folio.subtotal) },
                { label: 'VAT (7.5%)', value: fmtNgn(folio.vatTotal) },
                { label: 'Total', value: fmtNgn(folio.total), bold: true },
                { label: 'Paid', value: fmtNgn(folio.paid), color: 'var(--success)' },
                { label: 'Balance Due', value: fmtNgn(folio.balance), color: folio.balance > 0 ? 'var(--danger)' : 'var(--success)', bold: true },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-soft)', fontSize: row.bold ? 15 : 13 }}>
                  <span style={{ color: row.bold ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: row.bold ? 600 : 400 }}>{row.label}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: row.color ?? (row.bold ? 'var(--gold)' : 'var(--text-primary)'), fontWeight: row.bold ? 700 : 500 }}>{row.value}</span>
                </div>
              ))}

              <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
                <button className="btn btn-primary" style={{ flex: 1 }}
                        onClick={() => { setSelectedInvoice(null); setShowPay(true); }}>
                  Process Payment
                </button>
                <button className="btn btn-ghost" onClick={() => generateMut.mutate(activeBookingId)}>
                  {generateMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Invoice'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Payment modal */}
      {showPay && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
             onClick={e => { if (e.target === e.currentTarget) setShowPay(false); }}>
          <div className="card" style={{ width: '100%', maxWidth: 400, padding: 28 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 400, margin: 0 }}>Record Payment</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowPay(false)}>✕</button>
            </div>

            {selectedInvoice && (
              <div style={{ padding: '10px 14px', background: 'var(--surface-3)', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
                <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Invoice {selectedInvoice.invoiceNumber}</div>
                <div style={{ color: 'var(--danger)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>Balance: {fmtNgn(selectedInvoice.balanceNgn)}</div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Amount (₦)</label>
                <input className="input" type="number" placeholder="0" value={payAmount} onChange={e => setPayAmount(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Method</label>
                <select className="input" value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card (POS)</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="STRIPE">Stripe Online</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Reference</label>
                <input className="input" placeholder="Receipt / transaction ref…" value={payRef} onChange={e => setPayRef(e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setShowPay(false)}>Cancel</button>
              <button className="btn btn-primary"
                      disabled={!payAmount || !selectedInvoice || payMut.isPending}
                      onClick={() => {
                        if (!selectedInvoice) return;
                        payMut.mutate({
                          invoiceId: selectedInvoice.id,
                          amountNgn: parseFloat(payAmount),
                          method: payMethod,
                          reference: payRef || undefined,
                        });
                      }}>
                {payMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Confirm Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
