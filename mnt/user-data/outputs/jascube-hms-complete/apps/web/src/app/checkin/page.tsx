'use client';
// ============================================================
// Jascube HMS — Check-in / Check-out Page
// Arrivals queue → POST /bookings/:id/check-in
// Departures queue → POST /bookings/:id/check-out
// Walk-in → POST /guests + POST /bookings → check-in immediately
// ============================================================

import { useState }                            from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm }                             from 'react-hook-form';
import { zodResolver }                         from '@hookform/resolvers/zod';
import { z }                                   from 'zod';
import { motion, AnimatePresence }             from 'framer-motion';
import { toast }                               from 'sonner';
import { bookingsApi, guestsApi, roomsApi, billingApi, type Booking } from '@/lib/api/client';
import { format, parseISO, isToday }           from 'date-fns';

const walkInSchema = z.object({
  firstName:   z.string().min(1, 'Required'),
  lastName:    z.string().min(1, 'Required'),
  email:       z.string().email().optional().or(z.literal('')),
  phone:       z.string().optional(),
  nationalId:  z.string().optional(),
  roomId:      z.string().min(1, 'Select a room'),
  nights:      z.coerce.number().min(1).default(1),
  adults:      z.coerce.number().min(1).default(1),
  gdprConsent: z.boolean().refine(v => v === true, 'GDPR consent required'),
});
type WalkInForm = z.infer<typeof walkInSchema>;

function BookingRow({ booking, action, onAction, loading }: {
  booking: Booking;
  action: 'check-in' | 'check-out';
  onAction: (id: string) => void;
  loading: boolean;
}) {
  const isCheckout = action === 'check-out';
  const fmtDate = (d: string) => { try { return format(parseISO(d), 'HH:mm'); } catch { return '—'; } };

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '1fr 80px 80px 90px 110px',
      alignItems: 'center', padding: '13px 20px',
      borderBottom: '1px solid var(--border-soft)',
      transition: 'background 0.1s', cursor: 'default',
    }}
      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
      onMouseLeave={e => (e.currentTarget.style.background = '')}>
      <div>
        <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 14 }}>
          {booking.guest?.firstName} {booking.guest?.lastName}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
          {booking.bookingRef}
        </div>
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Rm {booking.room?.number}</div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
        {isCheckout ? fmtDate(booking.checkOutDate) : fmtDate(booking.checkInDate)}
      </div>
      <div>
        {isCheckout && (
          <span style={{
            fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 600,
            color: booking.totalAmountNgn > 0 ? 'var(--danger)' : 'var(--success)',
          }}>
            ₦{Number(booking.totalAmountNgn).toLocaleString()}
          </span>
        )}
      </div>
      <div>
        <button
          className={`btn btn-sm ${isCheckout ? 'btn-danger-ghost' : 'btn-primary'}`}
          disabled={loading}
          onClick={() => onAction(booking.id)}
          style={{ width: '100%', justifyContent: 'center' }}
        >
          {loading ? <span className="spinner" style={{ width: 12, height: 12 }} /> : isCheckout ? 'Check-out' : 'Check-in'}
        </button>
      </div>
    </div>
  );
}

