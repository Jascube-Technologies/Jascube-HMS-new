// ============================================================
// Jascube HMS — Auth Store (Zustand) + React Query Setup
// ============================================================

// ── store/auth.store.ts ───────────────────────────────────────
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { authApi, usersApi, setAccessToken, clearAccessToken } from '@/lib/api/client';
import type { User } from '@/lib/api/client';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchMe: () => Promise<void>;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const { data } = await authApi.login(email, password);
          setAccessToken(data.accessToken);
          set({ isAuthenticated: true });
          await get().fetchMe();
        } finally {
          set({ isLoading: false });
        }
      },

      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          clearAccessToken();
          set({ user: null, isAuthenticated: false });
          window.location.href = '/login';
        }
      },

      fetchMe: async () => {
        try {
          const { data } = await usersApi.me();
          set({ user: data, isAuthenticated: true });
        } catch {
          clearAccessToken();
          set({ user: null, isAuthenticated: false });
        }
      },

      setUser: (user) => set({ user }),
    }),
    {
      name: 'hms-auth',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    },
  ),
);

// ── Role helpers ──────────────────────────────────────────────
export function useRole() {
  const user = useAuthStore(s => s.user);
  const role = user?.role ?? 'CASHIER';
  return {
    role,
    isSuperadmin: role === 'SUPERADMIN',
    isAdmin:      role === 'ADMIN' || role === 'SUPERADMIN',
    isCashier:    true, // all roles have cashier access
    can: (requiredRole: 'SUPERADMIN' | 'ADMIN' | 'CASHIER') => {
      const levels = { SUPERADMIN: 100, ADMIN: 50, CASHIER: 10 };
      return (levels[role as keyof typeof levels] ?? 0) >= levels[requiredRole];
    },
  };
}
