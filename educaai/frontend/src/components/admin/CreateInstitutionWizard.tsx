'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { institutionsAPI } from '@/lib/api';
import {
  Building2, User, Monitor, School, X, Check,
  ChevronRight, ChevronLeft, MapPin, Globe, Cpu
} from 'lucide-react';

const schema = z.object({
  name: z.string().min(3, 'Mínimo 3 caracteres'),
  modality: z.enum(['physical', 'virtual', 'hybrid']),
  plan: z.enum(['trial', 'starter', 'professional', 'enterprise']).default('trial'),
  primary_color: z.string().default('#3B82F6'),
  secondary_color: z.string().default('#10B981'),
  country: z.string().default('AR'),
  director_name: z.string().min(2, 'Nombre requerido'),
  director_email: z.string().email('Email inválido'),
  director_password: z.string().min(8, 'Mínimo 8 caracteres'),
});

type FormData = z.infer<typeof schema>;

const MODALITIES = [
  { value: 'physical', label: 'Presencial', icon: School,  desc: 'Edificio físico, asistencia, maestranza' },
  { value: 'virtual',  label: 'Virtual',    icon: Monitor, desc: 'Aulas online, streaming, cloud propio' },
  { value: 'hybrid',   label: 'Híbrida',    icon: Globe,   desc: 'Lo mejor de ambos mundos' },
];

const STEPS = ['Institución', 'Modalidad', 'Director', 'Confirmar'];

