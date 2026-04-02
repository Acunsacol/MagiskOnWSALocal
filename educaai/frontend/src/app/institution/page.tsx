'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { useAuthStore } from '@/lib/store';
import { institutionsAPI } from '@/lib/api';
import { Building2, Globe, Users, BookOpen, Cpu, Save, Loader2, Shield, Database } from 'lucide-react';

interface InstitutionData {
  id: string;
  name: string;
  slug: string;
  country: string;
  city: string;
  address: string;
  phone: string;
  website: string;
  modality: string;
  plan_id: string;
  modules: Record<string, boolean>;
  status: string;
  created_at: string;
}

export default function InstitutionPage() {
  const { user } = useAuthStore();
  const [inst, setInst] = useState<InstitutionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', address: '', phone: '', website: '', city: '', country: '' });

  useEffect(() => {
    institutionsAPI.get((user as unknown as { institution_id?: string })?.institution_id || user?.institution_slug || '')
      .then(res => {
        const d = res.data.institution;
        setInst(d);
        setForm({
          name: d.name || '',
          address: d.address || '',
          phone: d.phone || '',
          website: d.website || '',
          city: d.city || '',
          country: d.country || '',
        });
      })
      .catch(() => toast.error('Error al cargar institución'))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await institutionsAPI.update(inst?.id || '', form);
      toast.success('Institución actualizada');
    } catch {
      toast.error('Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const MODALITY_LABELS: Record<string, string> = {
    online: 'Virtual',
    presencial: 'Presencial',
    hibrido: 'Híbrido',
  };

  const MODULE_LABELS: Record<string, string> = {
    games: 'Juegos Educativos 3D',
    ai_tutoring: 'Tutoría IA',
    transport: 'Transporte',
    maintenance: 'Maestranza',
    attendance: 'Asistencia',
    payments: 'Pagos/Finanzas',
    wellbeing: 'Bienestar',
    library: 'Biblioteca Digital',
  };

  if (loading) return (
    <Layout>
      <div className="animate-pulse space-y-4 max-w-3xl mx-auto">
        <div className="h-8 bg-slate-800 rounded w-48" />
        <div className="h-48 bg-slate-800 rounded-2xl" />
        <div className="h-48 bg-slate-800 rounded-2xl" />
      </div>
    </Layout>
  );

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Building2 size={20} className="text-brand-400" />
          <div>
            <h1 className="text-2xl font-bold text-white">Configuración de Institución</h1>
            <p className="text-slate-400 text-sm">Slug: <code className="text-brand-400">{inst?.slug}</code></p>
          </div>
        </div>

        {/* Basic info */}
        <div className="card p-6 space-y-4">
          <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
            <Globe size={14} className="text-blue-400" />Información general
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { label: 'Nombre de la institución', key: 'name', placeholder: 'Colegio San Martín' },
              { label: 'Dirección', key: 'address', placeholder: 'Av. Corrientes 1234' },
              { label: 'Ciudad', key: 'city', placeholder: 'Buenos Aires' },
              { label: 'País', key: 'country', placeholder: 'Argentina' },
              { label: 'Teléfono', key: 'phone', placeholder: '+54 11 1234 5678' },
              { label: 'Sitio web', key: 'website', placeholder: 'https://colegio.edu.ar' },
            ].map(field => (
              <div key={field.key}>
                <label className="label">{field.label}</label>
                <input
                  value={(form as Record<string, string>)[field.key] || ''}
                  onChange={e => setForm(prev => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                  className="input"
                />
              </div>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <div>
              <label className="label text-slate-500">Modalidad</label>
              <div className="input bg-slate-800/50 text-slate-400">{MODALITY_LABELS[inst?.modality || ''] || inst?.modality || '—'}</div>
            </div>
            <div>
              <label className="label text-slate-500">Plan</label>
              <div className="input bg-slate-800/50 text-slate-400 capitalize">{inst?.plan_id || 'educador'}</div>
            </div>
          </div>
          <div className="flex justify-end">
            <button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </div>

        {/* Modules */}
        <div className="card p-6">
          <h2 className="font-semibold text-white flex items-center gap-2 text-sm mb-4">
            <Cpu size={14} className="text-purple-400" />Módulos activos
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const active = inst?.modules?.[key] !== false;
              return (
                <motion.div key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-colors
                    ${active ? 'border-brand-500/30 bg-brand-600/5' : 'border-slate-800 bg-slate-900/50'}`}>
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${active ? 'bg-green-400' : 'bg-slate-600'}`} />
                  <span className={`text-sm ${active ? 'text-white' : 'text-slate-500'}`}>{label}</span>
                  {active && <span className="ml-auto text-xs text-green-500">Activo</span>}
                </motion.div>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-3">Los módulos son configurados por el plan. Contactá a soporte para cambiarlos.</p>
        </div>

        {/* Stats */}
        <div className="card p-6">
          <h2 className="font-semibold text-white flex items-center gap-2 text-sm mb-4">
            <Database size={14} className="text-yellow-400" />Información técnica
          </h2>
          <div className="space-y-2 text-sm">
            {[
              { label: 'ID de institución', value: inst?.id },
              { label: 'Slug (schema DB)', value: `inst_${inst?.slug?.replace(/-/g,'_')}` },
              { label: 'Estado', value: inst?.status || 'active', color: 'text-green-400' },
              { label: 'Creada el', value: inst?.created_at ? new Date(inst.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—' },
            ].map(row => (
              <div key={row.label} className="flex items-center justify-between py-2 border-b border-slate-800/50 last:border-0">
                <span className="text-slate-500">{row.label}</span>
                <span className={`font-mono text-xs ${(row as { color?: string }).color || 'text-slate-300'}`}>{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Layout>
  );
}
