'use client';
// ============================================================
// Jascube HMS — Reservations Page
// Connected to GET/POST/PATCH /bookings · React Query + optimistic UI
// ============================================================

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { bookingsApi, roomsApi, guestsApi, type Booking } from '@/lib/api/client';
import { format, parseISO } from 'date-fns';

const STATUS_META: Record<string, { label: string; pill: string }> = {
  PENDING:     { label: 'Pending',     pill: 'pill-warning' },
  CONFIRMED:   { label: 'Confirmed',   pill: 'pill-info'    },
  CHECKED_IN:  { label: 'Checked-in',  pill: 'pill-success' },
  CHECKED_OUT: { label: 'Checked-out', pill: 'pill-muted'   },
  CANCELLED:   { label: 'Cancelled',   pill: 'pill-danger'  },
  NO_SHOW:     { label: 'No-show',     pill: 'pill-danger'  },
};

const newBookingSchema = z.object({
  guestId:         z.string().min(1, 'Select a guest'),
  roomId:          z.string().min(1, 'Select a room'),
  checkInDate:     z.string().min(1, 'Required'),
  checkOutDate:    z.string().min(1, 'Required'),
  adults:          z.coerce.number().min(1),
  children:        z.coerce.number().min(0).optional(),
  specialRequests: z.string().optional(),
  source:          z.string().optional(),
});
type NewBookingForm = z.infer<typeof newBookingSchema>;

