'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, isSuperAdmin, user } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace('/login');
      return;
    }
    if (isSuperAdmin()) {
      router.replace('/admin');
    } else {
      router.replace(`/dashboard`);
    }
  }, []);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-brand-600 animate-pulse" />
        <p className="text-slate-400">Cargando...</p>
      </div>
    </div>
  );
}
