'use client';
// ============================================================
// Jascube HMS — Users & RBAC Page
// Connected to GET /users · POST /users · PATCH /users/:id
// Permission matrix · Invite flow · Keycloak sync status
// ============================================================

import { useState }                            from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm }                             from 'react-hook-form';
import { zodResolver }                         from '@hookform/resolvers/zod';
import { z }                                   from 'zod';
import { motion, AnimatePresence }             from 'framer-motion';
import { toast }                               from 'sonner';
import { usersApi, type User }                 from '@/lib/api/client';
import { useAuthStore }                        from '@/store/auth.store';
import { format, parseISO }                    from 'date-fns';

const ROLE_META = {
  SUPERADMIN: { label: 'Superadmin', pill: 'pill-gold',    desc: 'Full system access' },
  ADMIN:      { label: 'Admin',      pill: 'pill-info',    desc: 'Ops without system settings' },
  CASHIER:    { label: 'Cashier',    pill: 'pill-success', desc: 'Front desk and billing' },
};

const PERMISSIONS = [
  { name: 'View dashboard',      SUPERADMIN: true,  ADMIN: true,  CASHIER: true  },
  { name: 'Manage reservations', SUPERADMIN: true,  ADMIN: true,  CASHIER: false },
  { name: 'Process check-in/out',SUPERADMIN: true,  ADMIN: true,  CASHIER: true  },
  { name: 'Process billing',     SUPERADMIN: true,  ADMIN: true,  CASHIER: true  },
  { name: 'Housekeeping tasks',  SUPERADMIN: true,  ADMIN: true,  CASHIER: false },
  { name: 'IoT controls',        SUPERADMIN: true,  ADMIN: true,  CASHIER: false },
  { name: 'View audit log',      SUPERADMIN: true,  ADMIN: true,  CASHIER: false },
  { name: 'Manage users',        SUPERADMIN: true,  ADMIN: false, CASHIER: false },
  { name: 'System settings',     SUPERADMIN: true,  ADMIN: false, CASHIER: false },
  { name: 'Export reports',      SUPERADMIN: true,  ADMIN: true,  CASHIER: false },
];

const inviteSchema = z.object({
  name:     z.string().min(2, 'Required'),
  email:    z.string().email('Valid email required'),
  role:     z.enum(['SUPERADMIN', 'ADMIN', 'CASHIER']),
  password: z.string().min(8, 'Min 8 chars').optional().or(z.literal('')),
});
type InviteForm = z.infer<typeof inviteSchema>;

