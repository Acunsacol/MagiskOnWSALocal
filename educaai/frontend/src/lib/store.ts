import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  email: string;
  role: string;
  institution_slug?: string;
  institution_name?: string;
  avatar_url?: string;
}

interface AuthStore {
  token: string | null;
  user: User | null;
  institutionSlug: string | null;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
  isSuperAdmin: () => boolean;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      institutionSlug: null,

      setAuth: (token, user) => {
        set({ token, user, institutionSlug: user.institution_slug || null });
        // Also set in localStorage for axios interceptor
        if (typeof window !== 'undefined') {
          localStorage.setItem('educaai_token', token);
          if (user.institution_slug) {
            localStorage.setItem('educaai_institution', user.institution_slug);
          }
        }
      },

      logout: () => {
        set({ token: null, user: null, institutionSlug: null });
        if (typeof window !== 'undefined') {
          localStorage.removeItem('educaai_token');
          localStorage.removeItem('educaai_institution');
          window.location.href = '/login';
        }
      },

      isAuthenticated: () => !!get().token && !!get().user,
      isSuperAdmin: () => get().user?.role === 'super_admin',
    }),
    {
      name: 'educaai-auth',
      partialize: (state) => ({ token: state.token, user: state.user, institutionSlug: state.institutionSlug }),
    }
  )
);
