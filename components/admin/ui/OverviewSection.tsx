'use client';

import React, { useState } from 'react';
import {
  BedDouble,
  BarChart3,
  Users,
  CalendarCheck2,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  ShoppingBag,
  Wallet,
  Globe,
  Store,
  Clock,
} from 'lucide-react';
import { OrigemReserva, StatusReserva } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

type PeriodoOcupacaoFiltro = 'semana' | 'mes' | 'trimestre';

type AdminNavTarget =
  | 'dashboard'
  | 'reservas'
  | 'leads'
  | 'quartos'
  | 'relatorios'
  | 'configuracoes';

interface OverviewSectionProps {
  data: DashboardOverviewData;
  onNavigateTab: (tab: AdminNavTarget) => void;
}

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(val);
}

function formatEstadiaCurta(checkInISO: string, checkOutISO: string): string {
  const inDate = new Date(checkInISO);
  const outDate = new Date(checkOutISO);
  const diaIn = String(inDate.getUTCDate()).padStart(2, '0');
  const diaOut = String(outDate.getUTCDate()).padStart(2, '0');
  const mes = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(outDate)
    .replace('.', '');
  return `${diaIn}–${diaOut} ${mes}`;
}

function calcularDiarias(checkInISO: string, checkOutISO: string): number {
  const inicio = new Date(`${checkInISO.slice(0, 10)}T00:00:00.000Z`);
  const fim = new Date(`${checkOutISO.slice(0, 10)}T00:00:00.000Z`);
  return Math.max(
    1,
    Math.round((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24))
  );
}

function extrairIniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();
}

export function renderReservaStatusBadge(status: StatusReserva) {
  switch (status) {
    case StatusReserva.TAXA_RESERVA:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
          Confirmada (30%)
        </span>
      );
    case StatusReserva.CONFIRMADA_BALCAO:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
          Confirmada
        </span>
      );
    case StatusReserva.EM_ANDAMENTO:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/80 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-pulse shrink-0" />
          Em estadia
        </span>
      );
    case StatusReserva.FINALIZADA:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 whitespace-nowrap">
          Finalizada
        </span>
      );
    case StatusReserva.CANCELADA:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200/70 whitespace-nowrap">
          Cancelada
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          Pendente
        </span>
      );
  }
}

