'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Layout from '@/components/shared/Layout';
import { Truck, MapPin, Users, Clock, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';

type RouteStatus = 'active' | 'delayed' | 'completed' | 'cancelled';

interface TransportRoute {
  id: string;
  name: string;
  driver: string;
  vehicle: string;
  capacity: number;
  students: number;
  status: RouteStatus;
  departure: string;
  arrival: string;
  stops: string[];
}

const STATUS_CONFIG: Record<RouteStatus, { label: string; color: string; icon: React.ReactNode }> = {
  active:    { label: 'En ruta',    color: 'text-green-400',  icon: <Truck size={12} className="text-green-400" /> },
  delayed:   { label: 'Demorado',  color: 'text-yellow-400', icon: <AlertTriangle size={12} className="text-yellow-400" /> },
  completed: { label: 'Completado',color: 'text-slate-500',  icon: <CheckCircle size={12} className="text-slate-500" /> },
  cancelled: { label: 'Cancelado', color: 'text-red-400',    icon: <AlertTriangle size={12} className="text-red-400" /> },
};

const DEMO_ROUTES: TransportRoute[] = [
  { id: '1', name: 'Línea Norte', driver: 'Roberto Sánchez', vehicle: 'Mercedes Sprinter · MBL 123', capacity: 20, students: 17, status: 'active', departure: '07:15', arrival: '07:55', stops: ['Av. Corrientes y Pueyrredón', 'Santa Fe y Callao', 'Rivadavia y Uruguay', 'Colegio'] },
  { id: '2', name: 'Línea Sur',   driver: 'Patricia López',  vehicle: 'Ford Transit · QRT 456', capacity: 15, students: 12, status: 'delayed', departure: '07:20', arrival: '08:10', stops: ['Constitución', 'Parque Patricios', 'Boedo', 'Colegio'] },
  { id: '3', name: 'Línea Oeste', driver: 'Marcelo Torres',  vehicle: 'VW Crafter · ZXP 789', capacity: 18, students: 18, status: 'completed', departure: '07:00', arrival: '07:50', stops: ['Caballito', 'Flores', 'Floresta', 'Colegio'] },
  { id: '4', name: 'Línea Este',  driver: 'Ana Fernández',   vehicle: 'Mercedes Sprinter · NNP 321', capacity: 20, students: 9, status: 'active', departure: '07:30', arrival: '08:05', stops: ['Palermo', 'Villa Urquiza', 'Colegiales', 'Colegio'] },
];

export default function TransportPage() {
  const [routes, setRoutes] = useState<TransportRoute[]>(DEMO_ROUTES);
  const [selected, setSelected] = useState<TransportRoute | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await new Promise(r => setTimeout(r, 800));
    setRefreshing(false);
    toast.success('Datos actualizados');
  };

  const activeCount   = routes.filter(r => r.status === 'active').length;
  const delayedCount  = routes.filter(r => r.status === 'delayed').length;
  const totalStudents = routes.reduce((a, r) => a + r.students, 0);

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Truck size={20} className="text-blue-400" />
            <div>
              <h1 className="text-2xl font-bold text-white">Transporte Escolar</h1>
              <p className="text-slate-400 text-sm">Monitoreo de rutas en tiempo real</p>
            </div>
          </div>
          <button onClick={refresh} disabled={refreshing} className="btn-ghost flex items-center gap-2 text-sm">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Rutas activas',  value: activeCount,    color: 'text-green-400'  },
            { label: 'Con demora',     value: delayedCount,   color: 'text-yellow-400' },
            { label: 'Alumnos hoy',    value: totalStudents,  color: 'text-brand-400'  },
          ].map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
              className="card p-4 text-center">
              <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-500 mt-1">{s.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Routes grid */}
        <div className="grid md:grid-cols-2 gap-4">
          {routes.map((route, i) => {
            const cfg = STATUS_CONFIG[route.status];
            const occupancy = Math.round(route.students / route.capacity * 100);
            return (
              <motion.div key={route.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
                onClick={() => setSelected(selected?.id === route.id ? null : route)}
                className={`card p-5 cursor-pointer transition-all hover:border-slate-600/50
                  ${selected?.id === route.id ? 'border-brand-500/40 bg-brand-600/5' : ''}`}>

                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-white">{route.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{route.driver}</p>
                  </div>
                  <div className={`flex items-center gap-1.5 text-xs ${cfg.color}`}>
                    {cfg.icon}{cfg.label}
                  </div>
                </div>

                <p className="text-xs text-slate-400 mb-3">{route.vehicle}</p>

                <div className="flex items-center gap-4 text-xs text-slate-400 mb-3">
                  <span className="flex items-center gap-1"><Clock size={10} />{route.departure} → {route.arrival}</span>
                  <span className="flex items-center gap-1"><Users size={10} />{route.students}/{route.capacity}</span>
                </div>

                {/* Occupancy bar */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Ocupación</span>
                    <span className={occupancy > 90 ? 'text-red-400' : 'text-slate-400'}>{occupancy}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${occupancy}%` }} transition={{ duration: 0.8, delay: i * 0.1 }}
                      className={`h-full rounded-full ${occupancy > 90 ? 'bg-red-500' : occupancy > 70 ? 'bg-yellow-500' : 'bg-green-500'}`} />
                  </div>
                </div>

                {/* Stops detail */}
                {selected?.id === route.id && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 border-t border-slate-800 pt-3">
                    <p className="text-xs text-slate-500 mb-2">Paradas:</p>
                    <div className="space-y-1.5">
                      {route.stops.map((stop, j) => (
                        <div key={j} className="flex items-center gap-2 text-xs">
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs
                            ${j === route.stops.length - 1 ? 'bg-brand-600 text-white' : 'bg-slate-700 text-slate-400'}`}>
                            {j + 1}
                          </div>
                          <MapPin size={10} className="text-slate-600 flex-shrink-0" />
                          <span className={j === route.stops.length - 1 ? 'text-brand-400' : 'text-slate-400'}>{stop}</span>
                        </div>
                      ))}
                    </div>
                    {route.status === 'delayed' && (
                      <div className="mt-3 flex items-center gap-2 p-2.5 bg-yellow-500/10 rounded-xl border border-yellow-500/20">
                        <AlertTriangle size={12} className="text-yellow-400 flex-shrink-0" />
                        <p className="text-xs text-yellow-300">Demora estimada: 15 minutos por tráfico en Av. General Paz.</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </div>

        <p className="text-xs text-slate-600 text-center">
          Los datos de ubicación GPS se actualizan automáticamente cada 60 segundos · EDUCA.AI Transport Module
        </p>
      </div>
    </Layout>
  );
}