export default function CheckInPage() {
  const qc                = useQueryClient();
  const [tab, setTab]     = useState<'arrivals' | 'departures' | 'walkin'>('arrivals');
  const [processing, setProcessing] = useState<string | null>(null);

  const today = format(new Date(), 'yyyy-MM-dd');

  // Arrivals = CONFIRMED bookings checking in today
  const { data: arrivals, isLoading: arrivalsLoading } = useQuery({
    queryKey: ['bookings-arrivals'],
    queryFn: () => bookingsApi.list({ status: 'CONFIRMED', from: today, to: today, limit: 50 }).then(r => r.data.data),
    refetchInterval: 30_000,
  });

  // Departures = CHECKED_IN bookings checking out today
  const { data: departures, isLoading: departuresLoading } = useQuery({
    queryKey: ['bookings-departures'],
    queryFn: () => bookingsApi.list({ status: 'CHECKED_IN', limit: 50 }).then(r =>
      r.data.data.filter((b: Booking) => {
        try { return isToday(parseISO(b.checkOutDate)); } catch { return false; }
      })
    ),
    refetchInterval: 30_000,
  });

  // Available rooms for walk-in
  const { data: availableRooms } = useQuery({
    queryKey: ['rooms-available'],
    queryFn: () => roomsApi.list({ status: 'AVAILABLE' }).then(r => r.data.data),
  });

  const checkInMut = useMutation({
    mutationFn: (id: string) => bookingsApi.checkIn(id),
    onMutate: (id) => setProcessing(id),
    onSuccess: (_, id) => {
      toast.success('Guest checked in successfully');
      qc.invalidateQueries({ queryKey: ['bookings-arrivals'] });
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] });
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setProcessing(null);
    },
    onError: (e: any) => { toast.error(e?.response?.data?.message ?? 'Check-in failed'); setProcessing(null); },
  });

  const checkOutMut = useMutation({
    mutationFn: (id: string) => bookingsApi.checkOut(id),
    onMutate: (id) => setProcessing(id),
    onSuccess: () => {
      toast.success('Guest checked out — housekeeping task created');
      qc.invalidateQueries({ queryKey: ['bookings-departures'] });
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] });
      qc.invalidateQueries({ queryKey: ['rooms'] });
      setProcessing(null);
    },
    onError: (e: any) => { toast.error(e?.response?.data?.message ?? 'Check-out failed'); setProcessing(null); },
  });

  // Walk-in: create guest → create booking → check-in
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<WalkInForm>({
    resolver: zodResolver(walkInSchema),
    defaultValues: { nights: 1, adults: 1, gdprConsent: false },
  });

  const selectedRoom = availableRooms?.find(r => r.id === watch('roomId'));

  const walkInMut = useMutation({
    mutationFn: async (data: WalkInForm) => {
      // 1. Create guest
      const { data: guest } = await guestsApi.create({
        firstName:  data.firstName,
        lastName:   data.lastName,
        email:      data.email || undefined,
        phone:      data.phone || undefined,
        nationalId: data.nationalId || undefined,
        gdprConsent: data.gdprConsent,
      });

      // 2. Create booking
      const checkIn  = new Date();
      const checkOut = new Date();
      checkOut.setDate(checkOut.getDate() + data.nights);

      const { data: booking } = await bookingsApi.create({
        guestId:     guest.id,
        roomId:      data.roomId,
        checkInDate: checkIn.toISOString().split('T')[0],
        checkOutDate: checkOut.toISOString().split('T')[0],
        adults:      data.adults,
        source:      'walk-in',
      });

      // 3. Immediately check-in
      await bookingsApi.checkIn(booking.id);
      return booking;
    },
    onSuccess: (booking) => {
      toast.success(`${watch('firstName')} ${watch('lastName')} checked into Room ${booking.room?.number}`);
      reset();
      qc.invalidateQueries({ queryKey: ['rooms'] });
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setTab('arrivals');
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Walk-in failed'),
  });

  const tabStyle = (t: typeof tab) => ({
    padding: '8px 18px', borderRadius: 8, fontSize: 13.5, fontWeight: 500 as const,
    cursor: 'pointer' as const, border: 'none', fontFamily: 'var(--font-body)',
    background: tab === t ? 'var(--surface-3)' : 'none',
    color: tab === t ? 'var(--text-primary)' : 'var(--text-muted)',
    borderBottom: tab === t ? '2px solid var(--gold)' : '2px solid transparent',
    transition: 'all 0.15s',
  });

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Check-in / Check-out</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Process guest arrivals, departures, and walk-ins</p>
      </div>

      {/* Today summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
        {[
          { label: 'Arriving today', value: arrivals?.length ?? 0, color: 'var(--success)',  accent: 'rgba(62,207,142,0.15)' },
          { label: 'Departing today', value: departures?.length ?? 0, color: 'var(--danger)', accent: 'rgba(239,68,68,0.1)'   },
          { label: 'Available rooms', value: availableRooms?.length ?? 0, color: 'var(--gold)', accent: 'var(--gold-dim)'     },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: '16px 20px', background: s.accent, borderColor: 'transparent' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 400, color: s.color, letterSpacing: '-0.04em', lineHeight: 1 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 20, borderBottom: '1px solid var(--border-soft)' }}>
        <button style={tabStyle('arrivals')} onClick={() => setTab('arrivals')}>
          Arrivals {arrivals?.length ? `(${arrivals.length})` : ''}
        </button>
        <button style={tabStyle('departures')} onClick={() => setTab('departures')}>
          Departures {departures?.length ? `(${departures.length})` : ''}
        </button>
        <button style={tabStyle('walkin')} onClick={() => setTab('walkin')}>
          Walk-in Check-in
        </button>
      </div>

      <AnimatePresence mode="wait">
        {/* ── Arrivals ──────────────────────────────────── */}
        {tab === 'arrivals' && (
          <motion.div key="arrivals" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="table-container">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 80px 90px 110px', padding: '11px 20px', borderBottom: '1px solid var(--border-soft)', fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                <span>Guest</span><span>Room</span><span>ETA</span><span></span><span>Action</span>
              </div>
              {arrivalsLoading
                ? Array(4).fill(0).map((_, i) => <div key={i} style={{ height: 56, borderBottom: '1px solid var(--border-soft)' }} className="skeleton" />)
                : arrivals?.length === 0
                  ? <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>No arrivals scheduled for today</div>
                  : arrivals?.map(b => (
                    <BookingRow key={b.id} booking={b} action="check-in"
                      onAction={(id) => checkInMut.mutate(id)}
                      loading={processing === b.id && checkInMut.isPending} />
                  ))
              }
            </div>
          </motion.div>
        )}

        {/* ── Departures ────────────────────────────────── */}
        {tab === 'departures' && (
          <motion.div key="departures" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="table-container">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 80px 90px 110px', padding: '11px 20px', borderBottom: '1px solid var(--border-soft)', fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                <span>Guest</span><span>Room</span><span>Time</span><span>Balance</span><span>Action</span>
              </div>
              {departuresLoading
                ? Array(3).fill(0).map((_, i) => <div key={i} style={{ height: 56, borderBottom: '1px solid var(--border-soft)' }} className="skeleton" />)
                : departures?.length === 0
                  ? <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>No departures scheduled for today</div>
                  : departures?.map(b => (
                    <BookingRow key={b.id} booking={b} action="check-out"
                      onAction={(id) => checkOutMut.mutate(id)}
                      loading={processing === b.id && checkOutMut.isPending} />
                  ))
              }
            </div>
          </motion.div>
        )}

        {/* ── Walk-in ───────────────────────────────────── */}
        {tab === 'walkin' && (
          <motion.div key="walkin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div style={{ maxWidth: 680 }}>
              <form onSubmit={handleSubmit(d => walkInMut.mutate(d))}>
                <div className="card" style={{ padding: 24, marginBottom: 16 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--gold-dim)', border: '1px solid var(--gold-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--gold)', fontWeight: 700 }}>1</span>
                    Guest Details
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    {[
                      { label: 'First Name *', key: 'firstName', placeholder: 'John' },
                      { label: 'Last Name *',  key: 'lastName',  placeholder: 'Doe'  },
                      { label: 'Email',        key: 'email',     placeholder: 'guest@email.com', type: 'email' },
                      { label: 'Phone',        key: 'phone',     placeholder: '+234…' },
                      { label: 'ID / Passport', key: 'nationalId', placeholder: 'NIN / Passport No.' },
                    ].map(f => (
                      <div key={f.key} style={f.key === 'nationalId' ? { gridColumn: '1 / -1' } : {}}>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>{f.label}</label>
                        <input {...register(f.key as any)} className="input" placeholder={f.placeholder} type={f.type ?? 'text'} />
                        {(errors as any)[f.key] && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{(errors as any)[f.key]?.message}</p>}
                      </div>
                    ))}
                  </div>
                  {/* GDPR consent */}
                  <div style={{ marginTop: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <input {...register('gdprConsent')} type="checkbox" id="gdpr" style={{ marginTop: 3, accentColor: 'var(--gold)' }} />
                    <label htmlFor="gdpr" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, cursor: 'pointer' }}>
                      Guest consents to data processing per our Privacy Policy (GDPR/NDPR compliant)
                    </label>
                  </div>
                  {errors.gdprConsent && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.gdprConsent.message}</p>}
                </div>

                <div className="card" style={{ padding: 24, marginBottom: 16 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--gold-dim)', border: '1px solid var(--gold-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--gold)', fontWeight: 700 }}>2</span>
                    Room & Stay Details
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Room *</label>
                      <select {...register('roomId')} className="input">
                        <option value="">Select available room…</option>
                        {availableRooms?.map(r => (
                          <option key={r.id} value={r.id}>
                            Room {r.number} — {r.type} · ₦{Number(r.baseRateNgn).toLocaleString()}/night
                          </option>
                        ))}
                      </select>
                      {errors.roomId && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{errors.roomId.message}</p>}
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Nights *</label>
                      <input {...register('nights')} type="number" className="input" min={1} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Adults</label>
                      <input {...register('adults')} type="number" className="input" min={1} />
                    </div>
                  </div>

                  {/* Live cost preview */}
                  {selectedRoom && watch('nights') > 0 && (
                    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                      style={{ marginTop: 14, padding: '12px 16px', background: 'var(--gold-dim)', border: '1px solid var(--gold-border)', borderRadius: 'var(--r-md)', fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Estimated total ({watch('nights')} night{watch('nights') > 1 ? 's' : ''})</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)', fontWeight: 700 }}>
                          ₦{(Number(selectedRoom.baseRateNgn) * watch('nights') * 1.075).toLocaleString()}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Includes 7.5% VAT</div>
                    </motion.div>
                  )}
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={walkInMut.isPending}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  {walkInMut.isPending
                    ? <><span className="spinner" style={{ width: 16, height: 16 }} /> Processing check-in…</>
                    : 'Confirm Walk-in & Check-in'
                  }
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