export default function OverviewSection({ data, onNavigateTab }: OverviewSectionProps) {
  const { kpis, ocupacaoPeriodos, movimentoHoje, funil, conciliacao, hotel } = data;
  const corPrincipal = sanitizeHexColor(hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(hotel.corSecundaria, '#8B1E32');

  const [periodoOcupacao, setPeriodoOcupacao] =
    useState<PeriodoOcupacaoFiltro>('semana');

  const kpiCards: Array<{
    label: string;
    value: string;
    delta: number;
    icon: React.ElementType;
    target: AdminNavTarget;
    iconBg: string;
    iconColor: string;
  }> = [
    {
      label: 'Taxa de ocupação',
      value: `${kpis.taxaOcupacao}%`,
      delta: kpis.deltaOcupacao,
      icon: BedDouble,
      target: 'quartos',
      iconBg: `${corPrincipal}14`,
      iconColor: corPrincipal,
    },
    {
      label: 'Faturamento do mês',
      value: formatBRL(kpis.faturamentoMes),
      delta: kpis.deltaFaturamento,
      icon: BarChart3,
      target: 'relatorios',
      iconBg: '#ecfdf5',
      iconColor: '#047857',
    },
    {
      label: 'Novos hóspedes',
      value: String(kpis.novosLeadsMes),
      delta: kpis.deltaLeads,
      icon: Users,
      target: 'leads',
      iconBg: '#f0f9ff',
      iconColor: '#0369a1',
    },
    {
      label: 'Reservas confirmadas',
      value: String(kpis.reservasConfirmadasMes),
      delta: kpis.deltaReservas,
      icon: CalendarCheck2,
      target: 'reservas',
      iconBg: `${corSecundaria}14`,
      iconColor: corSecundaria,
    },
  ];

  const configPeriodo: Record<
    PeriodoOcupacaoFiltro,
    { titulo: string; subtitulo: string; gridCols: string; barMaxW: string }
  > = {
    semana: {
      titulo: 'Ocupação semanal',
      subtitulo: 'Desempenho dos últimos 7 dias',
      gridCols: 'grid-cols-7',
      barMaxW: 'max-w-[44px]',
    },
    mes: {
      titulo: 'Ocupação mensal',
      subtitulo: 'Desempenho das últimas 4 semanas',
      gridCols: 'grid-cols-4',
      barMaxW: 'max-w-[64px]',
    },
    trimestre: {
      titulo: 'Ocupação trimestral',
      subtitulo: 'Desempenho dos últimos 3 meses',
      gridCols: 'grid-cols-3',
      barMaxW: 'max-w-[76px]',
    },
  };

  const serieAtiva = ocupacaoPeriodos[periodoOcupacao];
  const metaGrafico = configPeriodo[periodoOcupacao];

  const percOcupadosBarra =
    movimentoHoje.totalQuartos > 0
      ? Math.min(
          100,
          Math.round((movimentoHoje.quartosOcupados / movimentoHoje.totalQuartos) * 100)
        )
      : 0;

  const hojeCurto = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Manaus',
  }).format(new Date());

  const reservasRecentes = data.reservas.slice(0, 6);

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes hsOverviewFade {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes hsBarRise {
          0% { transform: scaleY(0); opacity: 0.4; }
          100% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes hsBarSweep {
          0% { transform: scaleX(0); }
          100% { transform: scaleX(1); }
        }
        .hs-ov-enter {
          animation: hsOverviewFade 0.36s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-bar-rise {
          transform-origin: bottom;
          animation: hsBarRise 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-bar-sweep {
          transform-origin: left;
          animation: hsBarSweep 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-ov-enter, .hs-bar-rise, .hs-bar-sweep {
            animation: none !important;
          }
        }
      `}</style>

      {/* KPIs Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          const positivo = card.delta >= 0;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigateTab(card.target)}
              style={{ animationDelay: `${idx * 55}ms` }}
              className="hs-ov-enter group text-left bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{
                      backgroundColor: card.iconBg,
                      color: card.iconColor,
                    }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-medium text-slate-600 truncate">
                    {card.label}
                  </span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
              </div>

              <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums mb-2.5">
                {card.value}
              </p>

              <div className="flex items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-bold tabular-nums ${
                    positivo
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-600'
                  }`}
                >
                  {positivo ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  {positivo ? `+${card.delta}%` : `${card.delta}%`}
                </span>
                <span className="text-slate-400 truncate">vs. período anterior</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Gráfico de Ocupação + Movimento de Hoje */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          style={{ animationDelay: '120ms' }}
          className="hs-ov-enter lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                {metaGrafico.titulo}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{metaGrafico.subtitulo}</p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
              {(
                [
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mês' },
                  { id: 'trimestre', label: 'Trimestre' },
                ] as const
              ).map((opcao) => {
                const ativo = periodoOcupacao === opcao.id;
                return (
                  <button
                    key={opcao.id}
                    type="button"
                    onClick={() => setPeriodoOcupacao(opcao.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                      ativo
                        ? 'bg-white text-slate-900 font-bold shadow-xs'
                        : 'text-slate-500 font-medium hover:text-slate-800'
                    }`}
                  >
                    {opcao.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pb-3 mb-5 border-b border-slate-100">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: corPrincipal }}
              />
              Taxa de ocupação
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 font-bold text-slate-800 tabular-nums">
              Média {serieAtiva.media}%
            </span>
          </div>

          <div className="relative">
            {/* Linhas guias sutis */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-6 bottom-0 flex flex-col justify-between"
            >
              <div className="border-t border-dashed border-slate-100" />
              <div className="border-t border-dashed border-slate-100" />
              <div className="border-t border-slate-100" />
            </div>

            <div
              key={periodoOcupacao}
              className={`relative z-10 grid ${metaGrafico.gridCols} gap-2.5 sm:gap-5 items-end h-52 pt-6 px-1`}
            >
              {serieAtiva.pontos.map((p, idx) => {
                const alturaVisual = p.percentual > 0 ? Math.max(12, p.percentual) : 6;
                return (
                  <div
                    key={`${periodoOcupacao}-${p.label}-${p.sublabel}`}
                    className="flex flex-col items-center justify-end h-full group"
                  >
                    <span className="text-[11px] font-bold text-slate-600 group-hover:text-slate-900 tabular-nums mb-2 transition-colors">
                      {p.percentual}%
                    </span>
                    <div
                      className={`w-full ${metaGrafico.barMaxW} h-36 flex items-end justify-center`}
                    >
                      <div
                        className="hs-bar-rise w-full rounded-t-xl transition-all duration-300 group-hover:brightness-110 group-hover:shadow-sm"
                        style={{
                          height: `${alturaVisual}%`,
                          animationDelay: `${idx * 45}ms`,
                          background:
                            p.percentual > 0
                              ? `linear-gradient(180deg, ${corPrincipal} 0%, ${corPrincipal}75 100%)`
                              : '#e2e8f0',
                        }}
                        title={`${p.label} (${p.sublabel}): ${p.percentual}%`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className={`grid ${metaGrafico.gridCols} gap-2.5 sm:gap-5 pt-3 text-center`}
          >
            {serieAtiva.pontos.map((p) => (
              <div key={`lbl-${periodoOcupacao}-${p.label}-${p.sublabel}`}>
                <p className="text-xs font-semibold text-slate-700">{p.label}</p>
                <p className="text-[10px] text-slate-400 tabular-nums">{p.sublabel}</p>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{ animationDelay: '180ms' }}
          className="hs-ov-enter lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Movimento de hoje
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Ao vivo
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-5 capitalize">{hojeCurto}</p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => onNavigateTab('reservas')}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50/80 hover:bg-emerald-50/60 border border-slate-100 hover:border-emerald-200/70 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Check-ins</p>
                    <p className="text-[11px] text-slate-500">Previstos e realizados</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {movimentoHoje.checkInsHoje}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('reservas')}
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50/80 hover:bg-indigo-50/60 border border-slate-100 hover:border-indigo-200/70 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100/80 text-indigo-700 flex items-center justify-center shrink-0">
                    <ArrowLeft className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Check-outs</p>
                    <p className="text-[11px] text-slate-500">Previstos e realizados</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {movimentoHoje.checkOutsHoje}
                </span>
              </button>
            </div>

            <div className="mt-5 pt-5 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-600 font-medium">Quartos ocupados</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {movimentoHoje.quartosOcupados} de {movimentoHoje.totalQuartos} (
                  {percOcupadosBarra}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="hs-bar-sweep h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${percOcupadosBarra}%`,
                    backgroundColor: corSecundaria,
                  }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">
                <strong className="text-slate-700">
                  {movimentoHoje.quartosDisponiveis}
                </strong>{' '}
                {movimentoHoje.quartosDisponiveis === 1
                  ? 'quarto disponível agora'
                  : 'quartos disponíveis agora'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('quartos')}
            className="group mt-5 w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            style={{ color: corPrincipal }}
          >
            <span>Ver mapa de quartos</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>

      {/* Resumo Comercial & Caixa */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          style={{ animationDelay: '220ms' }}
          className="hs-ov-enter bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs hover:shadow-sm transition-shadow"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: `${corPrincipal}14`, color: corPrincipal }}
              >
                <ShoppingBag className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Relatório de vendas</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('relatorios')}
              className="group inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
              style={{ color: corPrincipal }}
            >
              Ver relatório
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center bg-slate-50 rounded-xl p-3.5 mb-3.5 border border-slate-100">
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wide">
                Solicitações
              </p>
              <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {funil.totalOportunidades}
              </p>
            </div>
            <div className="border-x border-slate-200/80">
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wide">
                Não concluídas
              </p>
              <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
                {funil.naoConcluidas}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wide">
                Confirmadas
              </p>
              <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                {funil.vendasConfirmadas}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-slate-500 flex items-center justify-between gap-2">
              <span>
                Taxa de conversão ({funil.vendasOnline} online · {funil.vendasPresenciais}{' '}
                balcão)
              </span>
              <strong className="text-slate-900 text-sm tabular-nums">
                {funil.taxaConversaoGlobal}%
              </strong>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="hs-bar-sweep h-full rounded-full"
                style={{
                  width: `${Math.min(100, funil.taxaConversaoGlobal)}%`,
                  backgroundColor: corPrincipal,
                }}
              />
            </div>
          </div>
        </div>

        <div
          style={{ animationDelay: '260ms' }}
          className="hs-ov-enter bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs hover:shadow-sm transition-shadow"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: `${corPrincipal}14`, color: corPrincipal }}
              >
                <Wallet className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Relatórios do caixa</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('relatorios')}
              className="group inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer"
              style={{ color: corPrincipal }}
            >
              Ver caixa
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3.5">
            <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-100">
              <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">
                Receita Digital (Taxas 30%)
              </p>
              <p className="text-lg font-bold text-emerald-950 mt-1 tabular-nums">
                {formatBRL(conciliacao.receitaDigitalSinais)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">
                Receita Presencial (Balcão/70%)
              </p>
              <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                {formatBRL(conciliacao.receitaPresencialTotal)}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center justify-between gap-2 pt-1">
            <span>Previsão de saldo (70%) a receber nos check-ins:</span>
            <strong className="text-slate-900 text-sm tabular-nums">
              {formatBRL(conciliacao.previsaoSaldoCheckin70)}
            </strong>
          </p>
        </div>
      </div>

      {/* Reservas Recentes */}
      <div
        style={{ animationDelay: '300ms' }}
        className="hs-ov-enter bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden"
      >
        <div className="p-5 sm:px-6 flex items-center justify-between border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Reservas recentes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Últimas atualizações de reservas do site público e balcão
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('reservas')}
            className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/80 hover:bg-slate-200/70 text-xs font-bold transition-colors cursor-pointer"
            style={{ color: corPrincipal }}
          >
            <span>Ver todas</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        {/* Cards mobile sem scroll lateral */}
        <div className="md:hidden divide-y divide-slate-100">
          {reservasRecentes.map((r) => (
            <button
              key={`mob-ov-${r.id}`}
              type="button"
              onClick={() => onNavigateTab('reservas')}
              className="w-full text-left p-4 hover:bg-slate-50/70 transition-colors space-y-2.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900">
                    #{r.codigoLocalizador}
                  </span>
                  {r.origem === OrigemReserva.ONLINE ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700">
                      <Globe className="w-2.5 h-2.5" />
                      Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                      <Store className="w-2.5 h-2.5" />
                      Balcão
                    </span>
                  )}
                </div>
                {renderReservaStatusBadge(r.status)}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {r.hospedeNome}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Quarto {r.quartoNumero} · {formatEstadiaCurta(r.checkInISO, r.checkOutISO)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatBRL(r.valorTotal)}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
                    Pago {formatBRL(r.valorPago)}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Tabela compacta desktop */}
        <div className="hidden md:block">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="py-3.5 pl-6 pr-3">Reserva</th>
                <th className="py-3.5 px-3">Hóspede</th>
                <th className="py-3.5 px-3">Acomodação & Estadia</th>
                <th className="py-3.5 px-3">Situação</th>
                <th className="py-3.5 pl-3 pr-6 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservasRecentes.map((r, idx) => {
                const diarias = calcularDiarias(r.checkInISO, r.checkOutISO);
                return (
                  <tr
                    key={r.id}
                    onClick={() => onNavigateTab('reservas')}
                    style={{ animationDelay: `${320 + idx * 35}ms` }}
                    className="hs-ov-enter hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-6 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 font-mono">
                          #{r.codigoLocalizador}
                        </span>
                        {r.origem === OrigemReserva.ONLINE ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700">
                            <Globe className="w-2.5 h-2.5" />
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700">
                            <Store className="w-2.5 h-2.5" />
                            Balcão
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-xl text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: corPrincipal }}
                        >
                          {extrairIniciais(r.hospedeNome)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate max-w-[190px]">
                            {r.hospedeNome}
                          </p>
                          <p className="text-xs text-slate-400 truncate max-w-[190px]">
                            {r.hospedeEmail}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-slate-800">
                        Quarto {r.quartoNumero}{' '}
                        <span className="font-normal text-slate-500">· {r.quartoTipo}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatEstadiaCurta(r.checkInISO, r.checkOutISO)} ({diarias}{' '}
                        {diarias === 1 ? 'diária' : 'diárias'})
                      </p>
                    </td>
                    <td className="py-3.5 px-3">{renderReservaStatusBadge(r.status)}</td>
                    <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                      <p className="font-bold text-slate-900 tabular-nums">
                        {formatBRL(r.valorTotal)}
                      </p>
                      <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
                        Pago: {formatBRL(r.valorPago)}
                      </p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {reservasRecentes.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-400">
            Nenhuma reserva registrada até o momento.
          </div>
        )}
      </div>
    </div>
  );
}