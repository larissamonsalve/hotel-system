'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Home,
  CalendarDays,
  BedDouble,
  Users,
  BarChart3,
  Settings,
  Search,
  Bell,
  Plus,
  LogOut,
  ExternalLink,
  Menu,
  X,
  CheckCircle2,
} from 'lucide-react';
import { CargoFuncionario } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import OverviewSection from './ui/OverviewSection';
import FunilFinanceiroSection from './ui/FunilFinanceiroSection';
import ReservasLeadsSection from './ui/ReservasLeadsSection';
import GestaoHotelSection from './ui/GestaoHotelSection';
import ModalNovaReservaBalcao from './ui/ModalNovaReservaBalcao';

type AdminTab =
  | 'dashboard'
  | 'reservas'
  | 'quartos'
  | 'leads'
  | 'relatorios'
  | 'configuracoes';

interface AdminDashboardClientProps {
  usuario: {
    nome: string;
    usuario: string;
    cargo: CargoFuncionario;
  };
  data: DashboardOverviewData;
}

export default function AdminDashboardClient({
  usuario,
  data,
}: AdminDashboardClientProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalReservaOpen, setModalReservaOpen] = useState(false);
  const [modalSessionKey, setModalSessionKey] = useState(0);
  const [avisoTopo, setAvisoTopo] = useState<string | null>(null);

  useEffect(() => {
    const handleWindowFocus = () => {
      router.refresh();
    };

    window.addEventListener('focus', handleWindowFocus);
    return () => {
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [router]);

  const handleNavigateTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    router.refresh();
  };

  const abrirModalNovaReserva = () => {
    setModalSessionKey((prev) => prev + 1);
    setModalReservaOpen(true);
  };

  const primeiroNome = usuario.nome.split(' ')[0];
  const iniciais = usuario.nome
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  const dataCabecalho = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Manaus',
  })
    .format(new Date())
    .toUpperCase();

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ElementType }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'reservas', label: 'Reservas', icon: CalendarDays },
    { id: 'quartos', label: 'Quartos', icon: BedDouble },
    { id: 'leads', label: 'Hóspedes', icon: Users },
    { id: 'relatorios', label: 'Relatórios & Caixa', icon: BarChart3 },
    ...(usuario.cargo === CargoFuncionario.ADMIN
      ? [{ id: 'configuracoes' as const, label: 'Configurações', icon: Settings }]
      : []),
  ];

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push(`/admin/${data.hotel.slug}/login`);
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#f4f6f5] flex font-sans text-slate-900">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 text-white flex flex-col justify-between transition-transform lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ backgroundColor: data.hotel.corPrincipal }}
      >
        <div className="p-5 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between mb-6 px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center">
                <Building2
                  className="w-5 h-5"
                  style={{ color: data.hotel.corPrincipal }}
                />
              </div>
              <span className="text-base tracking-tight">
                Hotel <strong className="font-bold">System</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-white/80"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10 flex items-center gap-3 mb-6">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center font-bold text-sm shrink-0">
              {data.hotel.nome.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{data.hotel.nome}</p>
              <p className="text-[11px] text-white/65 truncate">
                {data.hotel.endereco || `/${data.hotel.slug}`}
              </p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const ativo = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                    ativo
                      ? 'bg-white/15 text-white font-semibold shadow-2xs'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-white/10 space-y-2">
          <Link
            href={`/h/${data.hotel.slug}`}
            target="_blank"
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-white/80 hover:bg-white/10 transition-all"
          >
            <span>Ver site público</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-200 hover:bg-white/10 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab === 'dashboard' && e.target.value.trim()) {
                    setActiveTab('reservas');
                  }
                }}
                placeholder="Buscar reserva, código ou hóspede..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-300"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => handleNavigateTab('leads')}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 relative cursor-pointer"
              title="Ver hóspedes recentes"
            >
              <Bell className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
              <div
                className="w-9 h-9 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                style={{ backgroundColor: data.hotel.corPrincipal }}
              >
                {iniciais}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {usuario.nome}
                </p>
                <p className="text-[11px] text-slate-500">
                  {usuario.cargo === 'ADMIN' ? 'Administrador' : 'Recepcionista'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                title="Sair do painel"
                className="ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-red-200 hover:bg-red-50 text-xs font-semibold text-slate-600 hover:text-red-600 transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-7">
          {avisoTopo && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {avisoTopo}
              </span>
              <button
                type="button"
                onClick={() => setAvisoTopo(null)}
                className="p-1 rounded-lg hover:bg-emerald-100/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab !== 'quartos' && activeTab !== 'reservas' && (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p
                  className="text-[11px] font-bold tracking-widest uppercase mb-1.5"
                  style={{ color: data.hotel.corPrincipal }}
                >
                  {dataCabecalho}
                </p>
                <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
                  Olá, {primeiroNome}.
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Aqui está o resumo estratégico e operacional do {data.hotel.nome}.
                </p>
              </div>

              <button
                type="button"
                onClick={abrirModalNovaReserva}
                className="text-white font-bold py-3 px-5 rounded-xl text-sm inline-flex items-center gap-2 shadow-xs hover:opacity-95 hover:-translate-y-0.5 transition-all cursor-pointer"
                style={{ backgroundColor: data.hotel.corSecundaria }}
              >
                <Plus className="w-4 h-4" />
                Nova reserva
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <OverviewSection data={data} onNavigateTab={handleNavigateTab} />
          )}

          {activeTab === 'reservas' && (
            <ReservasLeadsSection
              mode="reservas"
              slug={data.hotel.slug}
              searchQuery={searchQuery}
              data={data}
              onNovaReserva={abrirModalNovaReserva}
            />
          )}

          {activeTab === 'leads' && (
            <ReservasLeadsSection
              mode="leads"
              slug={data.hotel.slug}
              searchQuery={searchQuery}
              data={data}
            />
          )}

          {activeTab === 'relatorios' && <FunilFinanceiroSection data={data} />}

          {activeTab === 'quartos' && (
            <GestaoHotelSection
              mode="quartos"
              slug={data.hotel.slug}
              cargoUsuario={usuario.cargo}
              data={data}
            />
          )}

          {activeTab === 'configuracoes' && (
            <GestaoHotelSection
              mode="configuracoes"
              slug={data.hotel.slug}
              cargoUsuario={usuario.cargo}
              data={data}
            />
          )}
        </main>
      </div>

      {modalReservaOpen && (
        <ModalNovaReservaBalcao
          key={`walkin-header-${modalSessionKey}`}
          slug={data.hotel.slug}
          corPrincipal={data.hotel.corPrincipal}
          corSecundaria={data.hotel.corSecundaria}
          quartos={data.quartos}
          reservas={data.reservas}
          onClose={() => setModalReservaOpen(false)}
          onSuccess={(codigoLocalizador) => {
            setModalReservaOpen(false);
            setAvisoTopo(
              `Reserva presencial #${codigoLocalizador} registrada com sucesso.`
            );
            router.refresh();
          }}
        />
      )}
    </div>
  );
}