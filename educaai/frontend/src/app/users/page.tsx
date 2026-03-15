'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { usersAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search, X, UserPlus, Shield, Edit, Users } from 'lucide-react';

interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  status: string;
  last_login: string;
}

const ROLES = [
  { value: 'director',                label: 'Director',              color: 'badge-blue' },
  { value: 'academic_secretary',      label: 'Secretaría Académica',  color: 'badge-purple' },
  { value: 'pedagogical_coordinator', label: 'Coord. Pedagógico',     color: 'badge-purple' },
  { value: 'finance_admin',           label: 'Administración',        color: 'badge-yellow' },
  { value: 'it_admin',                label: 'TI',                    color: 'badge-blue' },
  { value: 'maintenance',             label: 'Maestranza',            color: 'badge' },
  { value: 'wellbeing',               label: 'Bienestar',             color: 'badge-green' },
  { value: 'teacher',                 label: 'Docente',               color: 'badge-green' },
  { value: 'student',                 label: 'Alumno',                color: 'badge-yellow' },
  { value: 'parent',                  label: 'Padre/Tutor',           color: 'badge' },
];

const createSchema = z.object({
  first_name:      z.string().min(2),
  last_name:       z.string().min(2),
  email:           z.string().email(),
  password:        z.string().min(8),
  role:            z.string(),
  phone:           z.string().optional(),
  document_number: z.string().optional(),
});
type CreateForm = z.infer<typeof createSchema>;

