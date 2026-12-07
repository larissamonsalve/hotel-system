'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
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
import HospedesSection from './ui/HospedesSection';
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

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

export default function AdminDashboardClient({
  usuario,
  data,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const corPrincipal = sanitizeHexColor(data.hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(data.hotel.corSecundaria, '#8B1E32');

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

  const possuiPendencias =
    data.funil.reservasPendentes > 0 || data.funil.abandonosPreOtp > 0;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    {
      id: 'reservas',
      label: 'Reservas',
      icon: CalendarDays,
      badge: data.funil.reservasPendentes > 0 ? data.funil.reservasPendentes : undefined,
    },
    { id: 'quartos', label: 'Quartos', icon: BedDouble },
    { id: 'leads', label: 'Hóspedes', icon: Users },
    { id: 'relatorios', label: 'Relatórios & Caixa', icon: BarChart3 },
    ...(usuario.cargo === CargoFuncionario.ADMIN
      ? [{ id: 'configuracoes' as const, label: 'Configurações', icon: Settings }]
      : []),
  ];

  const titulosCompactos: Partial<Record<AdminTab, { titulo: string; subtitulo: string }>> =
    {
      leads: {
        titulo: 'Hóspedes',
        subtitulo: 'Contas cadastradas, verificação de e-mail e ficha de check-in',
      },
      relatorios: {
        titulo: 'Relatórios & Caixa',
        subtitulo: 'Faturamento, entradas do caixa, formas de pagamento e desempenho de reservas',
      },
      configuracoes: {
        titulo: 'Configurações',
        subtitulo: 'Identidade visual, dados do estabelecimento e equipe',
      },
    };

  const cabecalhoCompactoAtivo = titulosCompactos[activeTab];

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push(`/admin/${data.hotel.slug}/login`);
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#f4f6f5] flex font-sans text-slate-900">
      <style>{`
        @keyframes hsHeaderFade {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes hsToastDrop {
          0% { opacity: 0; transform: translateY(-8px) scale(0.99); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .hs-header-enter {
          animation: hsHeaderFade 0.3s cubic-bezier(0.16, 1, 0.3, 1) backwards;
        }
        .hs-toast-drop {
          animation: hsToastDrop 0.25s cubic-bezier(0.16, 1, 0.3, 1) backwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-header-enter, .hs-toast-drop {
            animation: none !important;
          }
        }
      `}</style>

      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-[2px] lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 text-white flex flex-col justify-between shadow-xl lg:shadow-none transition-transform duration-300 ease-out lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ backgroundColor: corPrincipal }}
      >
        <div className="p-5 flex-1 overflow-y-auto">
          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/12 flex items-center justify-between gap-2.5 mb-6 backdrop-blur-xs">
            <div className="flex items-center gap-3 min-w-0">
              {data.hotel.logoUrl ? (
                <div className="relative w-10 h-10 rounded-xl bg-white p-1.5 overflow-hidden shrink-0 shadow-xs flex items-center justify-center">
                  <Image
                    src={data.hotel.logoUrl}
                    alt={`Logo ${data.hotel.nome}`}
                    fill
                    unoptimized
                    className="object-contain p-1"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-bold text-base shrink-0">
                  {data.hotel.nome.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <p
                  title={data.hotel.nome}
                  className="text-sm font-bold leading-tight truncate"
                >
                  {data.hotel.nome}
                </p>
                <p
                  title={data.hotel.endereco || `/${data.hotel.slug}`}
                  className="text-[11px] text-white/70 truncate mt-0.5"
                >
                  {data.hotel.endereco || `/${data.hotel.slug}`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fechar menu"
              className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const ativo = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateTab(item.id)}
                  className={`group relative w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm transition-all duration-200 cursor-pointer ${
                    ativo
                      ? 'bg-white/16 text-white font-semibold shadow-2xs'
                      : 'text-white/75 font-medium hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {ativo && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-white"
                    />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        ativo ? 'scale-105' : 'group-hover:translate-x-0.5'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-400/25 text-amber-200 text-[10px] font-bold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-white/10 space-y-1.5">
          <Link
            href={`/h/${data.hotel.slug}`}
            target="_blank"
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white transition-all"
          >
            <span>Ver site público</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-200 hover:bg-white/10 hover:text-red-100 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-10 pr-9 py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-sm outline-none focus:bg-white focus:border-slate-300 focus:ring-2 focus:ring-slate-900/5 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => handleNavigateTab('leads')}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 relative transition-colors cursor-pointer"
              title="Ver hóspedes recentes"
            >
              <Bell className="w-5 h-5" />
              {possuiPendencias && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
            </button>

            <div className="flex items-center gap-3 pl-3 border-l border-slate-200">
              <div
                className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-2xs"
                style={{ backgroundColor: corPrincipal }}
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
                <span className="hidden xs:inline">Sair</span>
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-7 max-w-7xl w-full mx-auto space-y-6">
          {avisoTopo && (
            <div
              role="status"
              className="hs-toast-drop p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-2xs"
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {avisoTopo}
              </span>
              <button
                type="button"
                onClick={() => setAvisoTopo(null)}
                className="p-1 rounded-lg hover:bg-emerald-100/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="hs-header-enter flex flex-wrap items-end justify-between gap-4">
              <div>
                <p
                  className="text-[11px] font-bold tracking-widest uppercase mb-1"
                  style={{ color: corPrincipal }}
                >
                  {dataCabecalho}
                </p>
                <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
                  Olá, {primeiroNome}.
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Resumo operacional e financeiro do {data.hotel.nome} em tempo real.
                </p>
              </div>

              <button
                type="button"
                onClick={abrirModalNovaReserva}
                className="text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs hover:opacity-95 hover:-translate-y-0.5 transition-all cursor-pointer"
                style={{ backgroundColor: corSecundaria }}
              >
                <Plus className="w-4 h-4" />
                Nova reserva
              </button>
            </div>
          )}

          {cabecalhoCompactoAtivo && (
            <div
              key={`hdr-${activeTab}`}
              className="hs-header-enter flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
                  {cabecalhoCompactoAtivo.titulo}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cabecalhoCompactoAtivo.subtitulo}
                </p>
              </div>

              {activeTab !== 'configuracoes' && (
                <button
                  type="button"
                  onClick={abrirModalNovaReserva}
                  style={{ backgroundColor: corSecundaria }}
                  className="text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs hover:opacity-95 hover:-translate-y-0.5 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nova reserva
                </button>
              )}
            </div>
          )}

          <div key={activeTab}>
            {activeTab === 'dashboard' && (
              <OverviewSection data={data} onNavigateTab={handleNavigateTab} />
            )}

            {activeTab === 'reservas' && (
              <ReservasLeadsSection
                slug={data.hotel.slug}
                searchQuery={searchQuery}
                data={data}
                onNovaReserva={abrirModalNovaReserva}
              />
            )}

            {activeTab === 'leads' && (
              <HospedesSection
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
          </div>
        </main>
      </div>

      {modalReservaOpen && (
        <ModalNovaReservaBalcao
          key={`walkin-header-${modalSessionKey}`}
          slug={data.hotel.slug}
          corPrincipal={corPrincipal}
          corSecundaria={corSecundaria}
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