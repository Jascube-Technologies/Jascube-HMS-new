'use client';
// ============================================================
// Jascube HMS — Login Page
// Connected to POST /auth/login · JWT stored in memory
// HTTP-only refresh cookie set by server
// ============================================================

import { useState, useEffect } from 'react';
import { useRouter }           from 'next/navigation';
import { useForm }             from 'react-hook-form';
import { zodResolver }         from '@hookform/resolvers/zod';
import { z }                   from 'zod';
import { motion }              from 'framer-motion';
import { toast }               from 'sonner';
import { useAuthStore }        from '@/store/auth.store';

const schema = z.object({
  email:    z.string().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const router        = useRouter();
  const { login, isLoading, isAuthenticated } = useAuthStore();
  const [showPw, setShowPw] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (isAuthenticated) router.replace('/dashboard');
  }, [isAuthenticated, router]);

  const onSubmit = async (data: FormData) => {
    try {
      await login(data.email, data.password);
      toast.success('Welcome back');
      router.replace('/dashboard');
    } catch (err: any) {
      const msg = err?.response?.data?.message ?? 'Invalid credentials';
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden"
         style={{ background: 'var(--surface-0)' }}>

      {/* Atmospheric background */}
      <div className="absolute inset-0 pointer-events-none">
        <div style={{
          position: 'absolute', top: '20%', left: '50%',
          transform: 'translateX(-50%)',
          width: 600, height: 600,
          background: 'radial-gradient(ellipse, rgba(201,168,76,0.06) 0%, transparent 70%)',
        }} />
        <div style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, height: 1,
          background: 'linear-gradient(90deg, transparent, rgba(201,168,76,0.3), transparent)',
        }} />
        {/* Subtle grid */}
        <svg style={{ position: 'absolute', inset: 0, opacity: 0.03, width: '100%', height: '100%' }}>
          <defs>
            <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="white" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        style={{ width: '100%', maxWidth: 420, padding: '0 20px' }}
      >
        {/* Brand */}
        <div style={{ textAlign: 'center', marginBottom: 48 }}>
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 56, height: 56, borderRadius: 16,
              background: 'linear-gradient(135deg, #c9a84c, #e8c252)',
              marginBottom: 20, boxShadow: '0 8px 32px rgba(201,168,76,0.25)',
            }}
          >
            <span style={{ fontSize: 24, fontWeight: 700, color: '#0c111a', fontFamily: 'var(--font-display)' }}>J</span>
          </motion.div>
          <h1 style={{
            fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 400,
            color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: '0 0 6px',
          }}>
            Jascube HMS
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>
            Hotel Management System
          </p>
        </div>

        {/* Card */}
        <div className="card" style={{ padding: 32 }}>
          <p style={{
            fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 400,
            color: 'var(--text-primary)', marginBottom: 24, letterSpacing: '-0.01em',
          }}>
            Sign in to continue
          </p>

          <form onSubmit={handleSubmit(onSubmit)}>
            {/* Email */}
            <div style={{ marginBottom: 16 }}>
              <label style={{
                display: 'block', fontSize: 11, fontWeight: 600,
                letterSpacing: '0.7px', textTransform: 'uppercase',
                color: 'var(--text-muted)', marginBottom: 6,
              }}>Email</label>
              <input
                {...register('email')}
                type="email"
                className="input"
                placeholder="staff@jascube.com"
                autoComplete="email"
              />
              {errors.email && (
                <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>
                  {errors.email.message}
                </p>
              )}
            </div>

            {/* Password */}
            <div style={{ marginBottom: 24 }}>
              <label style={{
                display: 'block', fontSize: 11, fontWeight: 600,
                letterSpacing: '0.7px', textTransform: 'uppercase',
                color: 'var(--text-muted)', marginBottom: 6,
              }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  {...register('password')}
                  type={showPw ? 'text' : 'password'}
                  className="input"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{ paddingRight: 44 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  style={{
                    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--text-muted)', padding: 4,
                  }}
                >
                  {showPw ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  )}
                </button>
              </div>
              {errors.password && (
                <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isLoading}
              style={{ width: '100%', justifyContent: 'center', height: 44 }}
            >
              {isLoading ? <span className="spinner" /> : 'Sign In'}
            </button>
          </form>
        </div>

        {/* Demo credentials hint */}
        <div style={{
          marginTop: 20, padding: '12px 16px',
          background: 'rgba(201,168,76,0.06)',
          border: '1px solid var(--gold-border)',
          borderRadius: 'var(--r-md)',
          fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.7,
        }}>
          <span style={{ color: 'var(--gold)', fontWeight: 600 }}>Dev credentials · </span>
          superadmin@jascube.com · admin@jascube.com · cashier@jascube.com
          <br/>Password: <span style={{ fontFamily: 'var(--font-mono)' }}>Jascube123!</span>
        </div>
      </motion.div>
    </div>
  );
}
