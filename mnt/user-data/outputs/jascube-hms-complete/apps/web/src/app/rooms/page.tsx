'use client';
// ============================================================
// Jascube HMS — Rooms Page
// Connected to: GET /rooms · PATCH /rooms/:id/status
// Real-time occupancy · Filter by type/status · Status updates
// ============================================================

import { useState }                            from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence }              from 'framer-motion';
import { toast }                               from 'sonner';
import { roomsApi, type Room }                 from '@/lib/api/client';
import { useRole }                             from '@/store/auth.store';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; pill: string }> = {
  AVAILABLE:    { label: 'Available',    color: '#3ecf8e', bg: 'rgba(62,207,142,0.08)',   pill: 'pill-success' },
  OCCUPIED:     { label: 'Occupied',     color: '#ef4444', bg: 'rgba(239,68,68,0.08)',    pill: 'pill-danger'  },
  CLEANING:     { label: 'Cleaning',     color: '#f59e0b', bg: 'rgba(245,158,11,0.08)',   pill: 'pill-warning' },
  MAINTENANCE:  { label: 'Maintenance',  color: '#a78bfa', bg: 'rgba(167,139,250,0.08)', pill: 'pill-gold'    },
  OUT_OF_ORDER: { label: 'Out of Order', color: '#6b7280', bg: 'rgba(107,114,128,0.08)', pill: 'pill-muted'   },
};

const TYPE_CFG: Record<string, { label: string; rate: string }> = {
  STANDARD:   { label: 'Standard',   rate: '₦85k/night'  },
  DELUXE:     { label: 'Deluxe',     rate: '₦140k/night' },
  SUITE:      { label: 'Suite',      rate: '₦240k/night' },
  PENTHOUSE:  { label: 'Penthouse',  rate: '₦480k/night' },
};

function RoomCard({ room, onSelect }: { room: Room; onSelect: (r: Room) => void }) {
  const s = STATUS_CFG[room.status] ?? STATUS_CFG.AVAILABLE;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      onClick={() => onSelect(room)}
      style={{
        background: s.bg,
        border: `1px solid ${s.color}30`,
        borderRadius: 'var(--r-lg)',
        padding: '14px 16px',
        cursor: 'pointer',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Floor indicator stripe */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 2,
        background: s.color, opacity: 0.6,
      }} />

      <div style={{
        fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 500,
        color: 'var(--text-primary)', letterSpacing: '-0.04em', lineHeight: 1, marginBottom: 3,
      }}>
        {room.number}
      </div>
      <div style={{
        fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase',
        letterSpacing: '0.6px', marginBottom: 10,
      }}>
        Floor {room.floor} · {TYPE_CFG[room.type]?.label ?? room.type}
      </div>

      <span className={`pill ${s.pill}`} style={{ fontSize: 10, padding: '2px 8px' }}>
        {s.label}
      </span>

      <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
        {room.amenities?.slice(0, 3).map(a => (
          <span key={a} style={{
            fontSize: 9, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)',
            padding: '2px 6px', borderRadius: 4, letterSpacing: '0.3px',
          }}>{a}</span>
        ))}
      </div>
    </motion.div>
  );
}