export default function CreateInstitutionWizard({
  onClose, onSuccess
}: { onClose: () => void; onSuccess: () => void }) {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { modality: 'hybrid', plan: 'trial', primary_color: '#3B82F6', secondary_color: '#10B981', country: 'AR' }
  });

  const values = watch();

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await institutionsAPI.create(data);
      toast.success(`¡Institución "${data.name}" creada! Mail enviado al director.`);
      onSuccess();
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Error al crear';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const nextStep = () => setStep(s => Math.min(s + 1, STEPS.length - 1));
  const prevStep = () => setStep(s => Math.max(s - 1, 0));

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-2xl card p-0 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Building2 size={20} className="text-brand-400" />
            <h2 className="font-semibold text-white">Nueva Institución</h2>
          </div>
          <button onClick={onClose} className="btn-ghost p-2"><X size={18} /></button>
        </div>

        {/* Progress */}
        <div className="px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            {STEPS.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-colors
                  ${i < step ? 'bg-green-500 text-white' : i === step ? 'bg-brand-600 text-white' : 'bg-slate-800 text-slate-500'}`}>
                  {i < step ? <Check size={12} /> : i + 1}
                </div>
                <span className={`text-xs hidden sm:block ${i === step ? 'text-white' : 'text-slate-500'}`}>{s}</span>
                {i < STEPS.length - 1 && <div className={`h-px w-8 ${i < step ? 'bg-green-500' : 'bg-slate-700'}`} />}
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="p-6 min-h-[320px]">
            <AnimatePresence mode="wait">
              {/* Step 0: Institution name & branding */}
              {step === 0 && (
                <motion.div key="step0" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">Información de la institución</h3>
                    <p className="text-slate-400 text-sm">El nombre generará automáticamente el código de acceso.</p>
                  </div>
                  <div>
                    <label className="label">Nombre de la institución *</label>
                    <input {...register('name')} placeholder="Colegio San Martín" className="input" autoFocus />
                    {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name.message}</p>}
                    {values.name && (
                      <p className="text-slate-500 text-xs mt-1">
                        Código: <span className="text-brand-400 font-mono">{values.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-')}</span>
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">Color primario</label>
                      <div className="flex items-center gap-2">
                        <input type="color" {...register('primary_color')} className="w-10 h-10 rounded-lg cursor-pointer bg-transparent border-0" />
                        <input {...register('primary_color')} className="input flex-1" placeholder="#3B82F6" />
                      </div>
                    </div>
                    <div>
                      <label className="label">Color secundario</label>
                      <div className="flex items-center gap-2">
                        <input type="color" {...register('secondary_color')} className="w-10 h-10 rounded-lg cursor-pointer bg-transparent border-0" />
                        <input {...register('secondary_color')} className="input flex-1" placeholder="#10B981" />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Step 1: Modality */}
              {step === 1 && (
                <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">Modalidad</h3>
                    <p className="text-slate-400 text-sm">Esto activa los módulos correspondientes automáticamente.</p>
                  </div>
                  <div className="grid gap-3">
                    {MODALITIES.map(({ value, label, icon: Icon, desc }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setValue('modality', value as 'physical' | 'virtual' | 'hybrid')}
                        className={`flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left
                          ${values.modality === value ? 'border-brand-500 bg-brand-600/10' : 'border-slate-700 hover:border-slate-600'}`}
                      >
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center
                          ${values.modality === value ? 'bg-brand-600' : 'bg-slate-800'}`}>
                          <Icon size={18} className="text-white" />
                        </div>
                        <div>
                          <div className="font-medium text-white">{label}</div>
                          <div className="text-xs text-slate-400">{desc}</div>
                        </div>
                        {values.modality === value && <Check size={16} className="text-brand-400 ml-auto" />}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Step 2: Director */}
              {step === 2 && (
                <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">Super Director</h3>
                    <p className="text-slate-400 text-sm">Recibirá acceso completo y un mail de bienvenida automatizado.</p>
                  </div>
                  <div>
                    <label className="label">Nombre completo *</label>
                    <input {...register('director_name')} placeholder="María González" className="input" />
                    {errors.director_name && <p className="text-red-400 text-xs mt-1">{errors.director_name.message}</p>}
                  </div>
                  <div>
                    <label className="label">Email *</label>
                    <input {...register('director_email')} type="email" placeholder="director@institución.edu.ar" className="input" />
                    {errors.director_email && <p className="text-red-400 text-xs mt-1">{errors.director_email.message}</p>}
                  </div>
                  <div>
                    <label className="label">Contraseña inicial *</label>
                    <input {...register('director_password')} type="password" placeholder="Mínimo 8 caracteres" className="input" />
                    {errors.director_password && <p className="text-red-400 text-xs mt-1">{errors.director_password.message}</p>}
                    <p className="text-slate-500 text-xs mt-1">El director podrá cambiarla en su primer ingreso.</p>
                  </div>
                </motion.div>
              )}

              {/* Step 3: Confirm */}
              {step === 3 && (
                <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">Confirmar creación</h3>
                    <p className="text-slate-400 text-sm">Revisá los datos antes de crear la institución.</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-xl p-5 space-y-3 text-sm">
                    <Row label="Nombre" value={values.name} />
                    <Row label="Modalidad" value={{ physical: 'Presencial', virtual: 'Virtual', hybrid: 'Híbrida' }[values.modality]} />
                    <Row label="Director" value={values.director_name} />
                    <Row label="Email director" value={values.director_email} />
                    <Row label="Plan" value="Trial 30 días (gratis)" />
                  </div>
                  <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-xl text-sm text-green-400">
                    <Cpu size={14} />
                    <span>Los agentes de IA se activarán automáticamente al crear la institución.</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between">
            <button type="button" onClick={prevStep} disabled={step === 0} className="btn-secondary disabled:opacity-30 flex items-center gap-2">
              <ChevronLeft size={16} /> Anterior
            </button>

            {step < STEPS.length - 1 ? (
              <button type="button" onClick={nextStep} className="btn-primary flex items-center gap-2">
                Siguiente <ChevronRight size={16} />
              </button>
            ) : (
              <button type="submit" disabled={loading} className="btn-primary flex items-center gap-2">
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creando...
                  </>
                ) : (
                  <><Check size={16} /> Crear Institución</>
                )}
              </button>
            )}
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="text-white font-medium">{value || '-'}</span>
    </div>
  );
}