export default function UsersPage() {
  const { user } = useAuthStore();
  const [users, setUsers]     = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating]     = useState(false);
  const [page, setPage]   = useState(1);
  const [total, setTotal] = useState(0);
  const LIMIT = 30;

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { role: 'student' }
  });

  useEffect(() => { load(); }, [page, roleFilter]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await usersAPI.list({ page, limit: LIMIT, role: roleFilter || undefined, search: search || undefined });
      setUsers(res.data.users || []);
      setTotal(res.data.total || 0);
    } catch { toast.error('Error al cargar usuarios'); }
    finally { setLoading(false); }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load();
  };

  const onCreateUser = async (data: CreateForm) => {
    setCreating(true);
    try {
      await usersAPI.create(data);
      toast.success(`${data.role === 'student' ? 'Alumno' : 'Usuario'} creado. Mail de bienvenida en camino...`);
      setShowCreate(false);
      reset();
      load();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Error al crear');
    } finally { setCreating(false); }
  };

  const toggleStatus = async (u: User) => {
    const newStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      await usersAPI.update(u.id, { status: newStatus });
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, status: newStatus } : x));
      toast.success(`Usuario ${newStatus === 'active' ? 'activado' : 'desactivado'}`);
    } catch { toast.error('Error'); }
  };

  const roleLabel = (role: string) => ROLES.find(r => r.value === role)?.label || role;
  const roleBadge = (role: string) => {
    const r = ROLES.find(x => x.value === role);
    return r?.color || 'badge';
  };

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Usuarios</h1>
            <p className="text-slate-400 text-sm mt-0.5">{total} usuarios en la institución</p>
          </div>
          <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
            <UserPlus size={16} /> Nuevo Usuario
          </button>
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <form onSubmit={handleSearch} className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre o email..." className="input pl-8 py-2 text-sm" />
          </form>
          <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
            className="input py-2 text-sm max-w-[180px]">
            <option value="">Todos los roles</option>
            {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="text-left px-5 py-3 text-slate-500 font-medium">Nombre</th>
                <th className="text-left px-5 py-3 text-slate-500 font-medium hidden md:table-cell">Email</th>
                <th className="text-left px-5 py-3 text-slate-500 font-medium">Rol</th>
                <th className="text-left px-5 py-3 text-slate-500 font-medium hidden lg:table-cell">Estado</th>
                <th className="text-right px-5 py-3 text-slate-500 font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_,i) => (
                  <tr key={i} className="border-b border-slate-800/50">
                    {[...Array(5)].map((_,j) => <td key={j} className="px-5 py-3"><div className="h-3 bg-slate-800 rounded animate-pulse w-20" /></td>)}
                  </tr>
                ))
              ) : !users.length ? (
                <tr>
                  <td colSpan={5} className="text-center py-16">
                    <Users size={32} className="text-slate-700 mx-auto mb-3" />
                    <p className="text-slate-500">No hay usuarios{search || roleFilter ? ' que coincidan' : ' aún'}</p>
                  </td>
                </tr>
              ) : users.map(u => (
                <motion.tr key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="border-b border-slate-800/50 hover:bg-slate-800/20">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                        {u.first_name?.[0]}{u.last_name?.[0]}
                      </div>
                      <span className="text-white font-medium">{u.first_name} {u.last_name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-400 hidden md:table-cell">{u.email}</td>
                  <td className="px-5 py-3">
                    <span className={`badge text-xs ${roleBadge(u.role)} border`}>{roleLabel(u.role)}</span>
                  </td>
                  <td className="px-5 py-3 hidden lg:table-cell">
                    <span className={u.status === 'active' ? 'badge-green text-xs' : 'badge-red text-xs'}>{u.status}</span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => toggleStatus(u)}
                      className="text-xs text-slate-400 hover:text-white transition-colors px-2 py-1 rounded">
                      {u.status === 'active' ? 'Suspender' : 'Activar'}
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {/* Pagination */}
          {total > LIMIT && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 text-sm">
              <span className="text-slate-500">Página {page} de {Math.ceil(total / LIMIT)}</span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage(p => p-1)} className="btn-ghost py-1 px-3 text-xs disabled:opacity-40">← Ant</button>
                <button disabled={page >= Math.ceil(total/LIMIT)} onClick={() => setPage(p => p+1)} className="btn-ghost py-1 px-3 text-xs disabled:opacity-40">Sig →</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create User Modal */}
      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="card w-full max-w-lg overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
                <h2 className="font-semibold text-white flex items-center gap-2"><UserPlus size={16} className="text-brand-400" />Nuevo Usuario</h2>
                <button onClick={() => setShowCreate(false)} className="btn-ghost p-1.5"><X size={16} /></button>
              </div>
              <form onSubmit={handleSubmit(onCreateUser)} className="p-6 grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Nombre *</label>
                  <input {...register('first_name')} placeholder="María" className="input" autoFocus />
                  {errors.first_name && <p className="text-red-400 text-xs mt-1">Mínimo 2 chars</p>}
                </div>
                <div>
                  <label className="label">Apellido *</label>
                  <input {...register('last_name')} placeholder="González" className="input" />
                  {errors.last_name && <p className="text-red-400 text-xs mt-1">Mínimo 2 chars</p>}
                </div>
                <div className="col-span-2">
                  <label className="label">Email *</label>
                  <input {...register('email')} type="email" placeholder="maria@gmail.com" className="input" />
                  {errors.email && <p className="text-red-400 text-xs mt-1">Email inválido</p>}
                </div>
                <div>
                  <label className="label">Contraseña *</label>
                  <input {...register('password')} type="password" placeholder="Mín. 8 chars" className="input" />
                  {errors.password && <p className="text-red-400 text-xs mt-1">Mín. 8 chars</p>}
                </div>
                <div>
                  <label className="label">Rol *</label>
                  <select {...register('role')} className="input">
                    {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Teléfono</label>
                  <input {...register('phone')} placeholder="11 1234 5678" className="input" />
                </div>
                <div>
                  <label className="label">DNI / Documento</label>
                  <input {...register('document_number')} placeholder="12345678" className="input" />
                </div>
                <div className="col-span-2 flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1">Cancelar</button>
                  <button type="submit" disabled={creating} className="btn-primary flex-1">
                    {creating ? 'Creando...' : 'Crear Usuario'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
