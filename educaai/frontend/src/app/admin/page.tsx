'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/lib/store';
import { adminAPI, institutionsAPI } from '@/lib/api';
import { Building2, Plus, Activity, Users, BookOpen, CheckCircle, XCircle, Clock, Zap } from 'lucide-react';
import CreateInstitutionWizard from '@/components/admin/CreateInstitutionWizard';

interface DashboardData {
  stats: {
    institutions: Array<{ status: string; count: string }>;
    by_plan: Array<{ display_name: string; count: string }>;
  };
  recent_institutions: Array<{
    id: string;
    slug: string;
    name: string;
    modality: string;
    status: string;
    plan_name: string;
    created_at: string;
  }>;
}

export default function AdminDashboard() {
  const router = useRouter();
  const { isAuthenticated, isSuperAdmin, logout } = useAuthStore();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);

  useEffect(() => {
    if (!isAuthenticated() || !isSuperAdmin()) {
      router.replace('/login');
      return;
    }
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const res = await adminAPI.dashboard();
      setData(res.data);
    } catch {
      toast.error('Error al cargar el dashboard');
    } finally {
      setLoading(false);
    }
  };

  const totalInstitutions = data?.stats.institutions.reduce((a, b) => a + parseInt(b.count), 0) || 0;
  const activeInstitutions = data?.stats.institutions.find(s => s.status === 'active')?.count || '0';

  const statusIcon = (status: string) => {
    if (status === 'active') return <span className="badge-green">Activa</span>;
    if (status === 'trial')  return <span className="badge-yellow">Trial</span>;
    if (status === 'suspended') return <span className="badge-red">Suspendida</span>;
    return <span className="badge">{status}</span>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center">
            <Zap size={16} className="text-white" />
          </div>
          <div>
            <h1 className="font-bold text-white">EDUCA.AI</h1>
            <p className="text-xs text-slate-500">Panel Super Admin</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setShowWizard(true)} className="btn-primary flex items-center gap-2 text-sm py-2">
            <Plus size={16} />
            Nueva Institución
          </button>
          <button onClick={logout} className="btn-ghost text-sm">Salir</button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total Instituciones', value: totalInstitutions, icon: Building2, color: 'text-brand-400' },
            { label: 'Activas', value: activeInstitutions, icon: CheckCircle, color: 'text-green-400' },
            { label: 'En Trial', value: data?.stats.institutions.find(s => s.status === 'trial')?.count || '0', icon: Clock, color: 'text-yellow-400' },
            { label: 'Suspendidas', value: data?.stats.institutions.find(s => s.status === 'suspended')?.count || '0', icon: XCircle, color: 'text-red-400' },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="card p-5"
            >
              <stat.icon size={20} className={`${stat.color} mb-3`} />
              <div className="text-2xl font-bold text-white">{stat.value}</div>
              <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Recent institutions */}
        <div className="card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-white">Instituciones Recientes</h2>
            <Activity size={16} className="text-slate-500" />
          </div>

          {!data?.recent_institutions.length ? (
            <div className="text-center py-12">
              <Building2 size={40} className="text-slate-700 mx-auto mb-3" />
              <p className="text-slate-500">No hay instituciones aún</p>
              <button onClick={() => setShowWizard(true)} className="btn-primary mt-4 text-sm py-2">
                Crear primera institución
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800">
                    <th className="text-left pb-3 font-medium">Institución</th>
                    <th className="text-left pb-3 font-medium">Modalidad</th>
                    <th className="text-left pb-3 font-medium">Plan</th>
                    <th className="text-left pb-3 font-medium">Estado</th>
                    <th className="text-left pb-3 font-medium">Creada</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_institutions.map((inst) => (
                    <tr key={inst.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer"
                      onClick={() => router.push(`/admin/institutions/${inst.slug}`)}>
                      <td className="py-3">
                        <div className="font-medium text-white">{inst.name}</div>
                        <div className="text-xs text-slate-500">/{inst.slug}</div>
                      </td>
                      <td className="py-3 text-slate-400 capitalize">{inst.modality}</td>
                      <td className="py-3 text-slate-400">{inst.plan_name || 'Trial'}</td>
                      <td className="py-3">{statusIcon(inst.status)}</td>
                      <td className="py-3 text-slate-500">
                        {new Date(inst.created_at).toLocaleDateString('es-AR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Create Institution Wizard */}
      {showWizard && (
        <CreateInstitutionWizard
          onClose={() => setShowWizard(false)}
          onSuccess={() => { setShowWizard(false); loadDashboard(); }}
        />
      )}
    </div>
  );
}
