'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe,
  Loader2,
  LogIn,
  MessageCircle,
  Plus,
  ShieldAlert,
  Store,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { OrigemReserva, StatusReserva } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import {
  abrirConversaWhatsAppDireta,
  montarUrlWhatsAppWebDireto,
} from '@/lib/whatsapp';
import ModalAlterarDatasReserva from './ModalAlterarDatasReserva';
import ModalQuitacaoCheckout from './ModalQuitacaoCheckout';
import ModalCheckinFnrh from './ModalCheckinFnrh';

interface ReservasLeadsSectionProps {
  mode: 'reservas' | 'leads';
  slug: string;
  searchQuery: string;
  data: DashboardOverviewData;
  onNovaReserva?: () => void;
}

type ReservaItem = DashboardOverviewData['reservas'][number];

type FiltroReserva =
  | 'TODOS'
  | 'ONLINE'
  | 'BALCAO'
  | 'EM_ANDAMENTO'
  | 'PENDENTE'
  | 'FINALIZADA'
  | 'CANCELADA';

type FiltroHospede = 'TODOS' | 'CONVERTIDOS' | 'ABANDONOS';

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

function formatDateBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function formatDateCurtaBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function formatDateTimeBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Manaus',
  }).format(new Date(iso));
}

function calcularDiarias(checkInISO: string, checkOutISO: string): number {
  const inicio = new Date(`${checkInISO.slice(0, 10)}T00:00:00.000Z`);
  const fim = new Date(`${checkOutISO.slice(0, 10)}T00:00:00.000Z`);
  const diff = Math.round((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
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

function formatarWhatsappExibicao(valor: string): string {
  const digitos = valor.replace(/\D/g, '');
  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }
  if (digitos.length === 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return valor;
}

function verificarMatchFiltroReserva(r: ReservaItem, filtro: FiltroReserva): boolean {
  switch (filtro) {
    case 'TODOS':
      return true;
    case 'ONLINE':
      return (
        r.origem === OrigemReserva.ONLINE &&
        r.status !== StatusReserva.PENDENTE &&
        r.status !== StatusReserva.CANCELADA
      );
    case 'BALCAO':
      return r.origem === OrigemReserva.BALCAO && r.status !== StatusReserva.CANCELADA;
    case 'EM_ANDAMENTO':
      return r.status === StatusReserva.EM_ANDAMENTO;
    case 'PENDENTE':
      return r.status === StatusReserva.PENDENTE;
    case 'FINALIZADA':
      return r.status === StatusReserva.FINALIZADA;
    case 'CANCELADA':
      return r.status === StatusReserva.CANCELADA;
    default:
      return true;
  }
}

function renderStatusReservaDetalhado(r: ReservaItem) {
  switch (r.status) {
    case StatusReserva.TAXA_RESERVA:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
          Confirmada (30%)
        </span>
      );
    case StatusReserva.CONFIRMADA_BALCAO:
      return r.valorPago <= 0 && r.valorTotal > 0 ? (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200/80 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-600 shrink-0" />
          Pgto Recepção
        </span>
      ) : (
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
    case StatusReserva.PENDENTE:
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" />
          Aguardando Pgto
        </span>
      );
  }
}

export default function ReservasLeadsSection({
  mode,
  slug,
  searchQuery,
  data,
  onNovaReserva,
}: ReservasLeadsSectionProps) {
  const router = useRouter();
  const corPrimaria = sanitizeHexColor(data.hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(data.hotel.corSecundaria, '#8B1E32');

  const [statusFilter, setStatusFilter] = useState<FiltroReserva>('TODOS');
  const [hospedeFilter, setHospedeFilter] = useState<FiltroHospede>('TODOS');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tipo: 'ok' | 'erro';
    texto: string;
  } | null>(null);

  const [reservaEditandoDatas, setReservaEditandoDatas] = useState<ReservaItem | null>(
    null
  );
  const [modalFicha, setModalFicha] = useState<{
    reserva: ReservaItem;
    modo: 'CHECKIN' | 'LEITURA';
  } | null>(null);
  const [reservaQuitacaoCheckout, setReservaQuitacaoCheckout] =
    useState<ReservaItem | null>(null);
  const [reservaConfirmandoCancelamento, setReservaConfirmandoCancelamento] =
    useState<ReservaItem | null>(null);

  const q = searchQuery.trim().toLowerCase();

  const obterCapacidadeQuarto = (quartoId: string): number => {
    return data.quartos.find((quarto) => quarto.id === quartoId)?.capacidade || 2;
  };

  const baseReservasBusca = useMemo(() => {
    if (!q) return data.reservas;
    return data.reservas.filter(
      (r) =>
        r.codigoLocalizador.toLowerCase().includes(q) ||
        r.hospedeNome.toLowerCase().includes(q) ||
        r.hospedeEmail.toLowerCase().includes(q) ||
        r.hospedeWhatsapp.includes(q) ||
        r.quartoTipo.toLowerCase().includes(q) ||
        r.quartoNumero.toLowerCase().includes(q)
    );
  }, [data.reservas, q]);

  const contadoresReservas = useMemo(() => {
    return {
      TODOS: baseReservasBusca.length,
      ONLINE: baseReservasBusca.filter((r) => verificarMatchFiltroReserva(r, 'ONLINE'))
        .length,
      BALCAO: baseReservasBusca.filter((r) => verificarMatchFiltroReserva(r, 'BALCAO'))
        .length,
      EM_ANDAMENTO: baseReservasBusca.filter((r) =>
        verificarMatchFiltroReserva(r, 'EM_ANDAMENTO')
      ).length,
      PENDENTE: baseReservasBusca.filter((r) =>
        verificarMatchFiltroReserva(r, 'PENDENTE')
      ).length,
      FINALIZADA: baseReservasBusca.filter((r) =>
        verificarMatchFiltroReserva(r, 'FINALIZADA')
      ).length,
      CANCELADA: baseReservasBusca.filter((r) =>
        verificarMatchFiltroReserva(r, 'CANCELADA')
      ).length,
    };
  }, [baseReservasBusca]);

  const resumoOperacional = useMemo(() => {
    const ativas = data.reservas.filter(
      (r) =>
        r.status === StatusReserva.TAXA_RESERVA ||
        r.status === StatusReserva.CONFIRMADA_BALCAO ||
        r.status === StatusReserva.EM_ANDAMENTO
    );

    const onlineConfirmadas = data.reservas.filter((r) =>
      verificarMatchFiltroReserva(r, 'ONLINE')
    ).length;

    const balcaoConfirmadas = data.reservas.filter((r) =>
      verificarMatchFiltroReserva(r, 'BALCAO')
    ).length;

    const saldoReceber = ativas.reduce((acc, r) => acc + r.saldoPendente, 0);

    return {
      totalAtivas: ativas.length,
      onlineConfirmadas,
      balcaoConfirmadas,
      saldoReceber,
    };
  }, [data.reservas]);

  const handleCheckoutReserva = (reserva: ReservaItem) => {
    if (reserva.saldoPendente > 0) {
      setReservaQuitacaoCheckout(reserva);
      return;
    }
    void handleAcaoReserva(reserva, 'FINALIZAR_ESTADIA');
  };

  const handleAcaoReserva = async (
    reserva: ReservaItem,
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

      if (acao === 'CANCELAR') {
        setFeedback({
          tipo: 'ok',
          texto: `Reserva #${reserva.codigoLocalizador} cancelada com sucesso.`,
        });
      } else if (acao === 'FINALIZAR_ESTADIA') {
        setFeedback({
          tipo: 'ok',
          texto: `Check-out da reserva #${reserva.codigoLocalizador} concluído.`,
        });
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

  const renderBotoesAcaoReserva = (r: ReservaItem, busy: boolean) => {
    const permiteEditarReserva =
      r.status !== StatusReserva.FINALIZADA && r.status !== StatusReserva.CANCELADA;
    const possuiFichaDisponivel =
      r.status === StatusReserva.EM_ANDAMENTO || r.status === StatusReserva.FINALIZADA;

    if (busy) {
      return <Loader2 className="w-4 h-4 animate-spin inline text-slate-400" />;
    }

    return (
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        {possuiFichaDisponivel && (
          <button
            type="button"
            onClick={() => setModalFicha({ reserva: r, modo: 'LEITURA' })}
            title="Visualizar Ficha de Cadastro do Hóspede"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
            Ficha
          </button>
        )}

        {permiteEditarReserva && (
          <button
            type="button"
            onClick={() => setReservaEditandoDatas(r)}
            title="Alterar datas ou transferir de quarto"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer"
          >
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            Editar
          </button>
        )}

        {(r.status === StatusReserva.TAXA_RESERVA ||
          r.status === StatusReserva.CONFIRMADA_BALCAO) && (
          <button
            type="button"
            onClick={() => setModalFicha({ reserva: r, modo: 'CHECKIN' })}
            title={
              r.saldoPendente > 0
                ? 'Preencher Ficha, quitar saldo restante e iniciar check-in'
                : 'Preencher Ficha obrigatória e iniciar check-in'
            }
            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer"
          >
            {r.saldoPendente > 0 ? (
              <>
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                Quitar & Check-in
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 shrink-0" />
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
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
              r.saldoPendente > 0
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80'
                : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/70'
            }`}
          >
            {r.saldoPendente > 0 ? (
              <>
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                Quitar & Check-out
              </>
            ) : (
              <>
                <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                Check-out
              </>
            )}
          </button>
        )}

        {r.status !== StatusReserva.CANCELADA && r.status !== StatusReserva.FINALIZADA && (
          <button
            type="button"
            onClick={() => setReservaConfirmandoCancelamento(r)}
            title="Cancelar reserva"
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  if (mode === 'reservas') {
    const reservasFiltradas = baseReservasBusca.filter((r) =>
      verificarMatchFiltroReserva(r, statusFilter)
    );

    const abasReserva: Array<{ id: FiltroReserva; label: string; qtd: number }> = [
      { id: 'TODOS', label: 'Todas', qtd: contadoresReservas.TODOS },
      { id: 'ONLINE', label: 'Online', qtd: contadoresReservas.ONLINE },
      { id: 'BALCAO', label: 'Balcão', qtd: contadoresReservas.BALCAO },
      { id: 'EM_ANDAMENTO', label: 'Em Estadia', qtd: contadoresReservas.EM_ANDAMENTO },
      { id: 'PENDENTE', label: 'Pendentes', qtd: contadoresReservas.PENDENTE },
      { id: 'FINALIZADA', label: 'Finalizadas', qtd: contadoresReservas.FINALIZADA },
      { id: 'CANCELADA', label: 'Canceladas', qtd: contadoresReservas.CANCELADA },
    ];

    return (
      <div className="space-y-5">
        <style>{`
          @keyframes hsSectionFade {
            0% { opacity: 0; transform: translateY(8px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes hsRowFade {
            0% { opacity: 0; transform: translateY(6px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes hsDialogPop {
            0% { opacity: 0; transform: translateY(10px) scale(0.97); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          .hs-section-enter {
            animation: hsSectionFade 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
          }
          .hs-row-enter {
            animation: hsRowFade 0.28s cubic-bezier(0.16, 1, 0.3, 1) both;
          }
          .hs-dialog-pop {
            animation: hsDialogPop 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          @media (prefers-reduced-motion: reduce) {
            .hs-section-enter, .hs-row-enter, .hs-dialog-pop {
              animation: none !important;
            }
          }
        `}</style>

        <div className="hs-section-enter flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Reservas
          </h1>

          {onNovaReserva && (
            <button
              type="button"
              onClick={onNovaReserva}
              style={{ backgroundColor: corSecundaria }}
              className="text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs hover:opacity-95 hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova reserva
            </button>
          )}
        </div>

        {feedback && (
          <div
            role="status"
            className={`hs-section-enter p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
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

        <div className="hs-section-enter grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex items-center gap-3.5 transition-all hover:-translate-y-0.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${corPrimaria}14`, color: corPrimaria }}
            >
              <BedDouble className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Reservas ativas</p>
              <p className="text-xl font-bold text-slate-900 tracking-tight">
                {resumoOperacional.totalAtivas}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex items-center gap-3.5 transition-all hover:-translate-y-0.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Confirmadas online</p>
              <p className="text-xl font-bold text-slate-900 tracking-tight">
                {resumoOperacional.onlineConfirmadas}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex items-center gap-3.5 transition-all hover:-translate-y-0.5">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Reservas de balcão</p>
              <p className="text-xl font-bold text-slate-900 tracking-tight">
                {resumoOperacional.balcaoConfirmadas}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex items-center gap-3.5 transition-all hover:-translate-y-0.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Saldo a receber</p>
              <p className="text-xl font-bold text-slate-900 tracking-tight">
                {formatBRL(resumoOperacional.saldoReceber)}
              </p>
            </div>
          </div>
        </div>

        <div className="hs-section-enter bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  Gestão de Reservas e Pedidos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Controle unificado de reservas do site público e balcão, Ficha do hóspede, check-in e check-out
                </p>
              </div>

              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl">
                Exibindo <strong className="text-slate-900">{reservasFiltradas.length}</strong>{' '}
                {reservasFiltradas.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/85 border border-slate-200/70">
              {abasReserva.map((aba) => {
                const ativo = statusFilter === aba.id;
                return (
                  <button
                    key={aba.id}
                    type="button"
                    onClick={() => setStatusFilter(aba.id)}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                      ativo
                        ? 'bg-white text-slate-900 font-bold shadow-xs'
                        : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-white/50'
                    }`}
                  >
                    <span>{aba.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                        ativo
                          ? aba.id === 'CANCELADA'
                            ? 'bg-red-50 text-red-700'
                            : aba.id === 'PENDENTE'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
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

          {/* Visão mobile em cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {reservasFiltradas.map((r) => {
              const busy = loadingId === r.id;
              const diarias = calcularDiarias(r.checkInISO, r.checkOutISO);
              const mensagemWhats = `Olá, ${r.hospedeNome.split(' ')[0]}! Falamos da recepção do ${data.hotel.nome} referente à sua reserva #${r.codigoLocalizador}.`;
              const urlWhatsWeb = montarUrlWhatsAppWebDireto(
                r.hospedeWhatsapp,
                mensagemWhats
              );

              return (
                <div key={`mob-${statusFilter}-${r.id}`} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-slate-900">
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
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateTimeBR(r.criadoEmISO)}
                      </p>
                    </div>

                    {renderStatusReservaDetalhado(r)}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: corPrimaria }}
                    >
                      {extrairIniciais(r.hospedeNome)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {r.hospedeNome}
                        </p>
                        {urlWhatsWeb && (
                          <a
                            href={urlWhatsWeb}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.preventDefault();
                              abrirConversaWhatsAppDireta(
                                r.hospedeWhatsapp,
                                mensagemWhats
                              );
                            }}
                            className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 shrink-0"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{r.hospedeEmail}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-800">
                        Quarto {r.quartoNumero} · {r.quartoTipo}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {formatDateCurtaBR(r.checkInISO)} → {formatDateBR(r.checkOutISO)} ({diarias}d)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{formatBRL(r.valorTotal)}</p>
                      <p className="text-emerald-700 font-medium">
                        Pago: {formatBRL(r.valorPago)}
                      </p>
                      {r.saldoPendente > 0 && r.status !== StatusReserva.CANCELADA && (
                        <p className="text-amber-700 font-semibold">
                          Falta: {formatBRL(r.saldoPendente)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">{renderBotoesAcaoReserva(r, busy)}</div>
                </div>
              );
            })}
          </div>

          {/* Visão desktop compacta em 5 colunas sem rolagem horizontal */}
          <div className="hidden md:block">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  <th className="py-3.5 pl-5 pr-3">Reserva</th>
                  <th className="py-3.5 px-3">Hóspede</th>
                  <th className="py-3.5 px-3">Acomodação & Período</th>
                  <th className="py-3.5 px-3">Situação & Valores</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservasFiltradas.map((r, idx) => {
                  const busy = loadingId === r.id;
                  const diarias = calcularDiarias(r.checkInISO, r.checkOutISO);
                  const mensagemWhats = `Olá, ${r.hospedeNome.split(' ')[0]}! Falamos da recepção do ${data.hotel.nome} referente à sua reserva #${r.codigoLocalizador}.`;
                  const urlWhatsWeb = montarUrlWhatsAppWebDireto(
                    r.hospedeWhatsapp,
                    mensagemWhats
                  );

                  return (
                    <tr
                      key={`${statusFilter}-${r.id}`}
                      style={{ animationDelay: `${Math.min(idx * 25, 250)}ms` }}
                      className="hs-row-enter hover:bg-slate-50/75 transition-colors align-middle"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-slate-900">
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
                        <p className="text-[11px] text-slate-400 mt-1">
                          {formatDateTimeBR(r.criadoEmISO)}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 max-w-[230px]">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-8 h-8 rounded-xl text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: corPrimaria }}
                          >
                            {extrairIniciais(r.hospedeNome)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <p
                                title={r.hospedeNome}
                                className="font-semibold text-slate-900 truncate"
                              >
                                {r.hospedeNome}
                              </p>
                              {urlWhatsWeb && (
                                <a
                                  href={urlWhatsWeb}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    abrirConversaWhatsAppDireta(
                                      r.hospedeWhatsapp,
                                      mensagemWhats
                                    );
                                  }}
                                  title={`Abrir WhatsApp (${formatarWhatsappExibicao(r.hospedeWhatsapp)})`}
                                  className="p-1 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors shrink-0"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                            <p
                              title={r.hospedeEmail}
                              className="text-xs text-slate-500 truncate"
                            >
                              {r.hospedeEmail}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-800">
                          Quarto {r.quartoNumero}{' '}
                          <span className="font-normal text-slate-500">
                            · {r.quartoTipo}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {formatDateCurtaBR(r.checkInISO)} → {formatDateBR(r.checkOutISO)}{' '}
                          <span className="text-slate-400">
                            ({diarias} {diarias === 1 ? 'diária' : 'diárias'})
                          </span>
                        </p>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="space-y-1.5">
                          {renderStatusReservaDetalhado(r)}
                          <div className="flex items-center gap-1.5 flex-wrap text-xs">
                            <span className="font-bold text-slate-900">
                              {formatBRL(r.valorTotal)}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Pago {formatBRL(r.valorPago)}
                            </span>
                            {r.saldoPendente > 0 &&
                              r.status !== StatusReserva.CANCELADA && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-[11px] text-amber-700 font-semibold">
                                    Falta {formatBRL(r.saldoPendente)}
                                  </span>
                                </>
                              )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right">
                        {renderBotoesAcaoReserva(r, busy)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {reservasFiltradas.length === 0 && (
            <div className="py-14 text-center px-4">
              <p className="text-sm font-semibold text-slate-700">
                Nenhuma reserva encontrada neste filtro.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Experimente selecionar outra aba ou limpar o campo de busca.
              </p>
              {statusFilter !== 'TODOS' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('TODOS')}
                  style={{ color: corPrimaria }}
                  className="mt-3 text-xs font-bold hover:underline cursor-pointer"
                >
                  Mostrar todas as reservas
                </button>
              )}
            </div>
          )}
        </div>

        {reservaConfirmandoCancelamento && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !loadingId) {
                setReservaConfirmandoCancelamento(null);
              }
            }}
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div className="hs-dialog-pop bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-slate-200/85 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Cancelar reserva #{reservaConfirmandoCancelamento.codigoLocalizador}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Hóspede{' '}
                    <strong className="text-slate-700">
                      {reservaConfirmandoCancelamento.hospedeNome}
                    </strong>{' '}
                    · Quarto {reservaConfirmandoCancelamento.quartoNumero} (
                    {formatDateBR(reservaConfirmandoCancelamento.checkInISO)} até{' '}
                    {formatDateBR(reservaConfirmandoCancelamento.checkOutISO)}). Esta
                    ação liberará as datas da acomodação.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReservaConfirmandoCancelamento(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const alvo = reservaConfirmandoCancelamento;
                    setReservaConfirmandoCancelamento(null);
                    void handleAcaoReserva(alvo, 'CANCELAR');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Confirmar cancelamento
                </button>
              </div>
            </div>
          </div>
        )}

        {reservaEditandoDatas && (
          <ModalAlterarDatasReserva
            key={reservaEditandoDatas.id}
            slug={slug}
            corSecundaria={corSecundaria}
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
            corPrincipal={corPrimaria}
            corSecundaria={corSecundaria}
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
            corPrincipal={corPrimaria}
            corSecundaria={corSecundaria}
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

  const baseHospedesBusca = data.leads.filter(
    (h) =>
      !q ||
      h.nome.toLowerCase().includes(q) ||
      h.email.toLowerCase().includes(q) ||
      h.whatsapp.includes(q)
  );

  const contadoresHospedes = {
    TODOS: baseHospedesBusca.length,
    CONVERTIDOS: baseHospedesBusca.filter((h) => h.possuiReservaConfirmada).length,
    ABANDONOS: baseHospedesBusca.filter((h) => !h.possuiReservaConfirmada).length,
  };

  const hospedesFiltrados = baseHospedesBusca.filter(
    (h) =>
      hospedeFilter === 'TODOS' ||
      (hospedeFilter === 'CONVERTIDOS' && h.possuiReservaConfirmada) ||
      (hospedeFilter === 'ABANDONOS' && !h.possuiReservaConfirmada)
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${corPrimaria}14`, color: corPrimaria }}
          >
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Contas de Hóspedes ({hospedesFiltrados.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identidade principal por e-mail neste hotel, status de verificação OTP e atendimento via WhatsApp
            </p>
          </div>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/85 border border-slate-200/70">
          {(
            [
              { id: 'TODOS', label: 'Todos', qtd: contadoresHospedes.TODOS },
              {
                id: 'CONVERTIDOS',
                label: 'Com Reserva Confirmada',
                qtd: contadoresHospedes.CONVERTIDOS,
              },
              {
                id: 'ABANDONOS',
                label: 'Não Concluídos',
                qtd: contadoresHospedes.ABANDONOS,
              },
            ] as const
          ).map((aba) => {
            const ativo = hospedeFilter === aba.id;
            return (
              <button
                key={aba.id}
                type="button"
                onClick={() => setHospedeFilter(aba.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                  ativo
                    ? 'bg-white text-slate-900 font-bold shadow-xs'
                    : 'text-slate-600 font-medium hover:text-slate-900'
                }`}
              >
                <span>{aba.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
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

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="py-3.5 px-6">Titular da Conta</th>
              <th className="py-3.5 px-6">E-mail / WhatsApp</th>
              <th className="py-3.5 px-6">Verificação OTP</th>
              <th className="py-3.5 px-6">Situação</th>
              <th className="py-3.5 px-6">Data de Cadastro</th>
              <th className="py-3.5 px-6 text-right">Contato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hospedesFiltrados.map((hospede) => {
              const mensagemLead = `Olá, ${hospede.nome.split(' ')[0]}! Vimos seu interesse no ${data.hotel.nome}. Posso ajudar a concluir sua reserva?`;
              const urlWhatsLead =
                montarUrlWhatsAppWebDireto(hospede.whatsapp, mensagemLead) || '#';
              const verificadoEfetivo =
                hospede.emailValidado || hospede.possuiReservaConfirmada;

              return (
                <tr key={hospede.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-8 h-8 rounded-xl text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: corPrimaria }}
                      >
                        {extrairIniciais(hospede.nome)}
                      </div>
                      <span className="font-semibold text-slate-900">
                        {hospede.nome}
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <p className="text-slate-700">{hospede.email}</p>
                    <p className="text-xs text-slate-400">
                      {formatarWhatsappExibicao(hospede.whatsapp)}
                    </p>
                  </td>
                  <td className="py-4 px-6">
                    {verificadoEfetivo ? (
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
                      <span className="text-xs text-slate-500">
                        Parou antes do OTP
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-xs text-slate-500">
                    {formatDateTimeBR(hospede.criadoEmISO)}
                  </td>
                  <td className="py-4 px-6 text-right">
                    <a
                      href={urlWhatsLead}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        abrirConversaWhatsAppDireta(hospede.whatsapp, mensagemLead);
                      }}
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
                <td colSpan={6} className="py-12 text-center text-slate-400">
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