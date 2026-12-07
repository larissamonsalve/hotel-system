'use client';

import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  MessageCircle,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { StatusReserva } from '@prisma/client';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import {
  abrirConversaWhatsAppDireta,
  montarUrlWhatsAppWebDireto,
} from '@/lib/whatsapp';
import ModalCheckinFnrh from './ModalCheckinFnrh';

interface HospedesSectionProps {
  slug: string;
  searchQuery: string;
  data: DashboardOverviewData;
}

type ReservaItem = DashboardOverviewData['reservas'][number];
type HospedeItem = DashboardOverviewData['leads'][number];

type FiltroHospede = 'TODOS' | 'CONVERTIDOS' | 'COM_FICHA' | 'ABANDONOS';

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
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
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Manaus',
  }).format(new Date(iso));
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

function reservaPossuiFichaDisponivel(r: ReservaItem): boolean {
  return (
    r.qtdHospedesFicha > 0 ||
    r.status === StatusReserva.EM_ANDAMENTO ||
    r.status === StatusReserva.FINALIZADA
  );
}

function renderStatusEstadiaMini(status: StatusReserva) {
  switch (status) {
    case StatusReserva.EM_ANDAMENTO:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-pulse" />
          Em estadia
        </span>
      );
    case StatusReserva.FINALIZADA:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
          Finalizada
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
          Confirmada
        </span>
      );
  }
}

