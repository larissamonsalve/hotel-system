'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  LogIn,
  MessageCircle,
  ShieldAlert,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { StatusReserva } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import { renderReservaStatusBadge } from './OverviewSection';
import ModalAlterarDatasReserva from './ModalAlterarDatasReserva';
import ModalQuitacaoCheckout from './ModalQuitacaoCheckout';
import ModalCheckinFnrh from './ModalCheckinFnrh';

interface ReservasLeadsSectionProps {
  mode: 'reservas' | 'leads';
  slug: string;
  searchQuery: string;
  data: DashboardOverviewData;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function formatDateBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function formatDateTimeBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Manaus',
  }).format(new Date(iso));
}

export default function ReservasLeadsSection({
  mode,
  slug,
  searchQuery,
  data,
}: ReservasLeadsSectionProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>('TODOS');
  const [hospedeFilter, setHospedeFilter] = useState<string>('TODOS');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tipo: 'ok' | 'erro';
    texto: string;
  } | null>(null);
  const [reservaEditandoDatas, setReservaEditandoDatas] = useState<
    DashboardOverviewData['reservas'][number] | null
  >(null);
  const [modalFicha, setModalFicha] = useState<{
    reserva: DashboardOverviewData['reservas'][number];
    modo: 'CHECKIN' | 'LEITURA';
  } | null>(null);
  const [reservaQuitacaoCheckout, setReservaQuitacaoCheckout] = useState<
    DashboardOverviewData['reservas'][number] | null
  >(null);

  const q = searchQuery.trim().toLowerCase();

  const obterCapacidadeQuarto = (quartoId: string): number => {
    return data.quartos.find((quarto) => quarto.id === quartoId)?.capacidade || 2;
  };

  const handleCheckoutReserva = (
    reserva: DashboardOverviewData['reservas'][number]
  ) => {
    if (reserva.saldoPendente > 0) {
      setReservaQuitacaoCheckout(reserva);
      return;
    }
    void handleAcaoReserva(reserva, 'FINALIZAR_ESTADIA');
  };

  const handleAcaoReserva = async (
    reserva: DashboardOverviewData['reservas'][number],
    acao: 'CONFIRMAR_BALCAO' | 'FINALIZAR_ESTADIA' | 'CANCELAR'
  ) => {
    setLoadingId(reserva.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservaId: reserva.id,
          acao,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        saldoPendente?: number;
      };

      if (!res.ok) {
        if (json.code === 'SALDO_PENDENTE_CHECKOUT') {
          setReservaQuitacaoCheckout({
            ...reserva,
            saldoPendente:
              typeof json.saldoPendente === 'number'
                ? json.saldoPendente
                : reserva.saldoPendente,
          });
          return;
        }

        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Não foi possível atualizar a reserva.',
        });
        return;
      }

      router.refresh();
    } catch {
      setFeedback({
        tipo: 'erro',
        texto: 'Erro de conexão com o servidor.',
      });
    } finally {
      setLoadingId(null);
    }
  };

  if (mode === 'reservas') {
    const reservasFiltradas = data.reservas.filter((r) => {
      const matchBusca =
        !q ||
        r.codigoLocalizador.toLowerCase().includes(q) ||
        r.hospedeNome.toLowerCase().includes(q) ||
        r.hospedeEmail.toLowerCase().includes(q) ||
        r.quartoTipo.toLowerCase().includes(q) ||
        r.quartoNumero.toLowerCase().includes(q);

      const matchStatus = statusFilter === 'TODOS' || r.status === statusFilter;
      return matchBusca && matchStatus;
    });

    return (
      <div className="space-y-4">
        {feedback && (
          <div
            role="status"
            className={`p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
              feedback.tipo === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {feedback.tipo === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              {feedback.texto}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Gestão de Reservas e Pedidos ({reservasFiltradas.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Controle de reservas online e presenciais, Ficha do hóspede, troca de quarto, datas e estadias
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  'TODOS',
                  'TAXA_RESERVA',
                  'CONFIRMADA_BALCAO',
                  'PENDENTE',
                  'EM_ANDAMENTO',
                  'CANCELADA',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {st === 'TODOS'
                    ? 'Todas'
                    : st === 'TAXA_RESERVA'
                      ? 'Online (30%)'
                      : st === 'CONFIRMADA_BALCAO'
                        ? 'Balcão'
                        : st === 'PENDENTE'
                          ? 'Pendentes'
                          : st === 'EM_ANDAMENTO'
                            ? 'Em Estadia'
                            : 'Canceladas'}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-5">Código / Origem</th>
                  <th className="py-3.5 px-5">Hóspede</th>
                  <th className="py-3.5 px-5">Acomodação</th>
                  <th className="py-3.5 px-5">Check-in / Out</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">Total / Pago</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservasFiltradas.map((r) => {
                  const busy = loadingId === r.id;
                  const permiteEditarReserva =
                    r.status !== StatusReserva.FINALIZADA &&
                    r.status !== StatusReserva.CANCELADA;
                  const possuiFichaDisponivel =
                    r.status === StatusReserva.EM_ANDAMENTO ||
                    r.status === StatusReserva.FINALIZADA;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-5">
                        <p className="font-mono font-bold text-slate-900">
                          #{r.codigoLocalizador}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTimeBR(r.criadoEmISO)} ·{' '}
                          {r.origem === 'ONLINE' ? 'Site público' : 'Balcão'}
                        </p>
                      </td>
                      <td className="py-4 px-5">
                        <p className="font-semibold text-slate-800">{r.hospedeNome}</p>
                        <p className="text-xs text-slate-500">{r.hospedeEmail}</p>
                      </td>
                      <td className="py-4 px-5">
                        <p className="font-medium text-slate-800">
                          Quarto {r.quartoNumero} · {r.quartoTipo}
                        </p>
                      </td>
                      <td className="py-4 px-5 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <span>
                            {formatDateBR(r.checkInISO)} → {formatDateBR(r.checkOutISO)}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-5">{renderReservaStatusBadge(r.status)}</td>
                      <td className="py-4 px-5 text-right">
                        <p className="font-bold text-slate-900">
                          {formatBRL(r.valorTotal)}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          Pago: {formatBRL(r.valorPago)}
                        </p>
                        {r.saldoPendente > 0 &&
                          r.status !== StatusReserva.CANCELADA && (
                            <p className="text-[11px] text-amber-700 font-semibold">
                              Falta: {formatBRL(r.saldoPendente)}
                            </p>
                          )}
                      </td>
                      <td className="py-4 px-5 text-right">
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin inline text-slate-400" />
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {possuiFichaDisponivel && (
                              <button
                                type="button"
                                onClick={() =>
                                  setModalFicha({ reserva: r, modo: 'LEITURA' })
                                }
                                title="Visualizar Ficha de Cadastro do Hóspede"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                Ficha
                              </button>
                            )}

                            {permiteEditarReserva && (
                              <button
                                type="button"
                                onClick={() => setReservaEditandoDatas(r)}
                                title="Alterar datas ou transferir de quarto"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                Editar
                              </button>
                            )}

                            {(r.status === StatusReserva.TAXA_RESERVA ||
                              r.status === StatusReserva.CONFIRMADA_BALCAO) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setModalFicha({ reserva: r, modo: 'CHECKIN' })
                                }
                                title={
                                  r.saldoPendente > 0
                                    ? 'Preencher Ficha, quitar saldo restante e iniciar check-in'
                                    : 'Preencher Ficha obrigatória e iniciar check-in'
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {r.saldoPendente > 0 ? (
                                  <>
                                    <Wallet className="w-3.5 h-3.5" />
                                    Quitar & Check-in
                                  </>
                                ) : (
                                  <>
                                    <LogIn className="w-3.5 h-3.5" />
                                    Check-in
                                  </>
                                )}
                              </button>
                            )}

                            {r.status === StatusReserva.EM_ANDAMENTO && (
                              <button
                                type="button"
                                onClick={() => handleCheckoutReserva(r)}
                                title={
                                  r.saldoPendente > 0
                                    ? 'Receber saldo pendente antes do check-out'
                                    : 'Finalizar estadia e liberar quarto'
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                  r.saldoPendente > 0
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80'
                                    : 'bg-sky-50 hover:bg-sky-100 text-sky-800'
                                }`}
                              >
                                {r.saldoPendente > 0 ? (
                                  <>
                                    <Wallet className="w-3.5 h-3.5" />
                                    Quitar & Check-out
                                  </>
                                ) : (
                                  <>
                                    <CheckCheck className="w-3.5 h-3.5" />
                                    Check-out
                                  </>
                                )}
                              </button>
                            )}

                            {r.status !== StatusReserva.CANCELADA &&
                              r.status !== StatusReserva.FINALIZADA && (
                                <button
                                  type="button"
                                  onClick={() => void handleAcaoReserva(r, 'CANCELAR')}
                                  title="Cancelar reserva"
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {reservasFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Nenhuma reserva encontrada para o filtro selecionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {reservaEditandoDatas && (
          <ModalAlterarDatasReserva
            key={reservaEditandoDatas.id}
            slug={slug}
            corSecundaria={data.hotel.corSecundaria}
            reserva={reservaEditandoDatas}
            quartos={data.quartos}
            todasReservas={data.reservas}
            onClose={() => setReservaEditandoDatas(null)}
            onSuccess={() => {
              const codigo = reservaEditandoDatas.codigoLocalizador;
              setReservaEditandoDatas(null);
              setFeedback({
                tipo: 'ok',
                texto: `Reserva #${codigo} atualizada com sucesso.`,
              });
              router.refresh();
            }}
          />
        )}

        {modalFicha && (
          <ModalCheckinFnrh
            key={`ficha-${modalFicha.modo}-${modalFicha.reserva.id}`}
            slug={slug}
            modo={modalFicha.modo}
            corPrincipal={data.hotel.corPrincipal}
            corSecundaria={data.hotel.corSecundaria}
            reserva={modalFicha.reserva}
            capacidadeQuarto={obterCapacidadeQuarto(modalFicha.reserva.quartoId)}
            onClose={() => setModalFicha(null)}
            onSuccess={() => {
              const { codigoLocalizador, quartoNumero } = modalFicha.reserva;
              setModalFicha(null);
              setFeedback({
                tipo: 'ok',
                texto: `Ficha registrada e check-in da reserva #${codigoLocalizador} (Quarto ${quartoNumero}) iniciado.`,
              });
              router.refresh();
            }}
          />
        )}

        {reservaQuitacaoCheckout && (
          <ModalQuitacaoCheckout
            key={`checkout-${reservaQuitacaoCheckout.id}`}
            slug={slug}
            modo="CHECKOUT"
            corPrincipal={data.hotel.corPrincipal}
            corSecundaria={data.hotel.corSecundaria}
            reserva={reservaQuitacaoCheckout}
            onClose={() => setReservaQuitacaoCheckout(null)}
            onSuccess={() => {
              const codigo = reservaQuitacaoCheckout.codigoLocalizador;
              setReservaQuitacaoCheckout(null);
              setFeedback({
                tipo: 'ok',
                texto: `Saldo recebido e check-out da reserva #${codigo} finalizado.`,
              });
              router.refresh();
            }}
          />
        )}
      </div>
    );
  }

  const hospedesFiltrados = data.leads.filter((h) => {
    const matchBusca =
      !q ||
      h.nome.toLowerCase().includes(q) ||
      h.email.toLowerCase().includes(q) ||
      h.whatsapp.includes(q);

    const matchEtapa =
      hospedeFilter === 'TODOS' ||
      (hospedeFilter === 'CONVERTIDOS' && h.possuiReservaConfirmada) ||
      (hospedeFilter === 'ABANDONOS' && !h.possuiReservaConfirmada);

    return matchBusca && matchEtapa;
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Hóspedes Cadastrados ({hospedesFiltrados.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Consulta de hóspedes cadastrados, status de verificação OTP e atendimento via WhatsApp
          </p>
        </div>

        <div className="flex gap-2">
          {(['TODOS', 'CONVERTIDOS', 'ABANDONOS'] as const).map((filtro) => (
            <button
              key={filtro}
              type="button"
              onClick={() => setHospedeFilter(filtro)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                hospedeFilter === filtro
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {filtro === 'TODOS'
                ? 'Todos os Hóspedes'
                : filtro === 'CONVERTIDOS'
                  ? 'Com Reserva Confirmada'
                  : 'Não Concluídos'}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="py-3.5 px-6">Nome do Hóspede</th>
              <th className="py-3.5 px-6">E-mail / WhatsApp</th>
              <th className="py-3.5 px-6">Verificação OTP</th>
              <th className="py-3.5 px-6">Situação</th>
              <th className="py-3.5 px-6">Data de Cadastro</th>
              <th className="py-3.5 px-6 text-right">Contato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hospedesFiltrados.map((hospede) => {
              const foneLimpo = hospede.whatsapp.replace(/\D/g, '');
              const linkWhats = `https://wa.me/55${foneLimpo}?text=${encodeURIComponent(
                `Olá, ${hospede.nome.split(' ')[0]}! Vimos seu interesse no ${data.hotel.nome}. Posso ajudar a concluir sua reserva?`
              )}`;

              return (
                <tr key={hospede.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-6 font-semibold text-slate-900">
                    {hospede.nome}
                  </td>
                  <td className="py-4 px-6">
                    <p className="text-slate-700">{hospede.email}</p>
                    <p className="text-xs text-slate-400">{hospede.whatsapp}</p>
                  </td>
                  <td className="py-4 px-6">
                    {hospede.emailValidado ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verificado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                        <Clock className="w-3.5 h-3.5" /> Pendente OTP
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6">
                    {hospede.etapaFunil === 'CONVERTIDO' ? (
                      <span className="text-xs font-bold text-emerald-700">
                        Reserva Confirmada ({hospede.totalReservas})
                      </span>
                    ) : hospede.etapaFunil === 'ABANDONO_PAGAMENTO' ? (
                      <span className="text-xs font-semibold text-amber-700">
                        Parou no Pagamento
                      </span>
                    ) : hospede.etapaFunil === 'EMAIL_VERIFICADO' ? (
                      <span className="text-xs font-semibold text-sky-700">
                        Validou e-mail (Sem pedido)
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">Parou antes do OTP</span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-xs text-slate-500">
                    {formatDateTimeBR(hospede.criadoEmISO)}
                  </td>
                  <td className="py-4 px-6 text-right">
                    <a
                      href={linkWhats}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </td>
                </tr>
              );
            })}
            {hospedesFiltrados.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Nenhum hóspede encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}