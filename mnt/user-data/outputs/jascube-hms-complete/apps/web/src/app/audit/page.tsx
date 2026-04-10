'use client';
// ============================================================
// Jascube HMS — Audit Log Page
// Connected to GET /audit and GET /audit/verify
// Immutable SHA-256 chained entries with integrity verification
// ============================================================

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast }  from 'sonner';
import { auditApi, type AuditLogEntry } from '@/lib/api/client';
import { format, parseISO } from 'date-fns';

const ACTION_META: Record<string, { label: string; pill: string }> = {
  CREATE:        { label: 'Create',   pill: 'pill-success' },
  UPDATE:        { label: 'Update',   pill: 'pill-info'    },
  DELETE:        { label: 'Delete',   pill: 'pill-danger'  },
  LOGIN:         { label: 'Login',    pill: 'pill-gold'    },
  LOGOUT:        { label: 'Logout',   pill: 'pill-muted'   },
  CHECKIN:       { label: 'Check-in', pill: 'pill-success' },
  CHECKOUT:      { label: 'Check-out',pill: 'pill-warning' },
  PAYMENT:       { label: 'Payment',  pill: 'pill-gold'    },
  ROLE_CHANGE:   { label: 'Role Δ',   pill: 'pill-danger'  },
  SETTING_CHANGE:{ label: 'Setting',  pill: 'pill-warning' },
  IOT_COMMAND:   { label: 'IoT Cmd',  pill: 'pill-info'    },
};

export default function AuditPage() {
  const [page, setPage]     = useState(1);
  const [entity, setEntity] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', { page, entity }],
    queryFn:  () => auditApi.list({ page, limit: 30, entity: entity || undefined }).then(r => r.data),
  });

  const verifyMut = useMutation({
    mutationFn: auditApi.verifyChain,
    onSuccess: (res) => {
      const result = res.data;
      if (result.valid) {
        toast.success(`Chain integrity verified — ${result.checkedCount} entries checked ✓`);
      } else {
        toast.error(`Chain broken at entry ${result.brokenAt} after ${result.checkedCount} entries`);
      }
      setVerifying(false);
    },
    onError: () => { toast.error('Verification failed'); setVerifying(false); },
  });

  const fmtTs = (ts: string) => {
    try { return format(parseISO(ts), 'MMM d, HH:mm:ss'); } catch { return ts; }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Audit Log</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>
            Immutable, SHA-256 chained tamper-evident event history
          </p>
        </div>
        <button
          className="btn btn-ghost"
          disabled={verifyMut.isPending}
          onClick={() => { setVerifying(true); verifyMut.mutate(); }}
        >
          {verifyMut.isPending ? (
            <><span className="spinner" style={{ width: 14, height: 14 }} /> Verifying…</>
          ) : (
            <><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1l1.5 3.5L13 5l-3.5 3 1 4.5L7 10.5 3.5 12.5l1-4.5L1 5l4.5-.5L7 1z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg> Verify Chain</>
          )}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <select className="input" style={{ maxWidth: 180 }} value={entity} onChange={e => { setEntity(e.target.value); setPage(1); }}>
          <option value="">All entities</option>
          {['bookings','payments','users','rooms','guests','housekeeping_tasks','auth'].map(e => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </div>

      {/* Chain integrity banner */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 16px', marginBottom: 16,
        background: 'rgba(62,207,142,0.06)', border: '1px solid rgba(62,207,142,0.2)',
        borderRadius: 'var(--r-md)', fontSize: 12.5, color: 'var(--success)',
      }}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M5 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM9 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" stroke="currentColor" strokeWidth="1.2"/></svg>
        Audit entries are SHA-256 chained — each hash covers the previous entry + current payload.
        Tampering with any record breaks the chain.
      </div>

      {/* Table */}
      <div className="table-container">
        <div className="table-head-row" style={{ gridTemplateColumns: '140px 120px 80px 1fr 130px 90px' }}>
          <span>Timestamp</span><span>Actor</span><span>Action</span><span>Event</span><span>IP Address</span><span>Hash</span>
        </div>

        {isLoading ? (
          Array(10).fill(0).map((_, i) => (
            <div key={i} className="table-data-row" style={{ gridTemplateColumns: '140px 120px 80px 1fr 130px 90px' }}>
              {Array(6).fill(0).map((_, j) => <div key={j} className="skeleton" style={{ height: 14 }} />)}
            </div>
          ))
        ) : data?.data.map((entry: AuditLogEntry) => {
          const am = ACTION_META[entry.action] ?? { label: entry.action, pill: 'pill-muted' };
          const isExpanded = expanded === entry.id;
          return (
            <div key={entry.id}>
              <div className="table-data-row"
                   style={{ gridTemplateColumns: '140px 120px 80px 1fr 130px 90px' }}
                   onClick={() => setExpanded(isExpanded ? null : entry.id)}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>{fmtTs(entry.timestamp)}</span>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{entry.actor?.name ?? entry.actorEmail ?? 'System'}</span>
                <span><span className={`pill ${am.pill}`} style={{ fontSize: 10 }}>{am.label}</span></span>
                <span style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                  {entry.entity}
                  {entry.entityId ? <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11, marginLeft: 6 }}>{entry.entityId.slice(0, 8)}…</span> : null}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>{entry.ipAddress ?? '—'}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }} title={entry.hash}>
                  {entry.hash.slice(0, 8)}…
                </span>
              </div>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                  style={{ padding: '12px 20px', background: 'var(--surface-3)', borderBottom: '1px solid var(--border-soft)' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Full Hash (SHA-256)</div>
                      <code style={{ fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>{entry.hash}</code>
                    </div>
                    {entry.newData && (
                      <div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>New Data</div>
                        <pre style={{ fontSize: 11, color: 'var(--text-secondary)', margin: 0, overflow: 'auto', maxHeight: 120 }}>
                          {JSON.stringify(entry.newData, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          );
        })}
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
  );
}
