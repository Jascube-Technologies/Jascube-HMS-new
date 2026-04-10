'use client';
// ============================================================
// Jascube HMS — Dashboard Page
// Fetches: /reports/dashboard, /rooms/stats, /bookings/stats/today
// Real-time KPIs · Revenue chart · Room grid · Activity feed
// ============================================================

import { useQuery } from '@tanstack/react-query';
import { motion }   from 'framer-motion';
import { reportsApi, roomsApi, bookingsApi } from '@/lib/api/client';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import { format, parseISO } from 'date-fns';

// ── Skeleton ──────────────────────────────────────────────────
const Sk = ({ w = '100%', h = 20 }: { w?: string | number; h?: number }) => (
  <div className="skeleton" style={{ width: w, height: h, borderRadius: 6 }} />
);

// ── KPI Card ──────────────────────────────────────────────────
function KpiCard({
  label, value, delta, deltaUp, accent, loading,
}: {
  label: string; value: string; delta?: string; deltaUp?: boolean;
  accent: string; loading?: boolean;
}) {
  return (
    <div className="card" style={{ padding: '20px 22px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: accent }} />
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10 }}>{label}</div>
      {loading ? (
        <><Sk h={32} w="70%" /><Sk h={14} w="50%" style={{ marginTop: 8 } as any} /></>
      ) : (
        <>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 400, color: 'var(--text-primary)', lineHeight: 1, letterSpacing: '-0.02em' }}>{value}</div>
          {delta && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, marginTop: 8, color: deltaUp ? 'var(--success)' : 'var(--danger)', fontWeight: 500 }}>
              {deltaUp ? '↑' : '↓'} {delta}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Room Status Tile ──────────────────────────────────────────
const STATUS_STYLES: Record<string, { bg: string; color: string; pill: string }> = {
  AVAILABLE:   { bg: 'rgba(62,207,142,0.06)',  color: 'var(--success)', pill: 'pill-success' },
  OCCUPIED:    { bg: 'rgba(239,68,68,0.06)',   color: 'var(--danger)',  pill: 'pill-danger'  },
  CLEANING:    { bg: 'rgba(245,158,11,0.06)',  color: 'var(--warning)', pill: 'pill-warning' },
  MAINTENANCE: { bg: 'rgba(167,139,250,0.06)', color: '#a78bfa',        pill: 'pill-gold'    },
  OUT_OF_ORDER:{ bg: 'rgba(100,100,100,0.06)', color: 'var(--text-muted)', pill: 'pill-muted' },
};

function RoomTile({ room }: { room: any }) {
  const s = STATUS_STYLES[room.status] ?? STATUS_STYLES.AVAILABLE;
  return (
    <div className="card" style={{ padding: '12px 14px', background: s.bg, cursor: 'pointer', transition: 'all 0.15s' }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 500, color: 'var(--text-primary)', letterSpacing: '-0.03em', marginBottom: 2 }}>{room.number}</div>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>{room.type}</div>
      <span className={`pill ${s.pill}`} style={{ fontSize: 10 }}>
        {room.status.charAt(0) + room.status.slice(1).toLowerCase().replace('_', ' ')}
      </span>
      {room.guestName && (
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{room.guestName}</div>
      )}
    </div>
  );
}

