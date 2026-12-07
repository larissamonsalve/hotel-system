'use client';

import React, { useState } from 'react';
import {
  Globe,
  Store,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  CreditCard,
  Banknote,
  QrCode,
  CalendarDays,
  Moon,
  BarChart3,
  Info,
} from 'lucide-react';
import { MetodoPagamento, TipoPagamento } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

interface FunilFinanceiroSectionProps {
  data: DashboardOverviewData;
}

type FiltroCanalCaixa = 'TODOS' | 'DIGITAL' | 'PRESENCIAL';

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Manaus',
  }).format(new Date(iso));
}

function formatMetodoLabel(metodo: MetodoPagamento): string {
  switch (metodo) {
    case MetodoPagamento.PIX:
      return 'Pix';
    case MetodoPagamento.CARTAO_CREDITO:
      return 'Cartão de Crédito';
    case MetodoPagamento.CARTAO_DEBITO:
      return 'Cartão de Débito';
    case MetodoPagamento.DINHEIRO:
      return 'Dinheiro';
    default:
      return metodo;
  }
}

function formatTipoPagamentoLabel(tipo: TipoPagamento): string {
  switch (tipo) {
    case TipoPagamento.SINAL_30:
      return 'Taxa de Reserva (30%)';
    case TipoPagamento.SALDO_70:
      return 'Saldo da Estadia (70%)';
    case TipoPagamento.INTEGRAL:
      return 'Pagamento Integral';
    case TipoPagamento.CONSUMO_EXTRA:
      return 'Consumo Extra';
    default:
      return tipo;
  }
}