export default function ReservationsPage() {
  const qc = useQueryClient();
  const [search, setSearch]     = useState('');
  const [status, setStatus]     = useState('');
  const [page, setPage]         = useState(1);
  const [showNew, setShowNew]   = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // ── Queries ─────────────────────────────────────────────
  const { data, isLoading } = useQuery({
    queryKey: ['bookings', { search, status, page }],
    queryFn:  () => bookingsApi.list({ search, status: status || undefined, page, limit: 15 }).then(r => r.data),
    placeholderData: prev => prev,
  });

  const { data: booking } = useQuery({
    queryKey: ['booking', selectedId],
    queryFn:  () => bookingsApi.get(selectedId!).then(r => r.data),
    enabled:  !!selectedId,
  });

  const { data: rooms }  = useQuery({ queryKey: ['rooms-available'], queryFn: () => roomsApi.list({ status: 'AVAILABLE' }).then(r => r.data.data) });
  const { data: guestsList } = useQuery({ queryKey: ['guests-list'], queryFn: () => guestsApi.list({ limit: 100 }).then(r => r.data.data) });

  // ── Mutations ────────────────────────────────────────────
  const createMut = useMutation({
    mutationFn: bookingsApi.create,
    onSuccess: () => {
      toast.success('Reservation created');
      qc.invalidateQueries({ queryKey: ['bookings'] });
      setShowNew(false);
      reset();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to create booking'),
  });

  const checkInMut = useMutation({
    mutationFn: (id: string) => bookingsApi.checkIn(id),
    onSuccess: () => { toast.success('Guest checked in'); qc.invalidateQueries({ queryKey: ['bookings'] }); qc.invalidateQueries({ queryKey: ['booking', selectedId] }); },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Check-in failed'),
  });

  const checkOutMut = useMutation({
    mutationFn: (id: string) => bookingsApi.checkOut(id),
    onSuccess: () => { toast.success('Guest checked out'); qc.invalidateQueries({ queryKey: ['bookings'] }); },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Check-out failed'),
  });

  const cancelMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => bookingsApi.cancel(id, reason),
    onSuccess: () => { toast.success('Booking cancelled'); qc.invalidateQueries({ queryKey: ['bookings'] }); },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Cancel failed'),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<NewBookingForm>({
    resolver: zodResolver(newBookingSchema),
    defaultValues: { adults: 1, children: 0 },
  });

  const onSubmit = (data: NewBookingForm) => createMut.mutate(data as any);

  const fmtDate = (d?: string) => { try { return format(parseISO(d!), 'MMM d, yyyy'); } catch { return d ?? '—'; } };
  const fmtNgn  = (v?: number) => v != null ? `₦${Number(v).toLocaleString()}` : '—';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: selectedId ? '1fr 380px' : '1fr', gap: 20 }}>

      {/* ── Left: List ──────────────────────────────────── */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Reservations</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Manage bookings and guest arrivals</p>
          </div>
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
            New Reservation
          </button>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search guest, booking ref…"
                 value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          <select className="input" style={{ maxWidth: 160 }} value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_META).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="table-container">
          <div className="table-head-row" style={{ gridTemplateColumns: '110px 1fr 70px 110px 110px 100px 90px' }}>
            <span>Ref</span><span>Guest</span><span>Room</span><span>Check-in</span><span>Check-out</span><span>Amount</span><span>Status</span>
          </div>

          {isLoading ? (
            Array(8).fill(0).map((_, i) => (
              <div key={i} className="table-data-row" style={{ gridTemplateColumns: '110px 1fr 70px 110px 110px 100px 90px' }}>
                {Array(7).fill(0).map((_, j) => <div key={j} className="skeleton" style={{ height: 16 }} />)}
              </div>
            ))
          ) : data?.data.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>No reservations found</div>
          ) : (
            data?.data.map(b => {
              const sm = STATUS_META[b.status] ?? STATUS_META.PENDING;
              return (
                <div key={b.id} className="table-data-row"
                     style={{ gridTemplateColumns: '110px 1fr 70px 110px 110px 100px 90px', background: selectedId === b.id ? 'rgba(201,168,76,0.06)' : undefined }}
                     onClick={() => setSelectedId(selectedId === b.id ? null : b.id)}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>{b.bookingRef}</span>
                  <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{b.guest?.firstName} {b.guest?.lastName}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{b.room?.number}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{fmtDate(b.checkInDate)}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{fmtDate(b.checkOutDate)}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)', fontWeight: 500, fontSize: 13 }}>{fmtNgn(b.totalAmountNgn)}</span>
                  <span><span className={`pill ${sm.pill}`}>{sm.label}</span></span>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {data && data.meta.pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{page} / {data.meta.pages}</span>
            <button className="btn btn-ghost btn-sm" disabled={page >= data.meta.pages} onClick={() => setPage(p => p + 1)}>Next →</button>
          </div>
        )}
      </div>

      {/* ── Right: Booking detail panel ─────────────────── */}
      <AnimatePresence>
        {selectedId && booking && (
          <motion.div
            initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.25 }}
          >
            <div className="card card-gold" style={{ padding: '20px 22px', position: 'sticky', top: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{booking.bookingRef}</div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 400, margin: 0 }}>
                    {booking.guest?.firstName} {booking.guest?.lastName}
                  </h3>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelectedId(null)}>✕</button>
              </div>

              {/* Detail rows */}
              {[
                { label: 'Room',       value: `${booking.room?.number} — ${booking.room?.type}` },
                { label: 'Check-in',   value: fmtDate(booking.checkInDate) },
                { label: 'Check-out',  value: fmtDate(booking.checkOutDate) },
                { label: 'Nights',     value: String(booking.totalNights) },
                { label: 'Adults',     value: String(booking.adults) + (booking.children ? ` + ${booking.children} children` : '') },
                { label: 'Status',     value: STATUS_META[booking.status]?.label ?? booking.status },
                { label: 'Total',      value: fmtNgn(booking.totalAmountNgn), highlight: true },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                  <span style={{ color: row.highlight ? 'var(--gold)' : 'var(--text-primary)', fontWeight: row.highlight ? 600 : 400, fontFamily: row.highlight ? 'var(--font-mono)' : 'inherit' }}>
                    {row.value}
                  </span>
                </div>
              ))}

              {booking.specialRequests && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--surface-3)', borderRadius: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.6px' }}>Special Requests</span>
                  <p style={{ margin: '4px 0 0' }}>{booking.specialRequests}</p>
                </div>
              )}

              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
                {booking.status === 'CONFIRMED' && (
                  <button className="btn btn-primary btn-sm"
                          disabled={checkInMut.isPending}
                          onClick={() => checkInMut.mutate(booking.id)}>
                    {checkInMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Check In'}
                  </button>
                )}
                {booking.status === 'CHECKED_IN' && (
                  <button className="btn btn-primary btn-sm"
                          disabled={checkOutMut.isPending}
                          onClick={() => checkOutMut.mutate(booking.id)}>
                    {checkOutMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Check Out'}
                  </button>
                )}
                {['CONFIRMED', 'PENDING', 'CHECKED_IN'].includes(booking.status) && (
                  <button className="btn btn-danger-ghost btn-sm"
                          disabled={cancelMut.isPending}
                          onClick={() => {
                            const reason = prompt('Cancellation reason?');
                            if (reason) cancelMut.mutate({ id: booking.id, reason });
                          }}>
                    Cancel
                  </button>
                )}
                <a href={`/billing?bookingId=${booking.id}`} className="btn btn-ghost btn-sm">View Folio</a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── New Booking Modal ─────────────────────────────── */}
      <AnimatePresence>
        {showNew && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => e.target === e.currentTarget && setShowNew(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }} transition={{ duration: 0.2 }}
              className="card" style={{ width: '100%', maxWidth: 520, padding: 28 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 400, margin: 0 }}>New Reservation</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => setShowNew(false)}>✕</button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {/* Guest select */}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Guest *</label>
                    <select {...register('guestId')} className="input">
                      <option value="">Select guest…</option>
                      {guestsList?.map(g => <option key={g.id} value={g.id}>{g.firstName} {g.lastName} {g.phone ? `· ${g.phone}` : ''}</option>)}
                    </select>
                    {errors.guestId && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.guestId.message}</p>}
                  </div>

                  {/* Room select */}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Room *</label>
                    <select {...register('roomId')} className="input">
                      <option value="">Select available room…</option>
                      {rooms?.map(r => <option key={r.id} value={r.id}>Room {r.number} — {r.type} (₦{Number(r.baseRateNgn).toLocaleString()}/night)</option>)}
                    </select>
                    {errors.roomId && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.roomId.message}</p>}
                  </div>

                  {/* Dates */}
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Check-in *</label>
                    <input {...register('checkInDate')} type="date" className="input" min={new Date().toISOString().split('T')[0]} />
                    {errors.checkInDate && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.checkInDate.message}</p>}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Check-out *</label>
                    <input {...register('checkOutDate')} type="date" className="input" />
                    {errors.checkOutDate && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.checkOutDate.message}</p>}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Adults</label>
                    <input {...register('adults')} type="number" className="input" min={1} defaultValue={1} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Children</label>
                    <input {...register('children')} type="number" className="input" min={0} defaultValue={0} />
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Special Requests</label>
                    <textarea {...register('specialRequests')} className="input" rows={2} style={{ resize: 'none' }} placeholder="Dietary, accessibility, preferences…" />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost" onClick={() => { setShowNew(false); reset(); }}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createMut.isPending}>
                    {createMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Create Reservation'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
