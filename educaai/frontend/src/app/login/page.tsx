'use client';

import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { authAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { GraduationCap, Mail, Lock, Building2 } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Contraseña requerida'),
  institution_slug: z.string().optional(),
  is_super: z.boolean().default(false),
});

type LoginForm = z.infer<typeof loginSchema>;

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [isSuperMode, setIsSuperMode] = useState(false);

  const defaultSlug = searchParams.get('institution') || '';

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { institution_slug: defaultSlug },
  });

  const onSubmit = async (data: LoginForm) => {
    setLoading(true);
    try {
      let res;
      if (isSuperMode) {
        res = await authAPI.superLogin(data.email, data.password);
      } else {
        if (!data.institution_slug) {
          toast.error('Ingresá el código de tu institución');
          setLoading(false);
          return;
        }
        res = await authAPI.login(data.email, data.password, data.institution_slug);
      }

      setAuth(res.data.token, res.data.user);
      toast.success(`Bienvenido, ${res.data.user.name || res.data.user.first_name}!`);

      if (res.data.user.role === 'super_admin') {
        router.push('/admin');
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Error al iniciar sesión';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
      {/* Background gradient */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-brand-600/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-accent-500/10 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-600 mb-4 shadow-lg shadow-brand-600/30">
            <GraduationCap size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold gradient-text">EDUCA.AI</h1>
          <p className="text-slate-400 mt-1">Instituto Creator Platform</p>
        </div>

        <div className="card p-8">
          <div className="flex mb-6 bg-slate-800 rounded-xl p-1">
            <button
              onClick={() => setIsSuperMode(false)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${!isSuperMode ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              Institución
            </button>
            <button
              onClick={() => setIsSuperMode(true)}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${isSuperMode ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              Super Admin
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {!isSuperMode && (
              <div>
                <label className="label">Código de Institución</label>
                <div className="relative">
                  <Building2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    {...register('institution_slug')}
                    placeholder="mi-colegio"
                    className="input pl-9"
                  />
                </div>
                {errors.institution_slug && (
                  <p className="text-red-400 text-xs mt-1">{errors.institution_slug.message}</p>
                )}
              </div>
            )}

            <div>
              <label className="label">Email</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...register('email')}
                  type="email"
                  placeholder="tu@email.com"
                  className="input pl-9"
                  autoComplete="email"
                />
              </div>
              {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="label">Contraseña</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  {...register('password')}
                  type="password"
                  placeholder="••••••••"
                  className="input pl-9"
                  autoComplete="current-password"
                />
              </div>
              {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password.message}</p>}
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Ingresando...
                </span>
              ) : 'Ingresar'}
            </button>
          </form>
        </div>

        <p className="text-center text-slate-500 text-xs mt-6">
          EDUCA.AI v1.0 — Powered by Ollama + llama3.2
        </p>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <LoginContent />
    </Suspense>
  );
}
