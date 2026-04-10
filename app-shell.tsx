'use client';
// ============================================================
// Jascube HMS — App Shell (Dashboard Layout)
// Sidebar navigation + topbar + role-adaptive visibility
// Auth guard: redirects to /login if unauthenticated
// Live clock + notification badge + IoT WebSocket connection
// ============================================================

import { useEffect, useState, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link         from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { toast }    from 'sonner';
import { useAuthStore, useRole } from '@/store/auth.store';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '@/lib/api/client';

// Nav item definition
interface NavItem {
  href:  string;
  label: string;
  icon:  React.ReactNode;
  badge?: number | string;
  minRole: 'CASHIER' | 'ADMIN' | 'SUPERADMIN';
  section?: string;
}

const navItems: NavItem[] = [
  { href: '/dashboard',    label: 'Dashboard',     minRole: 'CASHIER',    section: 'Overview', icon: <IconDashboard /> },
  { href: '/reservations', label: 'Reservations',  minRole: 'CASHIER',    section: 'Front Desk', icon: <IconCalendar /> },
  { href: '/rooms',        label: 'Rooms',         minRole: 'CASHIER',    icon: <IconRoom /> },
  { href: '/checkin',      label: 'Check-in / Out',minRole: 'CASHIER',    icon: <IconCheckin /> },
  { href: '/billing',      label: 'Billing',       minRole: 'CASHIER',    section: 'Operations', icon: <IconBilling /> },
  { href: '/housekeeping', label: 'Housekeeping',  minRole: 'ADMIN',      icon: <IconBroom /> },
  { href: '/iot',          label: 'IoT & Smart',   minRole: 'ADMIN',      icon: <IconIot /> },
  { href: '/users',        label: 'Users & RBAC',  minRole: 'SUPERADMIN', section: 'Admin', icon: <IconUsers /> },
  { href: '/audit',        label: 'Audit Log',     minRole: 'ADMIN',      icon: <IconAudit /> },
  { href: '/settings',     label: 'Settings',      minRole: 'SUPERADMIN', icon: <IconSettings /> },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router    = useRouter();
  const pathname  = usePathname();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { can, role }  = useRole();
  const [clock, setClock]   = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [iotAlerts, setIotAlerts]    = useState(0);

  // Auth guard
  useEffect(() => {
    if (!isAuthenticated) router.replace('/login');
  }, [isAuthenticated, router]);

  // Live clock
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // IoT WebSocket for real-time alerts
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Dynamic import to avoid SSR issues
    import('socket.io-client').then(({ io }) => {
      const socket = io(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/iot`, {
        auth: { token: /* get from store */ '' },
        transports: ['websocket'],
        reconnection: true,
      });
      socket.on('iot:alert', (data: any) => {
        setIotAlerts(prev => prev + 1);
        toast.warning(`IoT Alert — ${data.message}`, { duration: 6000 });
      });
      return () => { socket.disconnect(); };
    });
  }, []);

  const handleLogout = async () => {
    await logout();
  };

  if (!isAuthenticated || !user) return null;

  const roleLabel = { SUPERADMIN: 'Superadmin', ADMIN: 'Admin', CASHIER: 'Cashier' }[role] ?? role;
  const roleCls   = { SUPERADMIN: 'pill-gold', ADMIN: 'pill-info', CASHIER: 'pill-success' }[role] ?? 'pill-muted';
  const userInitials = user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: sidebarOpen ? '220px 1fr' : '60px 1fr', gridTemplateRows: '52px 1fr', minHeight: '100vh', background: 'var(--surface-1)', transition: 'grid-template-columns 0.25s ease' }}>

      {/* ── Topbar ─────────────────────────────────────────── */}
      <div style={{
        gridColumn: '1 / -1', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', padding: '0 20px',
        background: 'var(--surface-2)', borderBottom: '1px solid var(--border-soft)',
        position: 'sticky', top: 0, zIndex: 100,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="btn btn-icon btn-ghost"
            style={{ padding: 6, border: 'none' }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              {sidebarOpen
                ? <><path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></>
                : <><path d="M2 4.5h14M2 9h8M2 13.5h14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></>
              }
            </svg>
          </button>
          {sidebarOpen && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 28, height: 28, borderRadius: 8,
                background: 'linear-gradient(135deg, #c9a84c, #e8c252)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#0c111a', fontFamily: 'var(--font-display)' }}>J</span>
              </div>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 500, color: 'var(--gold-light)', letterSpacing: '-0.01em' }}>
                Jascube <span style={{ fontSize: 10, fontFamily: 'var(--font-body)', color: 'var(--text-muted)', letterSpacing: '0.8px', textTransform: 'uppercase', marginLeft: 2 }}>HMS</span>
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Live indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--success)' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)', display: 'inline-block', animation: 'pulse-gold 2s infinite' }} />
            Live
          </div>

          {/* Clock */}
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>{clock}</span>

          {/* IoT alerts bell */}
          <button className="btn btn-icon btn-ghost" style={{ position: 'relative' }} onClick={() => { setIotAlerts(0); router.push('/iot'); }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 1a5 5 0 0 1 5 5v2l1.5 2.5H1.5L3 8V6a5 5 0 0 1 5-5zM6.5 13h3a1.5 1.5 0 0 1-3 0z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
            </svg>
            {iotAlerts > 0 && (
              <span style={{
                position: 'absolute', top: 4, right: 4, width: 8, height: 8,
                background: 'var(--danger)', borderRadius: '50%',
                border: '1.5px solid var(--surface-2)',
              }} />
            )}
          </button>

          {/* Role pill */}
          <span className={`pill ${roleCls}`}>{roleLabel}</span>

          {/* Avatar + dropdown */}
          <button
            className="btn btn-icon"
            style={{
              width: 32, height: 32, borderRadius: '50%', padding: 0,
              background: 'linear-gradient(135deg, var(--gold), var(--gold-light))',
              color: '#0c111a', fontWeight: 700, fontSize: 12,
              border: 'none',
            }}
            onClick={handleLogout}
            title={`${user.name} — click to sign out`}
          >
            {userInitials}
          </button>
        </div>
      </div>

      {/* ── Sidebar ───────────────────────────────────────── */}
      <nav style={{
        background: 'var(--surface-2)', borderRight: '1px solid var(--border-soft)',
        padding: '12px 0', display: 'flex', flexDirection: 'column',
        overflowY: 'auto', overflowX: 'hidden',
      }}>
        {(() => {
          let lastSection = '';
          return navItems
            .filter(item => can(item.minRole))
            .map(item => {
              const showSection = item.section && item.section !== lastSection;
              if (showSection) lastSection = item.section!;
              const isActive = pathname.startsWith(item.href);
              return (
                <div key={item.href}>
                  {showSection && sidebarOpen && (
                    <div style={{
                      padding: '10px 20px 4px',
                      fontSize: 10, fontWeight: 600, letterSpacing: '1.2px',
                      textTransform: 'uppercase', color: 'var(--text-muted)',
                    }}>
                      {item.section}
                    </div>
                  )}
                  <Link href={item.href} className={`nav-item${isActive ? ' active' : ''}`}
                        style={{ overflow: 'hidden' }}>
                    <span style={{ flexShrink: 0, opacity: isActive ? 1 : 0.65 }}>{item.icon}</span>
                    {sidebarOpen && (
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.label}
                      </span>
                    )}
                    {sidebarOpen && item.badge != null && (
                      <span style={{
                        marginLeft: 'auto', background: 'var(--danger)',
                        color: '#fff', fontSize: 10, fontWeight: 700,
                        padding: '2px 6px', borderRadius: 10, minWidth: 18, textAlign: 'center',
                      }}>{item.badge}</span>
                    )}
                  </Link>
                </div>
              );
            });
        })()}

        {/* Footer */}
        <div style={{ marginTop: 'auto', padding: '12px 16px', borderTop: '1px solid var(--border-soft)' }}>
          {sidebarOpen && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }} />
                All services healthy
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* ── Main content ──────────────────────────────────── */}
      <main style={{ overflowY: 'auto', overflowX: 'hidden' }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ padding: 24, minHeight: '100%' }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

// ── Icon components ───────────────────────────────────────────
function IconDashboard() { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><rect x="1" y="1" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.3"/><rect x="10" y="1" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.3"/><rect x="1" y="10" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.3"/><rect x="10" y="10" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.3"/></svg>; }
function IconCalendar()  { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><rect x="2" y="3" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.3"/><path d="M6 1v4M12 1v4M2 8h14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
function IconRoom()      { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M2 14V7l7-4 7 4v7H2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/><rect x="7" y="10" width="4" height="4" rx=".5" stroke="currentColor" strokeWidth="1.2"/></svg>; }
function IconCheckin()   { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M7 9h8M11 5l4 4-4 4M5 5H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function IconBilling()   { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><rect x="2" y="4" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.3"/><path d="M2 8h14M6 12h2M10 12h2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
function IconBroom()     { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M9 2L3 8h2v6h4v-4h4v4h4V8h2L9 2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/></svg>; }
function IconIot()       { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.3"/><path d="M9 2v2M9 14v2M2 9h2M14 9h2M4.1 4.1l1.4 1.4M12.5 12.5l1.4 1.4M4.1 13.9l1.4-1.4M12.5 5.5l1.4-1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
function IconUsers()     { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><circle cx="7" cy="6" r="3" stroke="currentColor" strokeWidth="1.3"/><path d="M1 15c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/><path d="M13 8l1.5 1.5L17 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function IconAudit()     { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M10 2H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6l-4-4z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/><path d="M10 2v4h4M6 10h6M6 13h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
function IconSettings()  { return <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.3"/><path d="M9 1v2M9 15v2M1 9h2M15 9h2M3.2 3.2l1.4 1.4M13.4 13.4l1.4 1.4M3.2 14.8l1.4-1.4M13.4 4.6l1.4-1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>; }