export default function RoomsPage() {
  const qc           = useQueryClient();
  const { isAdmin }  = useRole();
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType,   setFilterType]   = useState('');
  const [filterFloor,  setFilterFloor]  = useState('');
  const [selected,     setSelected]     = useState<Room | null>(null);
  const [newStatus,    setNewStatus]    = useState('');
  const [statusNote,   setStatusNote]   = useState('');

  const { data: roomData, isLoading } = useQuery({
    queryKey: ['rooms', { filterStatus, filterType }],
    queryFn: () => roomsApi.list({
      status: filterStatus || undefined,
      type: filterType || undefined,
    }).then(r => r.data),
    refetchInterval: 20_000,
  });

  const rooms = roomData?.data ?? [];

  const updateStatus = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) =>
      roomsApi.updateStatus(id, status, notes),
    onSuccess: (_, vars) => {
      toast.success(`Room ${selected?.number} → ${STATUS_CFG[vars.status]?.label}`);
      qc.invalidateQueries({ queryKey: ['rooms'] });
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setSelected(null);
      setNewStatus('');
      setStatusNote('');
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Update failed'),
  });

  // Counts
  const counts = Object.keys(STATUS_CFG).reduce((acc, s) => {
    acc[s] = rooms.filter(r => r.status === s).length;
    return acc;
  }, {} as Record<string, number>);

  const filtered = rooms.filter(r =>
    (!filterFloor || String(r.floor) === filterFloor)
  );

  const floors = [...new Set(rooms.map(r => r.floor))].sort();

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Room Management</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Full property inventory · {rooms.length} rooms</p>
      </div>

      {/* Summary bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 24 }}>
        {Object.entries(STATUS_CFG).map(([key, cfg]) => (
          <div
            key={key}
            onClick={() => setFilterStatus(filterStatus === key ? '' : key)}
            style={{
              background: filterStatus === key ? cfg.bg : 'var(--surface-2)',
              border: `1px solid ${filterStatus === key ? cfg.color + '50' : 'var(--border-soft)'}`,
              borderRadius: 'var(--r-md)', padding: '12px 16px', cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{cfg.label}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 500, color: cfg.color, letterSpacing: '-0.03em' }}>
              {counts[key] ?? 0}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        <select className="input" style={{ maxWidth: 140 }} value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All types</option>
          {Object.entries(TYPE_CFG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 120 }} value={filterFloor} onChange={e => setFilterFloor(e.target.value)}>
          <option value="">All floors</option>
          {floors.map(f => <option key={f} value={String(f)}>Floor {f}</option>)}
        </select>
        {(filterStatus || filterType || filterFloor) && (
          <button className="btn btn-ghost btn-sm" onClick={() => { setFilterStatus(''); setFilterType(''); setFilterFloor(''); }}>
            Clear filters
          </button>
        )}
      </div>

      {/* Room grid */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12 }}>
          {Array(24).fill(0).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 110, borderRadius: 'var(--r-lg)' }} />
          ))}
        </div>
      ) : (
        <AnimatePresence>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12 }}>
            {filtered.map(room => (
              <RoomCard key={room.id} room={room} onSelect={r => { setSelected(r); setNewStatus(r.status); }} />
            ))}
          </div>
        </AnimatePresence>
      )}

      {filtered.length === 0 && !isLoading && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)', fontSize: 14 }}>
          No rooms match the current filters
        </div>
      )}

      {/* Room detail / status update modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => e.target === e.currentTarget && setSelected(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }} transition={{ duration: 0.2 }}
              className="card" style={{ width: '100%', maxWidth: 440, padding: 28 }}
            >
              {/* Room header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 40, fontWeight: 400, color: 'var(--text-primary)', letterSpacing: '-0.04em', lineHeight: 1 }}>
                    {selected.number}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                    Floor {selected.floor} · {TYPE_CFG[selected.type]?.label} · {TYPE_CFG[selected.type]?.rate}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>✕</button>
              </div>

              {/* Details grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                {[
                  { label: 'Max Occupancy', value: `${selected.maxOccupancy} guests` },
                  { label: 'Base Rate',     value: `₦${Number(selected.baseRateNgn).toLocaleString()}/night` },
                  { label: 'Current Status', value: STATUS_CFG[selected.status]?.label ?? selected.status },
                  { label: 'Active', value: selected.isActive ? 'Yes' : 'No' },
                ].map(row => (
                  <div key={row.label} style={{ background: 'var(--surface-3)', borderRadius: 'var(--r-sm)', padding: '10px 12px' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 4 }}>{row.label}</div>
                    <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>{row.value}</div>
                  </div>
                ))}
              </div>

              {/* Amenities */}
              {selected.amenities?.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 8 }}>Amenities</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {selected.amenities.map(a => (
                      <span key={a} style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-3)', padding: '4px 10px', borderRadius: 20, border: '1px solid var(--border-soft)' }}>{a}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Status update (admin only) */}
              {isAdmin && (
                <div style={{ borderTop: '1px solid var(--border-soft)', paddingTop: 18 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 10 }}>Update Status</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <select className="input" value={newStatus} onChange={e => setNewStatus(e.target.value)}>
                      {Object.entries(STATUS_CFG).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                    <input className="input" placeholder="Notes (optional)…" value={statusNote} onChange={e => setStatusNote(e.target.value)} />
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Cancel</button>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={newStatus === selected.status || updateStatus.isPending}
                        onClick={() => updateStatus.mutate({ id: selected.id, status: newStatus, notes: statusNote || undefined })}
                      >
                        {updateStatus.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Update Status'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