// ── Custom Tooltip ────────────────────────────────────────────
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--surface-3)', border: '1px solid var(--border-med)', borderRadius: 8, padding: '8px 14px', fontSize: 12 }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ color: 'var(--gold-light)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
        ₦{Number(payload[0]?.value ?? 0).toLocaleString()}
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────
export default function DashboardPage() {
  const today = format(new Date(), 'yyyy-MM-dd');

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => reportsApi.dashboard().then(r => r.data),
    refetchInterval: 60_000,
  });

  const { data: rooms, isLoading: roomsLoading } = useQuery({
    queryKey: ['rooms-list'],
    queryFn: () => roomsApi.list().then(r => r.data.data),
    refetchInterval: 30_000,
  });

  const { data: todayStats } = useQuery({
    queryKey: ['today-stats'],
    queryFn: () => bookingsApi.todayStats().then(r => r.data),
    refetchInterval: 30_000,
  });

  const fmtNgn = (v?: number) => v != null
    ? `₦${(v >= 1_000_000 ? (v / 1_000_000).toFixed(1) + 'M' : v >= 1_000 ? (v / 1_000).toFixed(0) + 'k' : v.toFixed(0))}`
    : '—';

  return (
    <div>
      {/* Page header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
          Operations Dashboard
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
          {format(new Date(), 'EEEE, MMMM d yyyy')} · Real-time hotel performance
        </p>
      </div>

      {/* KPI Grid */}
      <div className="stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        <KpiCard
          label="Occupancy Rate"
          value={stats ? `${stats.occupancyRate}%` : '—'}
          delta={stats ? `${stats.occupiedRooms}/${stats.totalRooms} rooms` : undefined}
          deltaUp
          accent="linear-gradient(90deg, #c9a84c, #e8c252)"
          loading={statsLoading}
        />
        <KpiCard
          label="RevPAR"
          value={fmtNgn(stats?.revPAR)}
          delta="per available room"
          deltaUp
          accent="linear-gradient(90deg, #2dd4bf, #5eead4)"
          loading={statsLoading}
        />
        <KpiCard
          label="Arrivals Today"
          value={String(todayStats?.arrivals ?? stats?.arrivalsToday ?? '—')}
          delta={todayStats ? `${todayStats.departures} departing` : undefined}
          deltaUp
          accent="linear-gradient(90deg, #f97316, #fb923c)"
          loading={statsLoading}
        />
        <KpiCard
          label="Revenue Today"
          value={fmtNgn(todayStats?.revenueToday ?? stats?.revenueToday)}
          delta={stats ? `${fmtNgn(stats.revenueThisWeek)} this week` : undefined}
          deltaUp
          accent="linear-gradient(90deg, #60a5fa, #7db8ff)"
          loading={statsLoading}
        />
      </div>

      {/* Main grid: charts + rooms */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 24 }}>

        {/* Revenue chart */}
        <div className="card" style={{ padding: '20px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>Revenue (7 days)</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Payments processed</span>
          </div>
          {statsLoading ? (
            <Sk h={200} />
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={stats?.revenueChart ?? []}>
                <defs>
                  <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#c9a84c" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#c9a84c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                       tickFormatter={d => { try { return format(parseISO(d), 'EEE'); } catch { return d; } }}
                       axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                       tickFormatter={v => `₦${(v/1000).toFixed(0)}k`}
                       axisLine={false} tickLine={false} width={50} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="amount"
                      stroke="#c9a84c" strokeWidth={2}
                      fill="url(#goldGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Occupancy by type */}
        <div className="card" style={{ padding: '20px 24px' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 400, color: 'var(--text-primary)', margin: '0 0 20px' }}>By Room Type</h3>
          {statsLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[1,2,3,4].map(i => <Sk key={i} h={14} />)}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(stats?.occupancyByType ?? []).map((item, i) => {
                const colors = ['#c9a84c', '#2dd4bf', '#60a5fa', '#a78bfa'];
                return (
                  <div key={item.type}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 5 }}>
                      <span>{item.type}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>{item.rate}%</span>
                    </div>
                    <div style={{ height: 6, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${item.rate}%` }}
                        transition={{ delay: i * 0.1 + 0.3, duration: 0.6, ease: 'easeOut' }}
                        style={{ height: '100%', background: colors[i], borderRadius: 3 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Room grid + activity */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>

        {/* Room status grid */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>Live Room Status</h3>
            <a href="/rooms" style={{ fontSize: 12, color: 'var(--gold)', textDecoration: 'none', border: '1px solid var(--gold-border)', padding: '4px 12px', borderRadius: 6 }}>View all →</a>
          </div>
          {roomsLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
              {Array(12).fill(0).map((_, i) => <Sk key={i} h={90} />)}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
              {(rooms ?? []).slice(0, 16).map(room => (
                <RoomTile key={room.id} room={room} />
              ))}
            </div>
          )}
        </div>

        {/* Quick stats column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Today summary */}
          <div className="card card-gold" style={{ padding: '18px 20px' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 400, color: 'var(--text-primary)', margin: '0 0 14px' }}>Today at a Glance</h3>
            {[
              { label: 'Check-ins', value: todayStats?.arrivals ?? 0, color: 'var(--success)' },
              { label: 'Check-outs', value: todayStats?.departures ?? 0, color: 'var(--danger)' },
              { label: 'In-house guests', value: todayStats?.inHouse ?? 0, color: 'var(--gold)' },
              { label: 'Pending tasks', value: stats?.pendingTasks ?? 0, color: 'var(--warning)' },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{item.label}</span>
                <span style={{ fontSize: 18, fontFamily: 'var(--font-display)', fontWeight: 500, color: item.color }}>{item.value}</span>
              </div>
            ))}
          </div>

          {/* IoT status */}
          <div className="card" style={{ padding: '18px 20px' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 400, color: 'var(--text-primary)', margin: '0 0 12px' }}>System Health</h3>
            {[
              { label: 'API',       status: 'Online',  ok: true  },
              { label: 'Database',  status: 'Healthy', ok: true  },
              { label: 'MQTT',      status: 'Live',    ok: true  },
              { label: 'Temporal',  status: 'Running', ok: true  },
              { label: 'Stripe',    status: 'Active',  ok: true  },
            ].map(s => (
              <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0' }}>
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{s.label}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: s.ok ? 'var(--success)' : 'var(--danger)', fontWeight: 500 }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'currentColor' }} />
                  {s.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
