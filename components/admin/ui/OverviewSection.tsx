'use client';

import React from 'react';
import {
  BedDouble,
  BarChart3,
  Users,
  CalendarCheck2,
  ArrowRight,
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  MoreHorizontal,
  Filter,
  Wallet,
} from 'lucide-react';
import { StatusReserva } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

interface OverviewSectionProps {
  data: DashboardOverviewData;
  onNavigateTab: (
    tab: 'dashboard' | 'reservas' | 'leads' | 'quartos' | 'relatorios' | 'configuracoes'
  ) => void;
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
  const diaIn = inDate.getUTCDate();
  const diaOut = outDate.getUTCDate();
  const mes = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(outDate)
    .replace('.', '');
  return `${diaIn}–${diaOut} ${mes}`;
}

export function renderReservaStatusBadge(status: StatusReserva) {
  switch (status) {
    case 'TAXA_RESERVA':
    case 'CONFIRMADA_BALCAO':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
          Confirmada
        </span>
      );
    case 'EM_ANDAMENTO':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700">
          Em estadia
        </span>
      );
    case 'FINALIZADA':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
          Finalizada
        </span>
      );
    case 'CANCELADA':
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700">
          Cancelada
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">
          Pendente
        </span>
      );
  }
}

export default function OverviewSection({ data, onNavigateTab }: OverviewSectionProps) {
  const { kpis, ocupacaoSemanal, movimentoHoje, funil, conciliacao, hotel } = data;

  const kpiCards = [
    {
      label: 'Taxa de ocupação',
      value: `${kpis.taxaOcupacao}%`,
      delta: kpis.deltaOcupacao,
      icon: BedDouble,
    },
    {
      label: 'Faturamento do mês',
      value: formatBRL(kpis.faturamentoMes),
      delta: kpis.deltaFaturamento,
      icon: BarChart3,
    },
    {
      label: 'Novos hóspedes',
      value: String(kpis.novosLeadsMes),
      delta: kpis.deltaLeads,
      icon: Users,
    },
    {
      label: 'Reservas confirmadas',
      value: String(kpis.reservasConfirmadasMes),
      delta: kpis.deltaReservas,
      icon: CalendarCheck2,
    },
  ];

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
  }).format(new Date());

  return (
    <div className="space-y-6">
      {/* 4 KPIs Superiores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const positivo = card.delta >= 0;
          return (
            <div
              key={card.label}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${hotel.corPrincipal}14` }}
                  >
                    <Icon className="w-5 h-5" style={{ color: hotel.corPrincipal }} />
                  </div>
                  <span className="text-sm font-medium text-slate-600">{card.label}</span>
                </div>
                <MoreHorizontal className="w-4 h-4 text-slate-400" />
              </div>

              <p className="text-3xl font-bold text-slate-900 tracking-tight mb-2">
                {card.value}
              </p>

              <p className="text-xs flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    positivo ? 'text-emerald-600' : 'text-red-500'
                  }`}
                >
                  {positivo ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {positivo ? `+${card.delta}%` : `${card.delta}%`}
                </span>
                <span className="text-slate-400">vs. período anterior</span>
              </p>
            </div>
          );
        })}
      </div>

      {/* Gráfico de Ocupação Semanal + Movimento de Hoje */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Ocupação semanal</h2>
              <p className="text-xs text-slate-500 mt-0.5">Desempenho dos últimos 7 dias</p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
              Últimos 7 dias
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pb-3 mb-6 border-b border-slate-100">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: hotel.corPrincipal }}
              />
              Ocupação
            </span>
            <span className="font-semibold text-slate-800">
              Média {ocupacaoSemanal.mediaSemanal}%
            </span>
          </div>

          <div className="grid grid-cols-7 gap-3 sm:gap-5 items-end h-52 pt-6 px-1 border-b border-slate-100">
            {ocupacaoSemanal.dias.map((d) => {
              const alturaMinima = Math.max(12, d.percentual);
              return (
                <div
                  key={`${d.diaSemana}-${d.dataCurta}`}
                  className="flex flex-col items-center justify-end h-full group"
                >
                  <span className="text-[11px] font-bold text-slate-700 mb-2">
                    {d.percentual}%
                  </span>
                  <div className="w-full max-w-[44px] h-36 flex items-end justify-center">
                    <div
                      className="w-full rounded-t-xl transition-all duration-300 group-hover:opacity-90"
                      style={{
                        height: `${alturaMinima}%`,
                        background: `linear-gradient(180deg, ${hotel.corPrincipal} 0%, ${hotel.corPrincipal}66 100%)`,
                      }}
                      title={`${d.diaSemana} (${d.dataCurta}): ${d.percentual}%`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-7 gap-3 sm:gap-5 pt-3 text-center">
            {ocupacaoSemanal.dias.map((d) => (
              <div key={`lbl-${d.diaSemana}-${d.dataCurta}`}>
                <p className="text-xs font-medium text-slate-600">{d.diaSemana}</p>
                <p className="text-[10px] text-slate-400">{d.dataCurta}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Movimento de Hoje */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-semibold text-slate-900">Movimento de hoje</h2>
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-xs text-slate-500 mb-6">{hojeCurto}</p>

            <div className="space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Check-ins</p>
                    <p className="text-xs text-slate-400">A partir das 14:00</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-slate-900">
                  {movimentoHoje.checkInsHoje}
                </span>
              </div>

              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                    <ArrowLeft className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Check-outs</p>
                    <p className="text-xs text-slate-400">Até às 12:00</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-slate-900">
                  {movimentoHoje.checkOutsHoje}
                </span>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-600 font-medium">Quartos ocupados</span>
                <span className="font-bold text-slate-900">
                  {movimentoHoje.quartosOcupados} de {movimentoHoje.totalQuartos}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${percOcupadosBarra}%`,
                    backgroundColor: hotel.corSecundaria,
                  }}
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">
                {movimentoHoje.quartosDisponiveis} quartos disponíveis agora
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('quartos')}
            className="mt-6 w-full py-3 px-4 rounded-xl border border-slate-200 hover:border-slate-300 text-sm font-semibold transition-all cursor-pointer"
            style={{ color: hotel.corPrincipal }}
          >
            Ver mapa de quartos
          </button>
        </div>
      </div>

      {/* Resumo Estratégico: Auditoria de Funil + Conciliação Financeira */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <Filter className="w-4 h-4" style={{ color: hotel.corPrincipal }} />
              <h3 className="text-base font-semibold text-slate-900">Auditoria de Funil</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('relatorios')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: hotel.corPrincipal }}
            >
              Análise completa →
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 rounded-xl p-4 mb-3">
            <div>
              <p className="text-[11px] text-slate-500 uppercase font-semibold">
                Hóspedes Captados
              </p>
              <p className="text-xl font-bold text-slate-900 mt-1">{funil.totalLeads}</p>
            </div>
            <div className="border-x border-slate-200">
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Abandonos</p>
              <p className="text-xl font-bold text-amber-600 mt-1">
                {funil.abandonosPreOtp + funil.abandonosCheckout}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 uppercase font-semibold">Confirmadas</p>
              <p className="text-xl font-bold text-emerald-700 mt-1">{funil.leadsConvertidos}</p>
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>Taxa de conversão global do checkout:</span>
            <strong className="text-slate-900 text-sm">{funil.taxaConversaoGlobal}%</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4" style={{ color: hotel.corPrincipal }} />
              <h3 className="text-base font-semibold text-slate-900">Conciliação Financeira</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('relatorios')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: hotel.corPrincipal }}
            >
              Ver conciliação →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <p className="text-[11px] font-semibold text-emerald-800 uppercase">
                Receita Digital (Taxas 30%)
              </p>
              <p className="text-lg font-bold text-emerald-950 mt-1">
                {formatBRL(conciliacao.receitaDigitalSinais)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-600 uppercase">
                Receita Presencial (Balcão/70%)
              </p>
              <p className="text-lg font-bold text-slate-900 mt-1">
                {formatBRL(conciliacao.receitaPresencialTotal)}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center justify-between">
            <span>Previsão de saldo (70%) a receber nos próximos check-ins:</span>
            <strong className="text-slate-900 text-sm">
              {formatBRL(conciliacao.previsaoSaldoCheckin70)}
            </strong>
          </p>
        </div>
      </div>

      {/* Tabela de Reservas Recentes */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-6 sm:px-7 flex items-center justify-between border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Reservas recentes</h2>
            <p className="text-xs text-slate-500 mt-0.5">Últimas atualizações de reservas</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('reservas')}
            className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline cursor-pointer"
            style={{ color: hotel.corPrincipal }}
          >
            Ver todas <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-6">Reserva</th>
                <th className="py-3.5 px-6">Hóspede</th>
                <th className="py-3.5 px-6">Acomodação</th>
                <th className="py-3.5 px-6">Estadia</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.reservas.slice(0, 6).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-4 px-6 font-bold text-slate-900 font-mono">
                    #{r.codigoLocalizador}
                  </td>
                  <td className="py-4 px-6 text-slate-700 font-medium">{r.hospedeNome}</td>
                  <td className="py-4 px-6 text-slate-600">{r.quartoTipo}</td>
                  <td className="py-4 px-6 text-slate-600">
                    {formatEstadiaCurta(r.checkInISO, r.checkOutISO)}
                  </td>
                  <td className="py-4 px-6">{renderReservaStatusBadge(r.status)}</td>
                  <td className="py-4 px-6 text-right font-bold text-slate-900">
                    {formatBRL(r.valorTotal)}
                  </td>
                </tr>
              ))}
              {data.reservas.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                    Nenhuma reserva registrada até o momento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}