export default function UsersPage() {
  const qc          = useQueryClient();
  const { user: me } = useAuthStore();
  const [showInvite, setShowInvite] = useState(false);
  const [tab, setTab] = useState<'users' | 'permissions'>('users');

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list().then(r => r.data.data),
  });

  const createMut = useMutation({
    mutationFn: usersApi.create,
    onSuccess: () => {
      toast.success('User invited successfully');
      qc.invalidateQueries({ queryKey: ['users'] });
      setShowInvite(false);
      reset();
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to invite user'),
  });

  const deactivateMut = useMutation({
    mutationFn: usersApi.deactivate,
    onSuccess: () => { toast.success('User deactivated'); qc.invalidateQueries({ queryKey: ['users'] }); },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Failed'),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: 'CASHIER' },
  });

  const fmtDate = (d?: string) => { try { return d ? format(parseISO(d), 'MMM d, HH:mm') : 'Never'; } catch { return '—'; } };

  const tabStyle = (t: typeof tab) => ({
    padding: '8px 18px', borderRadius: 8, fontSize: 13, fontWeight: 500 as const,
    cursor: 'pointer' as const, border: 'none', fontFamily: 'var(--font-body)',
    background: tab === t ? 'var(--surface-3)' : 'none',
    color: tab === t ? 'var(--text-primary)' : 'var(--text-muted)',
    borderBottom: tab === t ? '2px solid var(--gold)' : '2px solid transparent',
    transition: 'all 0.15s',
  });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 400, margin: 0, letterSpacing: '-0.02em' }}>Users & RBAC</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 3 }}>Role-based access control via Keycloak OIDC</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => toast.info('Syncing with Keycloak…')}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M13 7A6 6 0 1 1 7 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M13 1v3h-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            Sync Keycloak
          </button>
          <button className="btn btn-primary" onClick={() => setShowInvite(true)}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
            Invite User
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 20, borderBottom: '1px solid var(--border-soft)' }}>
        <button style={tabStyle('users')} onClick={() => setTab('users')}>
          Staff ({users?.length ?? 0})
        </button>
        <button style={tabStyle('permissions')} onClick={() => setTab('permissions')}>
          Permission Matrix
        </button>
      </div>

      <AnimatePresence mode="wait">
        {/* Users tab */}
        {tab === 'users' && (
          <motion.div key="users" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="table-container">
              <div className="table-head-row" style={{ gridTemplateColumns: '1fr 140px 100px 140px 80px 80px' }}>
                <span>User</span><span>Role</span><span>MFA</span><span>Last Active</span><span>Status</span><span>Action</span>
              </div>
              {isLoading
                ? Array(4).fill(0).map((_, i) => (
                  <div key={i} className="table-data-row" style={{ gridTemplateColumns: '1fr 140px 100px 140px 80px 80px' }}>
                    {Array(6).fill(0).map((_, j) => <div key={j} className="skeleton" style={{ height: 14 }} />)}
                  </div>
                ))
                : users?.map(u => {
                  const rm = ROLE_META[u.role as keyof typeof ROLE_META] ?? ROLE_META.CASHIER;
                  const isMe = u.id === me?.id;
                  return (
                    <div key={u.id} className="table-data-row" style={{ gridTemplateColumns: '1fr 140px 100px 140px 80px 80px' }}>
                      <div>
                        <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 14 }}>
                          {u.name} {isMe && <span style={{ fontSize: 10, color: 'var(--gold)', fontWeight: 600 }}>YOU</span>}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{u.email}</div>
                      </div>
                      <span><span className={`pill ${rm.pill}`}>{rm.label}</span></span>
                      <span>
                        <span className={`pill ${u.mfaEnabled ? 'pill-success' : 'pill-warning'}`}>
                          {u.mfaEnabled ? 'Enabled' : 'Pending'}
                        </span>
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{fmtDate(u.lastLoginAt)}</span>
                      <span>
                        <span className={`pill ${u.isActive ? 'pill-success' : 'pill-danger'}`}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </span>
                      <span>
                        {!isMe && u.isActive && (
                          <button className="btn btn-sm btn-danger-ghost" style={{ padding: '3px 8px', fontSize: 11 }}
                            onClick={() => { if (confirm(`Deactivate ${u.name}?`)) deactivateMut.mutate(u.id); }}>
                            Deactivate
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })
              }
            </div>
          </motion.div>
        )}

        {/* Permissions tab */}
        {tab === 'permissions' && (
          <motion.div key="perms" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="table-container">
              <div className="table-head-row" style={{ gridTemplateColumns: '1fr 130px 130px 130px' }}>
                <span>Permission</span>
                {Object.entries(ROLE_META).map(([k, v]) => (
                  <span key={k} style={{ textAlign: 'center' }}>
                    <span className={`pill ${v.pill}`}>{v.label}</span>
                  </span>
                ))}
              </div>
              {PERMISSIONS.map(p => (
                <div key={p.name} className="table-data-row" style={{ gridTemplateColumns: '1fr 130px 130px 130px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>{p.name}</span>
                  {(['SUPERADMIN', 'ADMIN', 'CASHIER'] as const).map(role => (
                    <span key={role} style={{ textAlign: 'center', fontSize: 16 }}>
                      {p[role]
                        ? <span style={{ color: 'var(--success)' }}>✓</span>
                        : <span style={{ color: 'var(--border-hard)' }}>—</span>
                      }
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <div style={{ marginTop: 16, padding: '12px 16px', background: 'rgba(201,168,76,0.06)', border: '1px solid var(--gold-border)', borderRadius: 'var(--r-md)', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Role hierarchy: <strong style={{ color: 'var(--gold)' }}>SUPERADMIN</strong> ({'>'} 100pts) ·
              <strong style={{ color: 'var(--info)' }}> ADMIN</strong> (50pts) ·
              <strong style={{ color: 'var(--success)' }}> CASHIER</strong> (10pts) —
              enforced on both frontend (useRole) and backend (@Roles guard)
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invite modal */}
      <AnimatePresence>
        {showInvite && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => e.target === e.currentTarget && setShowInvite(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }} transition={{ duration: 0.2 }}
              className="card" style={{ width: '100%', maxWidth: 440, padding: 28 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 22 }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 400, margin: 0 }}>Invite Staff Member</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => { setShowInvite(false); reset(); }}>✕</button>
              </div>
              <form onSubmit={handleSubmit(d => createMut.mutate(d as any))}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {[
                    { label: 'Full Name *', key: 'name', placeholder: 'Amaka Obi' },
                    { label: 'Email *',     key: 'email', placeholder: 'staff@jascube.com', type: 'email' },
                    { label: 'Temp Password', key: 'password', placeholder: 'Min 8 characters', type: 'password' },
                  ].map(f => (
                    <div key={f.key}>
                      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>{f.label}</label>
                      <input {...register(f.key as any)} className="input" placeholder={f.placeholder} type={f.type ?? 'text'} />
                      {(errors as any)[f.key] && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{(errors as any)[f.key]?.message}</p>}
                    </div>
                  ))}
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>Role *</label>
                    <select {...register('role')} className="input">
                      {Object.entries(ROLE_META).map(([k, v]) => (
                        <option key={k} value={k}>{v.label} — {v.desc}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 22, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost" onClick={() => { setShowInvite(false); reset(); }}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createMut.isPending}>
                    {createMut.isPending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : 'Send Invite'}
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