export default function FunilFinanceiroSection({ data }: FunilFinanceiroSectionProps) {
  const { funil, conciliacao: caixa, hotel } = data;
  const corPrincipal = sanitizeHexColor(hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(hotel.corSecundaria, '#8B1E32');

  const [canalFiltro, setCanalFiltro] = useState<FiltroCanalCaixa>('TODOS');

  const percOnline =
    caixa.receitaTotalAprovada > 0
      ? Math.round((caixa.receitaDigitalSinais / caixa.receitaTotalAprovada) * 100)
      : 0;
  const percBalcao = caixa.receitaTotalAprovada > 0 ? 100 - percOnline : 0;

  const totalMetodos = caixa.totalConfirmadoPorMetodo;

  const formasPagamento = [
    {
      id: 'PIX',
      label: 'Pix',
      resumo: caixa.totaisPorMetodo.PIX,
      icon: QrCode,
      badgeClass: 'bg-emerald-50 text-emerald-700',
      barColor: '#059669',
    },
    {
      id: 'CARTAO_CREDITO',
      label: 'Cartão de Crédito',
      resumo: caixa.totaisPorMetodo.CARTAO_CREDITO,
      icon: CreditCard,
      badgeClass: 'bg-indigo-50 text-indigo-700',
      barColor: '#4f46e5',
    },
    {
      id: 'CARTAO_DEBITO',
      label: 'Cartão de Débito',
      resumo: caixa.totaisPorMetodo.CARTAO_DEBITO,
      icon: CreditCard,
      badgeClass: 'bg-sky-50 text-sky-700',
      barColor: '#0284c7',
    },
    {
      id: 'DINHEIRO',
      label: 'Dinheiro',
      resumo: caixa.totaisPorMetodo.DINHEIRO,
      icon: Banknote,
      badgeClass: 'bg-amber-50 text-amber-700',
      barColor: '#d97706',
    },
  ];

  const baseSolicitacoes = Math.max(1, funil.totalOportunidades);

  const etapasConversao = [
    {
      passo: '01',
      titulo: 'Total de Solicitações',
      qtd: funil.totalOportunidades,
      perc: funil.totalOportunidades > 0 ? 100 : 0,
      detalhe: `${funil.reservasIniciadas} reserva(s) criada(s) + ${funil.leadsSemReserva} cadastro(s) que não chegaram a gerar pedido`,
    },
    {
      passo: '02',
      titulo: 'Contatos Validados (E-mail confirmado ou Balcão)',
      qtd: funil.identificacoesConfirmadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.identificacoesConfirmadas / baseSolicitacoes) * 100)
          : 0,
      detalhe:
        funil.abandonosPreOtp > 0
          ? `${funil.abandonosPreOtp} cadastro(s) pararam antes de confirmar o código enviado por e-mail`
          : 'Todos os contatos cadastrados tiveram o e-mail validado ou atendimento presencial',
    },
    {
      passo: '03',
      titulo: 'Pedidos de Reserva Gerados',
      qtd: funil.reservasIniciadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.reservasIniciadas / baseSolicitacoes) * 100)
          : 0,
      detalhe:
        funil.leadsValidadosSemReserva > 0
          ? `${funil.leadsValidadosSemReserva} visitante(s) validaram o e-mail mas saíram antes de gerar o pagamento`
          : 'Todos os contatos validados avançaram para a criação da reserva',
    },
    {
      passo: '04',
      titulo: 'Reservas Confirmadas',
      qtd: funil.vendasConfirmadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.vendasConfirmadas / baseSolicitacoes) * 100)
          : 0,
      detalhe: `${funil.vendasOnline} pelo site · ${funil.vendasPresenciais} no balcão${
        funil.reservasPendentes > 0
          ? ` · ${funil.reservasPendentes} aguardando pagamento`
          : ''
      }${funil.reservasCanceladas > 0 ? ` · ${funil.reservasCanceladas} cancelada(s)` : ''}`,
    },
  ];

  const movimentacoesFiltradas = caixa.ultimosPagamentos.filter(
    (p) => canalFiltro === 'TODOS' || p.canal === canalFiltro
  );

  const qtdDigital = caixa.ultimosPagamentos.filter((p) => p.canal === 'DIGITAL').length;
  const qtdPresencial = caixa.ultimosPagamentos.filter(
    (p) => p.canal === 'PRESENCIAL'
  ).length;

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes hsFinEnter {
          0% { opacity: 0; transform: translateY(12px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes hsFinBar {
          0% { transform: scaleX(0); opacity: 0.6; }
          100% { transform: scaleX(1); opacity: 1; }
        }
        @keyframes hsFinPop {
          0% { opacity: 0; transform: scale(0.96) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        .hs-fin-enter {
          animation: hsFinEnter 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-fin-pop {
          animation: hsFinPop 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-fin-bar {
          transform-origin: left;
          animation: hsFinBar 0.65s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-fin-enter, .hs-fin-pop, .hs-fin-bar {
            animation: none !important;
          }
        }
      `}</style>

      {/* 1. RECEITAS E CAIXA (NO TOPO) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div
          style={{
            background: `linear-gradient(145deg, ${corPrincipal} 0%, ${corPrincipal}e6 100%)`,
          }}
          className="hs-fin-pop relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white flex flex-col justify-between shadow-sm hover:-translate-y-1 hover:shadow-md transition-all duration-300"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/10 blur-2xl"
          />
          <div className="relative z-10">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-white/75 mb-1">
              <Wallet className="w-3.5 h-3.5" />
              <span>Total em Caixa</span>
            </div>
            <h2 className="text-base font-semibold text-white/95 mb-3">
              Receita Total Recebida
            </h2>
            <p className="text-2xl sm:text-3xl font-bold tabular-nums">
              {formatBRL(caixa.receitaTotalAprovada)}
            </p>
          </div>

          <div className="relative z-10 pt-4 mt-5 border-t border-white/15 space-y-3">
            <div>
              <div className="flex justify-between text-[11px] text-white/80 mb-1.5">
                <span>Site (Taxa de Reserva) {percOnline}%</span>
                <span>Recepção {percBalcao}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden flex">
                <div
                  className="hs-fin-bar h-full bg-emerald-400"
                  style={{ width: `${percOnline}%` }}
                />
                <div
                  className="hs-fin-bar h-full bg-white/85"
                  style={{ width: `${percBalcao}%`, animationDelay: '120ms' }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-white/75">A receber nos próximos check-ins:</span>
              <strong className="text-base font-bold text-white tabular-nums">
                {formatBRL(caixa.previsaoSaldoCheckin70)}
              </strong>
            </div>
          </div>
        </div>

        <div
          style={{ animationDelay: '70ms' }}
          className="hs-fin-pop group bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-1 transition-all duration-300"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Recebimentos Online
              </p>
              <p className="text-sm font-semibold text-slate-800">
                Taxas de Reserva pelo Site (30%)
              </p>
            </div>
          </div>

          <p className="text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums mb-4">
            {formatBRL(caixa.receitaDigitalSinais)}
          </p>

          <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Taxa de Reserva via Pix</span>
              <strong className="text-slate-900 tabular-nums">
                {formatBRL(caixa.receitaDigitalPix)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Taxa de Reserva via Cartão</span>
              <strong className="text-slate-900 tabular-nums">
                {formatBRL(caixa.receitaDigitalCartao)}
              </strong>
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Participação no caixa</span>
              <span className="font-bold text-emerald-700 tabular-nums">
                {percOnline}%
              </span>
            </div>
          </div>
        </div>

        <div
          style={{ animationDelay: '140ms' }}
          className="hs-fin-pop group bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-1 transition-all duration-300"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Recebimentos na Recepção
              </p>
              <p className="text-sm font-semibold text-slate-800">
                Balcão, Saldos (70%) e Consumos
              </p>
            </div>
          </div>

          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mb-4">
            {formatBRL(caixa.receitaPresencialTotal)}
          </p>

          <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Diárias de balcão e saldos 70%</span>
              <strong className="text-slate-900 tabular-nums">
                {formatBRL(caixa.receitaPresencialBalcaoSaldos)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Consumos extras (frigobar/outros)</span>
              <strong className="text-slate-900 tabular-nums">
                {formatBRL(caixa.receitaConsumosExtras)}
              </strong>
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Participação no caixa</span>
              <span className="font-bold text-indigo-700 tabular-nums">
                {percBalcao}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. INDICADORES DE ESTADIA (APENAS DIÁRIA MÉDIA E PERMANÊNCIA MÉDIA COM ANIMAÇÕES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          style={{ animationDelay: '180ms' }}
          className="hs-fin-pop group bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
              <CalendarDays className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Diária média vendida
              </p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {formatBRL(funil.diariaMedia)}
              </p>
            </div>
          </div>
          <div className="text-right hidden xs:block">
            <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold tabular-nums">
              {funil.totalDiariasConfirmadas}{' '}
              {funil.totalDiariasConfirmadas === 1 ? 'diária' : 'diárias'}
            </span>
            <p className="text-[11px] text-slate-400 mt-1">nas reservas confirmadas</p>
          </div>
        </div>

        <div
          style={{ animationDelay: '230ms' }}
          className="hs-fin-pop group bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
              <Moon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Permanência média
              </p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {funil.mediaDiariasPorReserva}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  {funil.mediaDiariasPorReserva === 1 ? 'noite' : 'noites'}
                </span>
              </p>
            </div>
          </div>
          <div className="text-right hidden xs:block">
            <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-sky-50 text-sky-700 text-xs font-bold tabular-nums">
              {funil.vendasConfirmadas}{' '}
              {funil.vendasConfirmadas === 1 ? 'reserva' : 'reservas'}
            </span>
            <p className="text-[11px] text-slate-400 mt-1">média por estadia</p>
          </div>
        </div>
      </div>

      {/* 3. ENTRADAS POR FORMA DE PAGAMENTO (COM CONFERÊNCIA SITE + RECEPÇÃO) */}
      <div
        style={{ animationDelay: '270ms' }}
        className="hs-fin-enter bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Entradas por Forma de Pagamento
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Soma exata de todos os pagamentos aprovados (site + recepção) para conferência de caixa e maquininhas
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl tabular-nums">
            Total por forma:{' '}
            <strong className="text-slate-900">{formatBRL(totalMetodos)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {formasPagamento.map((forma, idx) => {
            const Icon = forma.icon;
            const percMetodo =
              totalMetodos > 0
                ? Math.round((forma.resumo.total / totalMetodos) * 1000) / 10
                : 0;

            return (
              <div
                key={forma.id}
                style={{ animationDelay: `${290 + idx * 55}ms` }}
                className="hs-fin-pop group p-4 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-100 hover:border-slate-200 hover:shadow-xs hover:-translate-y-0.5 transition-all duration-300 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform duration-300 group-hover:scale-110 ${forma.badgeClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    {forma.label}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {percMetodo}%
                  </span>
                </div>

                <div>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">
                    {formatBRL(forma.resumo.total)}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {forma.resumo.quantidade}{' '}
                    {forma.resumo.quantidade === 1 ? 'pagamento' : 'pagamentos'}
                    {forma.resumo.online > 0 && forma.resumo.presencial > 0
                      ? ` · Site ${formatBRL(forma.resumo.online)} + Balcão ${formatBRL(forma.resumo.presencial)}`
                      : forma.resumo.online > 0
                        ? ' · pelo site'
                        : forma.resumo.presencial > 0
                          ? ' · na recepção'
                          : ''}
                  </p>
                </div>

                <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                  <div
                    className="hs-fin-bar h-full rounded-full"
                    style={{
                      width: `${forma.resumo.total > 0 ? Math.max(4, percMetodo) : 0}%`,
                      animationDelay: `${320 + idx * 70}ms`,
                      backgroundColor: forma.barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {caixa.outrosSemMetodoRegistrado >= 0.01 && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Existem{' '}
              <strong className="tabular-nums">
                {formatBRL(caixa.outrosSemMetodoRegistrado)}
              </strong>{' '}
              em consumos lançados ou registros anteriores sem forma de pagamento
              vinculada, que compõem a Receita Total Recebida acima.
            </span>
          </div>
        )}
      </div>

      {/* 4. DESEMPENHO DE RESERVAS */}
      <div
        style={{ animationDelay: '340ms' }}
        className="hs-fin-enter bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${corPrincipal}14`, color: corPrincipal }}
            >
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Desempenho de Reservas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Acompanhamento de ponta a ponta: das solicitações iniciais até as reservas confirmadas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-800 text-xs font-bold tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aproveitamento: {funil.taxaConversaoGlobal}%
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-bold tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5" />
              Não concluídas: {funil.naoConcluidas} ({funil.taxaAbandonoGlobal}%)
            </span>
          </div>
        </div>

        <div className="space-y-3.5">
          {etapasConversao.map((etapa, idx) => (
            <div
              key={etapa.passo}
              style={{ animationDelay: `${360 + idx * 60}ms` }}
              className="hs-fin-enter p-3.5 sm:p-4 rounded-xl bg-slate-50/75 hover:bg-slate-50 border border-slate-100 hover:border-slate-200/80 transition-all duration-200 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-2.5 font-semibold text-slate-800">
                  <span
                    className="w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center text-white shrink-0"
                    style={{
                      backgroundColor: idx === 3 ? corSecundaria : corPrincipal,
                    }}
                  >
                    {etapa.passo}
                  </span>
                  <span>{etapa.titulo}</span>
                </span>
                <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {etapa.qtd}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    ({etapa.perc}%)
                  </span>
                </span>
              </div>

              <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden">
                <div
                  className="hs-fin-bar h-full rounded-full"
                  style={{
                    width: `${etapa.qtd > 0 ? Math.max(4, etapa.perc) : 0}%`,
                    animationDelay: `${390 + idx * 90}ms`,
                    background:
                      idx === 3
                        ? `linear-gradient(90deg, ${corSecundaria} 0%, ${corSecundaria}cc 100%)`
                        : `linear-gradient(90deg, ${corPrincipal} 0%, ${corPrincipal}b3 100%)`,
                  }}
                />
              </div>
              <p className="text-xs text-slate-500">{etapa.detalhe}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 5. EXTRATO DE ENTRADAS DO CAIXA COM FILTRO POR ORIGEM */}
      <div
        style={{ animationDelay: '400ms' }}
        className="hs-fin-enter bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden"
      >
        <div className="p-5 sm:px-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${corPrincipal}14`, color: corPrincipal }}
            >
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Extrato de Entradas do Caixa
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Histórico de pagamentos recebidos pelo site e pela recepção
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            {(
              [
                {
                  id: 'TODOS',
                  label: 'Todas',
                  qtd: caixa.ultimosPagamentos.length,
                },
                { id: 'DIGITAL', label: 'Site (Online)', qtd: qtdDigital },
                { id: 'PRESENCIAL', label: 'Recepção (Balcão)', qtd: qtdPresencial },
              ] as const
            ).map((aba) => {
              const ativo = canalFiltro === aba.id;
              return (
                <button
                  key={aba.id}
                  type="button"
                  onClick={() => setCanalFiltro(aba.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                    ativo
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  <span>{aba.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                      ativo
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {aba.qtd}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cards Mobile */}
        <div className="md:hidden divide-y divide-slate-100">
          {movimentacoesFiltradas.map((p) => (
            <div key={`mob-pag-${p.id}`} className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-sm text-slate-900">
                  #{p.codigoReserva}
                </span>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    p.canal === 'DIGITAL'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {p.canal === 'DIGITAL' ? 'Online' : 'Balcão'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {p.hospedeNome}
                  </p>
                  <p className="text-xs text-slate-400">
                    {formatMetodoLabel(p.metodo)} · {formatTipoPagamentoLabel(p.tipo)} ·{' '}
                    {formatDateTime(p.criadoEmISO)}
                  </p>
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
                  {formatBRL(p.valor)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Tabela Desktop */}
        <div className="hidden md:block">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="py-3.5 pl-6 pr-3">Data</th>
                <th className="py-3.5 px-3">Reserva & Hóspede</th>
                <th className="py-3.5 px-3">Origem & Referência</th>
                <th className="py-3.5 px-3">Forma de Pagamento</th>
                <th className="py-3.5 pl-3 pr-6 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimentacoesFiltradas.map((p, idx) => (
                <tr
                  key={`${canalFiltro}-${p.id}`}
                  style={{ animationDelay: `${Math.min(idx * 25, 200)}ms` }}
                  className="hs-fin-enter hover:bg-slate-50/75 transition-colors"
                >
                  <td className="py-3.5 pl-6 pr-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateTime(p.criadoEmISO)}
                  </td>
                  <td className="py-3.5 px-3">
                    <span className="font-mono font-bold text-slate-900 mr-2">
                      #{p.codigoReserva}
                    </span>
                    <span className="text-slate-700 font-medium">{p.hospedeNome}</span>
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          p.canal === 'DIGITAL'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200/60'
                        }`}
                      >
                        {p.canal === 'DIGITAL' ? (
                          <Globe className="w-3 h-3" />
                        ) : (
                          <Store className="w-3 h-3" />
                        )}
                        {p.canal === 'DIGITAL' ? 'Site' : 'Recepção'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatTipoPagamentoLabel(p.tipo)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs font-semibold text-slate-600">
                    {formatMetodoLabel(p.metodo)}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatBRL(p.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {movimentacoesFiltradas.length === 0 && (
          <div className="py-10 text-center text-sm text-slate-400">
            Nenhum pagamento encontrado neste filtro.
          </div>
        )}
      </div>
    </div>
  );
}