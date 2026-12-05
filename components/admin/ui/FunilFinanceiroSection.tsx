'use client';

import React from 'react';
import { Globe, Store, CheckCircle2, AlertTriangle, Wallet } from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

interface FunilFinanceiroSectionProps {
  data: DashboardOverviewData;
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
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Manaus',
  }).format(new Date(iso));
}

export default function FunilFinanceiroSection({ data }: FunilFinanceiroSectionProps) {
  const { funil, conciliacao, hotel } = data;
  const baseVendas = Math.max(1, funil.totalOportunidades);

  const etapas = [
    {
      titulo: '1. Solicitações e Atendimentos Gerados',
      qtd: funil.totalOportunidades,
      perc: funil.totalOportunidades > 0 ? 100 : 0,
      detalhe: `${funil.totalLeads} hóspede(s) cadastrado(s) e ${funil.reservasIniciadas} pedido(s) registrado(s)`,
    },
    {
      titulo: '2. Identificação Confirmada (E-mail OTP ou Recepção)',
      qtd: funil.identificacoesConfirmadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.identificacoesConfirmadas / baseVendas) * 100)
          : 0,
      detalhe: `${funil.abandonosPreOtp} visitante(s) pararam antes da validação de e-mail`,
    },
    {
      titulo: '3. Reservas Iniciadas (Checkout Online ou Balcão)',
      qtd: funil.reservasIniciadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.reservasIniciadas / baseVendas) * 100)
          : 0,
      detalhe:
        funil.reservasPendentes > 0
          ? `${funil.reservasPendentes} reserva(s) aguardando confirmação de pagamento`
          : 'Pedidos que geraram código de reserva',
    },
    {
      titulo: '4. Vendas Confirmadas',
      qtd: funil.vendasConfirmadas,
      perc:
        funil.totalOportunidades > 0
          ? Math.round((funil.vendasConfirmadas / baseVendas) * 100)
          : 0,
      detalhe: `${funil.vendasOnline} reserva(s) online · ${funil.vendasPresenciais} reserva(s) na recepção · Volume contratado: ${formatBRL(funil.valorTotalVendas)}`,
    },
  ];

  const percDigital =
    conciliacao.receitaTotalAprovada > 0
      ? Math.round(
          (conciliacao.receitaDigitalSinais / conciliacao.receitaTotalAprovada) * 100
        )
      : 0;
  const percPresencial = conciliacao.receitaTotalAprovada > 0 ? 100 - percDigital : 0;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Relatório de vendas</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Desempenho comercial das solicitações, reservas online, vendas de balcão e desistências
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" />
              Conversão: {funil.taxaConversaoGlobal}%
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 text-xs font-bold">
              <AlertTriangle className="w-4 h-4" />
              Não concluídas: {funil.taxaAbandonoGlobal}%
            </span>
          </div>
        </div>

        <div className="space-y-5">
          {etapas.map((etapa) => (
            <div key={etapa.titulo} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-800">{etapa.titulo}</span>
                <span className="font-bold text-slate-900">
                  {etapa.qtd}{' '}
                  <span className="text-xs font-normal text-slate-500">({etapa.perc}%)</span>
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${etapa.qtd > 0 ? Math.max(4, etapa.perc) : 0}%`,
                    backgroundColor: hotel.corPrincipal,
                  }}
                />
              </div>
              <p className="text-xs text-slate-400">{etapa.detalhe}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2.5 pt-1">
        <Wallet className="w-5 h-5" style={{ color: hotel.corPrincipal }} />
        <h2 className="text-xl font-semibold text-slate-900">Relatórios do caixa</h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Receita Digital</p>
              <p className="text-sm font-semibold text-slate-800">Taxas de Reserva Online (30%)</p>
            </div>
          </div>

          <p className="text-3xl font-bold text-emerald-700 mb-4">
            {formatBRL(conciliacao.receitaDigitalSinais)}
          </p>

          <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Recebido via Pix Online:</span>
              <strong className="text-slate-900">
                {formatBRL(conciliacao.receitaDigitalPix)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Recebido via Cartão Online:</span>
              <strong className="text-slate-900">
                {formatBRL(conciliacao.receitaDigitalCartao)}
              </strong>
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Participação no caixa:</span>
              <span>{percDigital}%</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Receita Presencial</p>
              <p className="text-sm font-semibold text-slate-800">Balcão, Saldos 70% e Consumos</p>
            </div>
          </div>

          <p className="text-3xl font-bold text-slate-900 mb-4">
            {formatBRL(conciliacao.receitaPresencialTotal)}
          </p>

          <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Reservas Balcão + Saldos 70%:</span>
              <strong className="text-slate-900">
                {formatBRL(conciliacao.receitaPresencialBalcaoSaldos)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Consumos Extras Registrados:</span>
              <strong className="text-slate-900">
                {formatBRL(conciliacao.receitaConsumosExtras)}
              </strong>
            </div>
            <div className="flex justify-between text-slate-400 pt-1">
              <span>Participação no caixa:</span>
              <span>{percPresencial}%</span>
            </div>
          </div>
        </div>

        <div
          className="rounded-2xl p-6 text-white flex flex-col justify-between"
          style={{ backgroundColor: hotel.corPrincipal }}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/75 mb-1">
              Relatórios do Caixa
            </p>
            <h3 className="text-lg font-semibold mb-4">Receita Total Confirmada</h3>
            <p className="text-3xl font-bold">{formatBRL(conciliacao.receitaTotalAprovada)}</p>
          </div>

          <div className="pt-4 mt-6 border-t border-white/15 text-xs space-y-1.5">
            <p className="text-white/80">Saldo previsto a receber no check-in (70%):</p>
            <p className="text-lg font-bold text-white">
              {formatBRL(conciliacao.previsaoSaldoCheckin70)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-6 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Movimentações Recentes do Caixa
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Histórico de entradas digitais e presenciais confirmadas
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-6">Data</th>
                <th className="py-3.5 px-6">Reserva</th>
                <th className="py-3.5 px-6">Hóspede</th>
                <th className="py-3.5 px-6">Canal</th>
                <th className="py-3.5 px-6">Método</th>
                <th className="py-3.5 px-6 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {conciliacao.ultimosPagamentos.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-6 text-xs text-slate-500">
                    {formatDateTime(p.criadoEmISO)}
                  </td>
                  <td className="py-3.5 px-6 font-mono font-bold text-slate-900">
                    #{p.codigoReserva}
                  </td>
                  <td className="py-3.5 px-6 text-slate-700">{p.hospedeNome}</td>
                  <td className="py-3.5 px-6">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        p.canal === 'DIGITAL'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {p.canal === 'DIGITAL' ? 'Digital (Online)' : 'Presencial (Balcão)'}
                    </span>
                  </td>
                  <td className="py-3.5 px-6 text-xs font-medium text-slate-600">{p.metodo}</td>
                  <td className="py-3.5 px-6 text-right font-bold text-slate-900">
                    {formatBRL(p.valor)}
                  </td>
                </tr>
              ))}
              {conciliacao.ultimosPagamentos.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Nenhum pagamento confirmado registrado ainda.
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