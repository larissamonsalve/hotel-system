'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { CargoFuncionario } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import { createReservaBalcaoSchema } from '@/schemas/admin.schema';
import OverviewSection from './ui/OverviewSection';
import FunilFinanceiroSection from './ui/FunilFinanceiroSection';
import ReservasLeadsSection from './ui/ReservasLeadsSection';
import GestaoHotelSection from './ui/GestaoHotelSection';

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

type ErrosReservaCampos = Partial<
  Record<'nome' | 'email' | 'whatsapp' | 'quartoId' | 'checkIn' | 'checkOut', string>
>;

function getLocalTodayISO(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Manaus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function formatarTelefoneInput(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 11);
  if (digitos.length === 0) return '';
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

export default function AdminDashboardClient({
  usuario,
  data,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const hojeISO = useMemo(() => getLocalTodayISO(), []);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const quartoDisponivelPadrao = useMemo(
    () =>
      data.quartos.find((q) => q.status === 'DISPONIVEL')?.id ||
      data.quartos[0]?.id ||
      '',
    [data.quartos]
  );

  const [modalReservaOpen, setModalReservaOpen] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novoWhats, setNovoWhats] = useState('');
  const [novoQuartoId, setNovoQuartoId] = useState(quartoDisponivelPadrao);
  const [novoCheckIn, setNovoCheckIn] = useState(hojeISO);
  const [novoCheckOut, setNovoCheckOut] = useState('');
  const [novoMetodo, setNovoMetodo] = useState<
    'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO'
  >('PIX');
  const [salvandoReserva, setSalvandoReserva] = useState(false);
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [errosCampos, setErrosCampos] = useState<ErrosReservaCampos>({});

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
    setNovoQuartoId(quartoDisponivelPadrao);
    setNovoCheckIn(hojeISO);
    setErroModal(null);
    setErrosCampos({});
    setModalReservaOpen(true);
  };

  const resumoEstadiaModal = useMemo(() => {
    if (!novoCheckIn || !novoCheckOut) return null;
    const inicio = new Date(`${novoCheckIn}T12:00:00.000Z`);
    const fim = new Date(`${novoCheckOut}T12:00:00.000Z`);
    const dias = Math.round(
      (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (dias <= 0 || dias > 60) return null;
    const quarto = data.quartos.find((q) => q.id === novoQuartoId);
    if (!quarto) return null;
    const total = Math.round(quarto.valorDiaria * dias * 100) / 100;
    return { dias, total };
  }, [data.quartos, novoCheckIn, novoCheckOut, novoQuartoId]);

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

  const handleCriarReservaBalcao = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModal(null);

    const payloadBruto = {
      nome: novoNome,
      email: novoEmail,
      whatsapp: novoWhats,
      quartoId: novoQuartoId || quartoDisponivelPadrao,
      checkIn: novoCheckIn,
      checkOut: novoCheckOut,
      metodoPagamento: novoMetodo,
      pagoIntegralNoAto: true,
    };

    const validacao = createReservaBalcaoSchema.safeParse(payloadBruto);
    if (!validacao.success) {
      const novosErros: ErrosReservaCampos = {};
      for (const issue of validacao.error.issues) {
        const campo = issue.path[0] as keyof ErrosReservaCampos | undefined;
        if (campo && !novosErros[campo]) {
          novosErros[campo] = issue.message;
        }
      }
      setErrosCampos(novosErros);
      setErroModal('Corrija os campos destacados antes de confirmar a reserva.');
      return;
    }

    if (validacao.data.checkIn < hojeISO) {
      setErrosCampos({
        checkIn: 'A data de entrada não pode ser anterior a hoje.',
      });
      setErroModal('Verifique a data de entrada informada.');
      return;
    }

    const quartoEscolhido = data.quartos.find(
      (q) => q.id === validacao.data.quartoId
    );
    if (quartoEscolhido?.status === 'MANUTENCAO') {
      setErrosCampos({
        quartoId: 'Este quarto está em manutenção. Escolha outra acomodação.',
      });
      setErroModal('Acomodação indisponível para reserva.');
      return;
    }

    setErrosCampos({});
    setSalvandoReserva(true);

    try {
      const res = await fetch(
        `/api/admin/${encodeURIComponent(data.hotel.slug)}/reservas`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadBruto),
        }
      );

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        field?: keyof ErrosReservaCampos;
      };

      if (!res.ok) {
        if (json.field) {
          setErrosCampos({ [json.field]: json.error || 'Valor inválido.' });
        }
        setErroModal(json.error || 'Erro ao registrar reserva.');
        return;
      }

      setModalReservaOpen(false);
      setNovoNome('');
      setNovoEmail('');
      setNovoWhats('');
      setNovoCheckOut('');
      setErrosCampos({});
      router.refresh();
    } catch {
      setErroModal('Erro de conexão com o servidor.');
    } finally {
      setSalvandoReserva(false);
    }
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
          {activeTab !== 'quartos' && (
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
                className="text-white font-bold py-3 px-5 rounded-xl text-sm inline-flex items-center gap-2 shadow-xs hover:opacity-90 transition-all cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Nova Reserva de Balcão
                </h2>
                <p className="text-xs text-slate-500">
                  Contabilizada automaticamente na Receita Presencial
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalReservaOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {erroModal && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{erroModal}</span>
              </div>
            )}

            <form onSubmit={handleCriarReservaBalcao} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome completo do hóspede
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={novoNome}
                  onChange={(e) => {
                    setNovoNome(e.target.value);
                    if (errosCampos.nome) {
                      setErrosCampos((prev) => ({ ...prev, nome: undefined }));
                    }
                  }}
                  placeholder="Ex.: Maria Oliveira"
                  className={`w-full px-4 py-2.5 border rounded-xl text-sm outline-none ${
                    errosCampos.nome
                      ? 'border-red-400 bg-red-50/30'
                      : 'border-slate-200 focus:border-slate-400'
                  }`}
                />
                {errosCampos.nome && (
                  <p className="text-[11px] font-medium text-red-600 mt-1">
                    {errosCampos.nome}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={novoEmail}
                    onChange={(e) => {
                      setNovoEmail(e.target.value);
                      if (errosCampos.email) {
                        setErrosCampos((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="hospede@email.com"
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosCampos.email
                        ? 'border-red-400 bg-red-50/30'
                        : 'border-slate-200 focus:border-slate-400'
                    }`}
                  />
                  {errosCampos.email && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosCampos.email}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={15}
                    value={novoWhats}
                    onChange={(e) => {
                      setNovoWhats(formatarTelefoneInput(e.target.value));
                      if (errosCampos.whatsapp) {
                        setErrosCampos((prev) => ({ ...prev, whatsapp: undefined }));
                      }
                    }}
                    placeholder="(92) 99999-9999"
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosCampos.whatsapp
                        ? 'border-red-400 bg-red-50/30'
                        : 'border-slate-200 focus:border-slate-400'
                    }`}
                  />
                  {errosCampos.whatsapp && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosCampos.whatsapp}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Acomodação
                </label>
                <select
                  value={novoQuartoId}
                  onChange={(e) => {
                    setNovoQuartoId(e.target.value);
                    if (errosCampos.quartoId) {
                      setErrosCampos((prev) => ({ ...prev, quartoId: undefined }));
                    }
                  }}
                  className={`w-full px-4 py-2.5 border rounded-xl text-sm bg-white outline-none ${
                    errosCampos.quartoId ? 'border-red-400' : 'border-slate-200'
                  }`}
                >
                  {data.quartos.map((q) => (
                    <option
                      key={q.id}
                      value={q.id}
                      disabled={q.status === 'MANUTENCAO'}
                    >
                      Quarto {q.numero} — {q.tipo} ({formatBRL(q.valorDiaria)}/noite)
                      {q.status === 'MANUTENCAO' ? ' [Manutenção]' : ''}
                    </option>
                  ))}
                </select>
                {errosCampos.quartoId && (
                  <p className="text-[11px] font-medium text-red-600 mt-1">
                    {errosCampos.quartoId}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Check-in
                  </label>
                  <input
                    type="date"
                    required
                    min={hojeISO}
                    value={novoCheckIn}
                    onChange={(e) => {
                      const novaEntrada = e.target.value;
                      setNovoCheckIn(novaEntrada);
                      if (novoCheckOut && novoCheckOut <= novaEntrada) {
                        setNovoCheckOut('');
                      }
                      if (errosCampos.checkIn) {
                        setErrosCampos((prev) => ({ ...prev, checkIn: undefined }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosCampos.checkIn ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {errosCampos.checkIn && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosCampos.checkIn}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Check-out
                  </label>
                  <input
                    type="date"
                    required
                    min={novoCheckIn || hojeISO}
                    value={novoCheckOut}
                    onChange={(e) => {
                      setNovoCheckOut(e.target.value);
                      if (errosCampos.checkOut) {
                        setErrosCampos((prev) => ({ ...prev, checkOut: undefined }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosCampos.checkOut ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {errosCampos.checkOut && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosCampos.checkOut}
                    </p>
                  )}
                </div>
              </div>

              {resumoEstadiaModal && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/70 flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-900">
                    Resumo ({resumoEstadiaModal.dias}{' '}
                    {resumoEstadiaModal.dias === 1 ? 'diária' : 'diárias'})
                  </span>
                  <strong className="font-bold text-emerald-800 text-sm">
                    {formatBRL(resumoEstadiaModal.total)}
                  </strong>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Método recebido na recepção
                </label>
                <select
                  value={novoMetodo}
                  onChange={(e) =>
                    setNovoMetodo(
                      e.target.value as
                        | 'PIX'
                        | 'CARTAO_CREDITO'
                        | 'CARTAO_DEBITO'
                        | 'DINHEIRO'
                    )
                  }
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value="PIX">Pix Presencial</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={salvandoReserva}
                className="w-full text-white font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: data.hotel.corSecundaria }}
              >
                {salvandoReserva && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar Reserva Presencial
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}