export default function HospedesSection({
  slug,
  searchQuery,
  data,
}: HospedesSectionProps) {
  const corPrimaria = sanitizeHexColor(data.hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(data.hotel.corSecundaria, '#8B1E32');

  const [hospedeFilter, setHospedeFilter] = useState<FiltroHospede>('TODOS');
  const [reservaFichaAtiva, setReservaFichaAtiva] = useState<ReservaItem | null>(
    null
  );
  const [seletorFichas, setSeletorFichas] = useState<{
    hospede: HospedeItem;
    reservas: ReservaItem[];
  } | null>(null);

  const q = searchQuery.trim().toLowerCase();

  const obterCapacidadeQuarto = (quartoId: string): number => {
    return data.quartos.find((quarto) => quarto.id === quartoId)?.capacidade || 2;
  };

  // Mapeia todas as reservas que possuem Ficha (por leadId e fallback por e-mail)
  const fichasPorHospedeId = useMemo(() => {
    const mapa = new Map<string, ReservaItem[]>();

    for (const hospede of data.leads) {
      const emailNorm = hospede.email.trim().toLowerCase();
      const encontradas = data.reservas.filter(
        (r) =>
          reservaPossuiFichaDisponivel(r) &&
          (r.leadId === hospede.id ||
            r.hospedeEmail.trim().toLowerCase() === emailNorm)
      );
      mapa.set(hospede.id, encontradas);
    }

    return mapa;
  }, [data.leads, data.reservas]);

  const resumoHospedes = useMemo(() => {
    const total = data.leads.length;
    const verificados = data.leads.filter(
      (h) => h.emailValidado || h.possuiReservaConfirmada
    ).length;
    const comReserva = data.leads.filter((h) => h.possuiReservaConfirmada).length;
    const comFicha = data.leads.filter(
      (h) => (fichasPorHospedeId.get(h.id)?.length || 0) > 0
    ).length;

    return { total, verificados, comReserva, comFicha };
  }, [data.leads, fichasPorHospedeId]);

  const baseHospedesBusca = useMemo(() => {
    if (!q) return data.leads;
    return data.leads.filter(
      (h) =>
        h.nome.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q) ||
        h.whatsapp.includes(q)
    );
  }, [data.leads, q]);

  const contadoresHospedes = useMemo(() => {
    return {
      TODOS: baseHospedesBusca.length,
      CONVERTIDOS: baseHospedesBusca.filter((h) => h.possuiReservaConfirmada).length,
      COM_FICHA: baseHospedesBusca.filter(
        (h) => (fichasPorHospedeId.get(h.id)?.length || 0) > 0
      ).length,
      ABANDONOS: baseHospedesBusca.filter((h) => !h.possuiReservaConfirmada).length,
    };
  }, [baseHospedesBusca, fichasPorHospedeId]);

  const hospedesFiltrados = useMemo(() => {
    return baseHospedesBusca.filter((h) => {
      if (hospedeFilter === 'TODOS') return true;
      if (hospedeFilter === 'CONVERTIDOS') return h.possuiReservaConfirmada;
      if (hospedeFilter === 'COM_FICHA') {
        return (fichasPorHospedeId.get(h.id)?.length || 0) > 0;
      }
      return !h.possuiReservaConfirmada;
    });
  }, [baseHospedesBusca, hospedeFilter, fichasPorHospedeId]);

  const abrirFichaDoHospede = (hospede: HospedeItem) => {
    const fichas = fichasPorHospedeId.get(hospede.id) || [];
    if (fichas.length === 0) return;

    if (fichas.length === 1) {
      setReservaFichaAtiva(fichas[0]);
      return;
    }

    setSeletorFichas({ hospede, reservas: fichas });
  };

  const renderSituacaoHospede = (hospede: HospedeItem) => {
    if (hospede.etapaFunil === 'CONVERTIDO') {
      return (
        <span className="text-xs font-bold text-emerald-700">
          {hospede.totalReservas}{' '}
          {hospede.totalReservas === 1 ? 'reserva confirmada' : 'reservas registradas'}
        </span>
      );
    }
    if (hospede.etapaFunil === 'ABANDONO_PAGAMENTO') {
      return (
        <span className="text-xs font-semibold text-amber-700">
          Parou no pagamento
        </span>
      );
    }
    if (hospede.etapaFunil === 'EMAIL_VERIFICADO') {
      return (
        <span className="text-xs font-semibold text-sky-700">
          Validou e-mail (sem pedido)
        </span>
      );
    }
    return <span className="text-xs text-slate-500">Parou antes do código</span>;
  };

  const abasFiltro: Array<{ id: FiltroHospede; label: string; qtd: number }> = [
    { id: 'TODOS', label: 'Todos', qtd: contadoresHospedes.TODOS },
    { id: 'CONVERTIDOS', label: 'Com Reserva', qtd: contadoresHospedes.CONVERTIDOS },
    { id: 'COM_FICHA', label: 'Com Ficha', qtd: contadoresHospedes.COM_FICHA },
    { id: 'ABANDONOS', label: 'Não Concluídos', qtd: contadoresHospedes.ABANDONOS },
  ];

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes hsGuestEnter {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes hsGuestPop {
          0% { opacity: 0; transform: scale(0.96) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes hsGuestRow {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .hs-guest-enter {
          animation: hsGuestEnter 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-guest-pop {
          animation: hsGuestPop 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-guest-row {
          animation: hsGuestRow 0.26s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-guest-enter, .hs-guest-pop, .hs-guest-row {
            animation: none !important;
          }
        }
      `}</style>

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          style={{ animationDelay: '0ms' }}
          className="hs-guest-pop group bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-3.5"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105"
            style={{ backgroundColor: `${corPrimaria}14`, color: corPrimaria }}
          >
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Total de hóspedes</p>
            <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {resumoHospedes.total}
            </p>
          </div>
        </div>

        <div
          style={{ animationDelay: '55ms' }}
          className="hs-guest-pop group bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">E-mails verificados</p>
            <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {resumoHospedes.verificados}
            </p>
          </div>
        </div>

        <div
          style={{ animationDelay: '110ms' }}
          className="hs-guest-pop group bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
            <BedDouble className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Com reserva confirmada</p>
            <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {resumoHospedes.comReserva}
            </p>
          </div>
        </div>

        <div
          style={{ animationDelay: '165ms' }}
          className="hs-guest-pop group bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-md hover:border-slate-300/80 hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-3.5"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105"
            style={{ backgroundColor: `${corSecundaria}14`, color: corSecundaria }}
          >
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Com ficha preenchida</p>
            <p className="text-xl font-bold text-slate-900 tracking-tight tabular-nums">
              {resumoHospedes.comFicha}
            </p>
          </div>
        </div>
      </div>

      {/* Lista principal */}
      <div
        style={{ animationDelay: '180ms' }}
        className="hs-guest-enter bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Cadastro de Hóspedes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Consulte o histórico de cadastro, visualize a ficha preenchida no check-in e fale direto no WhatsApp
              </p>
            </div>

            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl tabular-nums">
              Exibindo <strong className="text-slate-900">{hospedesFiltrados.length}</strong>{' '}
              {hospedesFiltrados.length === 1 ? 'hóspede' : 'hóspedes'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/85 border border-slate-200/70">
            {abasFiltro.map((aba) => {
              const ativo = hospedeFilter === aba.id;
              return (
                <button
                  key={aba.id}
                  type="button"
                  onClick={() => setHospedeFilter(aba.id)}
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
                        ? aba.id === 'ABANDONOS'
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

        {/* Cards mobile */}
        <div className="md:hidden divide-y divide-slate-100">
          {hospedesFiltrados.map((hospede) => {
            const fichas = fichasPorHospedeId.get(hospede.id) || [];
            const verificadoEfetivo =
              hospede.emailValidado || hospede.possuiReservaConfirmada;
            const mensagemWhats = `Olá, ${hospede.nome.split(' ')[0]}! Falamos da recepção do ${data.hotel.nome}. Posso ajudar com sua hospedagem?`;
            const urlWhats =
              montarUrlWhatsAppWebDireto(hospede.whatsapp, mensagemWhats) || '#';

            return (
              <div
                key={`mob-h-${hospedeFilter}-${hospede.id}`}
                className="p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: corPrimaria }}
                    >
                      {extrairIniciais(hospede.nome)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {hospede.nome}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{hospede.email}</p>
                    </div>
                  </div>

                  {verificadoEfetivo ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle2 className="w-3 h-3" /> Verificado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full shrink-0">
                      <Clock className="w-3 h-3" /> Pendente
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="text-slate-700 font-medium">
                      {formatarWhatsappExibicao(hospede.whatsapp)}
                    </p>
                    <div className="mt-0.5">{renderSituacaoHospede(hospede)}</div>
                  </div>
                  <p className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatDateTimeBR(hospede.criadoEmISO)}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  {fichas.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => abrirFichaDoHospede(hospede)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      {fichas.length > 1 ? `Fichas (${fichas.length})` : 'Ver Ficha'}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 px-2">Sem ficha</span>
                  )}

                  <a
                    href={urlWhats}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.preventDefault();
                      abrirConversaWhatsAppDireta(hospede.whatsapp, mensagemWhats);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabela desktop compacta sem scroll lateral */}
        <div className="hidden md:block">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="py-3.5 pl-6 pr-3">Hóspede</th>
                <th className="py-3.5 px-3">Contato</th>
                <th className="py-3.5 px-3">Status & Situação</th>
                <th className="py-3.5 px-3">Cadastro</th>
                <th className="py-3.5 pl-3 pr-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hospedesFiltrados.map((hospede, idx) => {
                const fichas = fichasPorHospedeId.get(hospede.id) || [];
                const verificadoEfetivo =
                  hospede.emailValidado || hospede.possuiReservaConfirmada;
                const mensagemWhats = `Olá, ${hospede.nome.split(' ')[0]}! Falamos da recepção do ${data.hotel.nome}. Posso ajudar com sua hospedagem?`;
                const urlWhats =
                  montarUrlWhatsAppWebDireto(hospede.whatsapp, mensagemWhats) || '#';

                return (
                  <tr
                    key={`${hospedeFilter}-${hospede.id}`}
                    style={{ animationDelay: `${Math.min(idx * 25, 220)}ms` }}
                    className="hs-guest-row hover:bg-slate-50/75 transition-colors align-middle"
                  >
                    <td className="py-3.5 pl-6 pr-3 max-w-[230px]">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-8 h-8 rounded-xl text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-2xs"
                          style={{ backgroundColor: corPrimaria }}
                        >
                          {extrairIniciais(hospede.nome)}
                        </div>
                        <p
                          title={hospede.nome}
                          className="font-semibold text-slate-900 truncate"
                        >
                          {hospede.nome}
                        </p>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 max-w-[230px]">
                      <p
                        title={hospede.email}
                        className="text-slate-700 text-xs sm:text-sm truncate"
                      >
                        {hospede.email}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                        {formatarWhatsappExibicao(hospede.whatsapp)}
                      </p>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="space-y-1">
                        {verificadoEfetivo ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> E-mail verificado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 rounded-full">
                            <Clock className="w-3 h-3" /> Pendente código
                          </span>
                        )}
                        <div>{renderSituacaoHospede(hospede)}</div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeBR(hospede.criadoEmISO)}
                    </td>

                    <td className="py-3.5 pl-3 pr-6 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {fichas.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => abrirFichaDoHospede(hospede)}
                            title="Visualizar Ficha de Cadastro preenchida no check-in"
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {fichas.length > 1 ? `Fichas (${fichas.length})` : 'Ficha'}
                            </span>
                          </button>
                        ) : (
                          <span
                            title="A ficha fica disponível após o check-in do hóspede"
                            className="px-2.5 py-1.5 rounded-xl border border-dashed border-slate-200 text-slate-400 text-[11px] font-medium inline-flex items-center gap-1 select-none"
                          >
                            <FileCheck2 className="w-3 h-3 opacity-60" />
                            Sem ficha
                          </span>
                        )}

                        <a
                          href={urlWhats}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            abrirConversaWhatsAppDireta(hospede.whatsapp, mensagemWhats);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-all"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {hospedesFiltrados.length === 0 && (
          <div className="py-14 text-center px-4">
            <p className="text-sm font-semibold text-slate-700">
              Nenhum hóspede encontrado neste filtro.
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Experimente selecionar outra aba ou limpar o campo de busca.
            </p>
            {hospedeFilter !== 'TODOS' && (
              <button
                type="button"
                onClick={() => setHospedeFilter('TODOS')}
                style={{ color: corPrimaria }}
                className="mt-3 text-xs font-bold hover:underline cursor-pointer"
              >
                Mostrar todos os hóspedes
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modal seletor quando o hóspede possui mais de uma estadia com Ficha */}
      {seletorFichas && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSeletorFichas(null);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="hs-guest-pop bg-white rounded-3xl max-w-lg w-full shadow-xl border border-slate-200/85 overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: corPrimaria }}
                >
                  {extrairIniciais(seletorFichas.hospede.nome)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Fichas de {seletorFichas.hospede.nome}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Selecione a estadia para visualizar os dados registrados no check-in
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSeletorFichas(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-2.5 max-h-[65vh] overflow-y-auto">
              {seletorFichas.reservas.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => {
                    setSeletorFichas(null);
                    setReservaFichaAtiva(res);
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200/80 hover:border-slate-300 bg-slate-50/60 hover:bg-white hover:shadow-xs transition-all flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        #{res.codigoLocalizador}
                      </span>
                      {renderStatusEstadiaMini(res.status)}
                    </div>
                    <p className="text-xs font-medium text-slate-700">
                      Quarto {res.quartoNumero} · {res.quartoTipo}
                    </p>
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <CalendarDays className="w-3 h-3" />
                      {formatDateBR(res.checkInISO)} → {formatDateBR(res.checkOutISO)}
                    </p>
                  </div>

                  <span className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0">
                    <FileCheck2 className="w-3.5 h-3.5" />
                    Abrir
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal de visualização da Ficha do Hóspede */}
      {reservaFichaAtiva && (
        <ModalCheckinFnrh
          key={`hospede-ficha-${reservaFichaAtiva.id}`}
          slug={slug}
          modo="LEITURA"
          corPrincipal={corPrimaria}
          corSecundaria={corSecundaria}
          reserva={reservaFichaAtiva}
          capacidadeQuarto={obterCapacidadeQuarto(reservaFichaAtiva.quartoId)}
          onClose={() => setReservaFichaAtiva(null)}
          onSuccess={() => setReservaFichaAtiva(null)}
        />
      )}
    </div>
  );
}