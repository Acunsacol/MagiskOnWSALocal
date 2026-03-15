'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/lib/store';
import {
  GraduationCap, LayoutDashboard, BookOpen, Users, BarChart3,
  MessageSquare, Settings, LogOut, Menu, X, ChevronRight,
  Gamepad2, Bell, Building2, User, Truck, Wrench, Heart
} from 'lucide-react';
import AIChatWidget from './AIChatWidget';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  roles: string[];
}

const NAV: NavItem[] = [
  { href: '/dashboard',   label: 'Inicio',         icon: LayoutDashboard, roles: ['*'] },
  { href: '/courses',     label: 'Cursos',          icon: BookOpen,        roles: ['*'] },
  { href: '/users',       label: 'Usuarios',        icon: Users,           roles: ['super_director','director','academic_secretary'] },
  { href: '/director',    label: 'Métricas',        icon: BarChart3,       roles: ['super_director','director','pedagogical_coordinator'] },
  { href: '/teacher',     label: 'Mi Aula',         icon: GraduationCap,   roles: ['teacher'] },
  { href: '/profile',     label: 'Mi Perfil',       icon: User,            roles: ['student'] },
  { href: '/parent',      label: 'Mis Hijos',       icon: Heart,           roles: ['parent'] },
  { href: '/maintenance', label: 'Maestranza',       icon: Wrench,          roles: ['maintenance'] },
  { href: '/transport',   label: 'Transporte',       icon: Truck,           roles: ['it_admin','director','super_director'] },
  { href: '/ai-chat',     label: 'Asistente IA',    icon: MessageSquare,   roles: ['*'] },
  { href: '/institution', label: 'Institución',     icon: Building2,       roles: ['super_director','director','it_admin'] },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const { user, logout, isAuthenticated } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) router.replace('/login');
  }, []);

  const visibleNav = NAV.filter(item =>
    item.roles.includes('*') || item.roles.includes(user?.role || '')
  );

  const roleColor: Record<string, string> = {
    super_director: 'text-purple-400',
    director: 'text-blue-400',
    teacher: 'text-green-400',
    student: 'text-yellow-400',
    parent: 'text-pink-400',
    academic_secretary: 'text-cyan-400',
  };

  return (
    <div className="flex min-h-screen bg-slate-950">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-300
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>

        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center flex-shrink-0">
            <GraduationCap size={16} className="text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-white gradient-text">EDUCA.AI</div>
            <div className="text-xs text-slate-500 truncate">{user?.institution_name || 'Super Admin'}</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map(item => {
            const active = pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                  ${active ? 'bg-brand-600/20 text-brand-400 border border-brand-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
                <item.icon size={16} />
                {item.label}
                {active && <ChevronRight size={12} className="ml-auto" />}
              </Link>
            );
          })}
        </nav>

        {/* User */}
        <div className="px-4 py-4 border-t border-slate-800">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
              {(user?.first_name || user?.name || '?')[0].toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">
                {user?.first_name || user?.name}
              </div>
              <div className={`text-xs ${roleColor[user?.role || ''] || 'text-slate-500'} capitalize truncate`}>
                {user?.role?.replace(/_/g, ' ')}
              </div>
            </div>
          </div>
          <button onClick={logout} className="flex items-center gap-2 w-full text-slate-400 hover:text-red-400 text-xs py-1.5 transition-colors">
            <LogOut size={14} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main content */}
      <div className="flex-1 lg:ml-60 flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-20 bg-slate-950/80 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden btn-ghost p-2">
            <Menu size={18} />
          </button>
          <div className="flex-1" />
          <button className="btn-ghost p-2 relative">
            <Bell size={16} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-brand-500 rounded-full" />
          </button>
        </header>

        {/* Page content */}
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>

      {/* Floating AI Chat Widget */}
      <AIChatWidget />
    </div>
  );
}
