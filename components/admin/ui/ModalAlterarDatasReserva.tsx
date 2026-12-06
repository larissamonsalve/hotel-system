'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { StatusQuarto, StatusReserva } from '@prisma/client';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import { updateReservaStatusSchema } from '@/schemas/admin.schema';

type ReservaItem = DashboardOverviewData['reservas'][number];
type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';
type CampoErroModal = 'novoQuartoId' | 'checkIn' | 'checkOut';

interface ModalAlterarDatasReservaProps {
  slug: string;
  corSecundaria: string;
  reserva: ReservaItem;
  quartos: DashboardOverviewData['quartos'];
  todasReservas: DashboardOverviewData['reservas'];
  onClose: () => void;
  onSuccess: () => void;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

const STATUS_ATIVOS_CONFLITO: StatusReserva[] = [
  StatusReserva.TAXA_RESERVA,
  StatusReserva.CONFIRMADA_BALCAO,
  StatusReserva.EM_ANDAMENTO,
];

function sanitizeHex(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function formatKeyBR(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  return `${day}/${month}/${year}`;
}

function formatKeyCurta(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  return `${day}/${month}`;
}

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

function calcularDiarias(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  const inicio = new Date(`${checkIn}T00:00:00.000Z`);
  const fim = new Date(`${checkOut}T00:00:00.000Z`);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) return 0;
  return Math.round((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ModalAlterarDatasReserva({
  slug,
  corSecundaria,
  reserva,
  quartos,
  todasReservas,
  onClose,
  onSuccess,
}: ModalAlterarDatasReservaProps) {
  const corDestaque = sanitizeHex(corSecundaria, '#8B1E32');
  const hojeISO = useMemo(() => getLocalTodayISO(), []);
  const checkInOriginal = reserva.checkInISO.slice(0, 10);
  const checkOutOriginal = reserva.checkOutISO.slice(0, 10);
  const emAndamento = reserva.status === StatusReserva.EM_ANDAMENTO;

  const [quartoSelecionadoId, setQuartoSelecionadoId] = useState(
    reserva.quartoId
  );
  const [novoCheckIn, setNovoCheckIn] = useState(checkInOriginal);
  const [novoCheckOut, setNovoCheckOut] = useState(checkOutOriginal);
  const [manterTarifaOriginal, setManterTarifaOriginal] = useState(false);
  const [quitarDiferencaAgora, setQuitarDiferencaAgora] = useState(
    emAndamento || reserva.origem === 'BALCAO'
  );
  const [metodoDiferenca, setMetodoDiferenca] =
    useState<MetodoRecebimento>('PIX');
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampos, setErrosCampos] = useState<
    Partial<Record<CampoErroModal, string>>
  >({});

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !salvando) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, salvando]);

  const diariasAtuais = useMemo(
    () => Math.max(1, calcularDiarias(checkInOriginal, checkOutOriginal)),
    [checkInOriginal, checkOutOriginal]
  );

  const tarifaOriginalContratada = useMemo(
    () => Math.round((reserva.valorTotal / diariasAtuais) * 100) / 100,
    [diariasAtuais, reserva.valorTotal]
  );

  const quartoOriginal = useMemo(
    () => quartos.find((q) => q.id === reserva.quartoId) || null,
    [quartos, reserva.quartoId]
  );

  const quartoSelecionado = useMemo(
    () => quartos.find((q) => q.id === quartoSelecionadoId) || quartoOriginal,
    [quartoOriginal, quartoSelecionadoId, quartos]
  );

  const trocouQuarto = quartoSelecionadoId !== reserva.quartoId;

  const inicioJanelaVerificacao = useMemo(
    () => (emAndamento && novoCheckIn < hojeISO ? hojeISO : novoCheckIn),
    [emAndamento, hojeISO, novoCheckIn]
  );

  const disponibilidadePorQuarto = useMemo(() => {
    const ordenados = [...quartos].sort((a, b) =>
      a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
    );

    return ordenados.map((q) => {
      const ehQuartoAtual = q.id === reserva.quartoId;
      const periodoValido = Boolean(
        novoCheckIn && novoCheckOut && novoCheckOut > novoCheckIn
      );

      if (!ehQuartoAtual && q.status === StatusQuarto.MANUTENCAO) {
        return {
          quarto: q,
          disponivel: false,
          motivo: 'Manutenção',
          reservaConflitante: null as ReservaItem | null,
        };
      }

      if (
        !ehQuartoAtual &&
        (emAndamento || (novoCheckIn && novoCheckIn <= hojeISO)) &&
        q.status === StatusQuarto.OCUPADO
      ) {
        return {
          quarto: q,
          disponivel: false,
          motivo: 'Ocupado hoje',
          reservaConflitante: null as ReservaItem | null,
        };
      }

      if (!periodoValido) {
        return {
          quarto: q,
          disponivel: true,
          motivo: ehQuartoAtual ? 'Atual' : 'Livre',
          reservaConflitante: null as ReservaItem | null,
        };
      }

      const conflito =
        todasReservas.find((outra) => {
          if (outra.id === reserva.id) return false;
          if (outra.quartoId !== q.id) return false;
          if (!STATUS_ATIVOS_CONFLITO.includes(outra.status)) return false;

          if (
            (emAndamento || novoCheckIn <= hojeISO) &&
            outra.status === StatusReserva.EM_ANDAMENTO
          ) {
            return true;
          }

          const inicioOutra = outra.checkInISO.slice(0, 10);
          const fimOutra = outra.checkOutISO.slice(0, 10);
          return (
            inicioOutra < novoCheckOut && fimOutra > inicioJanelaVerificacao
          );
        }) || null;

      if (conflito) {
        return {
          quarto: q,
          disponivel: false,
          motivo: `Ocupado (#${conflito.codigoLocalizador})`,
          reservaConflitante: conflito,
        };
      }

      return {
        quarto: q,
        disponivel: true,
        motivo: ehQuartoAtual ? 'Atual · Livre' : 'Disponível',
        reservaConflitante: null as ReservaItem | null,
      };
    });
  }, [
    emAndamento,
    hojeISO,
    inicioJanelaVerificacao,
    novoCheckIn,
    novoCheckOut,
    quartos,
    reserva.id,
    reserva.quartoId,
    todasReservas,
  ]);

  const statusQuartoSelecionado = useMemo(
    () =>
      disponibilidadePorQuarto.find(
        (item) => item.quarto.id === quartoSelecionadoId
      ) || null,
    [disponibilidadePorQuarto, quartoSelecionadoId]
  );

  const sugestoesQuartosLivres = useMemo(() => {
    if (!statusQuartoSelecionado || statusQuartoSelecionado.disponivel) {
      return [];
    }

    const livres = disponibilidadePorQuarto.filter(
      (item) => item.disponivel && item.quarto.id !== reserva.quartoId
    );

    return livres
      .sort((a, b) => {
        const aMesmoTipo = a.quarto.tipo === reserva.quartoTipo ? 0 : 1;
        const bMesmoTipo = b.quarto.tipo === reserva.quartoTipo ? 0 : 1;
        if (aMesmoTipo !== bMesmoTipo) return aMesmoTipo - bMesmoTipo;
        return a.quarto.numero.localeCompare(b.quarto.numero, 'pt-BR', {
          numeric: true,
        });
      })
      .slice(0, 4);
  }, [
    disponibilidadePorQuarto,
    reserva.quartoId,
    reserva.quartoTipo,
    statusQuartoSelecionado,
  ]);

  const permiteCortesia = Boolean(
    trocouQuarto &&
      quartoSelecionado &&
      quartoSelecionado.valorDiaria > tarifaOriginalContratada
  );

  const tarifaAplicada = useMemo(() => {
    const tarifaDestino = quartoSelecionado
      ? quartoSelecionado.valorDiaria
      : tarifaOriginalContratada;

    if (permiteCortesia && manterTarifaOriginal) {
      return tarifaOriginalContratada;
    }
    return tarifaDestino;
  }, [
    manterTarifaOriginal,
    permiteCortesia,
    quartoSelecionado,
    tarifaOriginalContratada,
  ]);

  const simulacao = useMemo(() => {
    const novasDiarias = calcularDiarias(novoCheckIn, novoCheckOut);
    if (novasDiarias <= 0 || novasDiarias > 60) return null;

    const novoTotal = Math.round(tarifaAplicada * novasDiarias * 100) / 100;
    const diferencaPendente =
      Math.round(Math.max(0, novoTotal - reserva.valorPago) * 100) / 100;
    const creditoExcedente =
      Math.round(Math.max(0, reserva.valorPago - novoTotal) * 100) / 100;

    return {
      novasDiarias,
      novoTotal,
      diferencaPendente,
      creditoExcedente,
    };
  }, [novoCheckIn, novoCheckOut, reserva.valorPago, tarifaAplicada]);

  const minCheckOut = useMemo(() => {
    if (emAndamento) {
      return checkInOriginal >= hojeISO ? checkInOriginal : hojeISO;
    }
    return novoCheckIn || hojeISO;
  }, [checkInOriginal, emAndamento, hojeISO, novoCheckIn]);

  const semAlteracao =
    !trocouQuarto &&
    novoCheckIn === checkInOriginal &&
    novoCheckOut === checkOutOriginal;

  const quartoIndisponivel = Boolean(
    statusQuartoSelecionado && !statusQuartoSelecionado.disponivel
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroGeral(null);
    setErrosCampos({});

    if (semAlteracao) {
      setErroGeral('Altere as datas ou selecione outro quarto antes de salvar.');
      return;
    }

    const payload = {
      reservaId: reserva.id,
      acao: 'ALTERAR_DATAS' as const,
      novoQuartoId: quartoSelecionadoId,
      checkIn: novoCheckIn,
      checkOut: novoCheckOut,
      manterTarifaOriginal: permiteCortesia && manterTarifaOriginal,
      quitarDiferencaAgora:
        Boolean(simulacao && simulacao.diferencaPendente > 0) &&
        reserva.status !== StatusReserva.PENDENTE &&
        quitarDiferencaAgora,
      metodoSaldo: metodoDiferenca,
    };

    const parsed = updateReservaStatusSchema.safeParse(payload);
    if (!parsed.success) {
      const novosErros: Partial<Record<CampoErroModal, string>> = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0] as CampoErroModal | undefined;
        if (
          campo &&
          (campo === 'checkIn' ||
            campo === 'checkOut' ||
            campo === 'novoQuartoId') &&
          !novosErros[campo]
        ) {
          novosErros[campo] = issue.message;
        }
      }
      setErrosCampos(novosErros);
      setErroGeral('Revise os campos destacados.');
      return;
    }

    if (!emAndamento && novoCheckIn < hojeISO) {
      setErrosCampos({
        checkIn: 'Entrada não pode ser anterior a hoje.',
      });
      setErroGeral('Verifique a data de entrada.');
      return;
    }

    if (emAndamento && trocouQuarto && novoCheckOut <= hojeISO) {
      setErrosCampos({
        checkOut: 'Para trocar quarto em estadia, a saída deve ser após hoje.',
      });
      setErroGeral('Verifique a data de saída.');
      return;
    }

    if (quartoIndisponivel) {
      setErroGeral(
        'Quarto indisponível neste período. Escolha uma opção livre.'
      );
      return;
    }

    setSalvando(true);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        field?: CampoErroModal;
      };

      if (!res.ok) {
        if (
          json.field === 'checkIn' ||
          json.field === 'checkOut' ||
          json.field === 'novoQuartoId'
        ) {
          setErrosCampos({ [json.field]: json.error || 'Valor inválido.' });
        }
        setErroGeral(json.error || 'Não foi possível atualizar a reserva.');
        return;
      }

      onSuccess();
    } catch {
      setErroGeral('Erro de conexão com o servidor.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
      className="hs-backdrop-in fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4"
    >
      <style>{`
        @keyframes hsBackdropFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes hsModalSpring {
          0% { opacity: 0; transform: translateY(14px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsSlideReveal {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .hs-backdrop-in {
          animation: hsBackdropFade 0.2s ease-out forwards;
        }
        .hs-modal-spring {
          animation: hsModalSpring 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .hs-reveal {
          animation: hsSlideReveal 0.22s ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-backdrop-in, .hs-modal-spring, .hs-reveal {
            animation: none !important;
          }
        }
      `}</style>

      <div className="hs-modal-spring bg-white rounded-[26px] max-w-3xl w-full shadow-[0_28px_70px_-15px_rgba(15,23,42,0.45)] border border-slate-200/80 overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 bg-gradient-to-r from-slate-50/90 via-white to-slate-50/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
              style={{
                backgroundColor: `${corDestaque}14`,
                color: corDestaque,
              }}
            >
              <CalendarClock className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Alterar Datas ou Quarto
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white font-mono">
                  #{reserva.codigoLocalizador}
                </span>
                {emAndamento && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/70">
                    Em estadia
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {reserva.hospedeNome} · Quarto atual{' '}
                <strong className="text-slate-700">{reserva.quartoNumero}</strong> (
                {reserva.origem === 'ONLINE' ? 'Site público' : 'Balcão'})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            aria-label="Fechar janela"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col flex-1 overflow-y-auto"
        >
          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            <div className="md:col-span-7 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Entrada (Check-in)
                    </label>
                    <input
                      type="date"
                      required
                      disabled={emAndamento}
                      min={emAndamento ? undefined : hojeISO}
                      value={novoCheckIn}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNovoCheckIn(val);
                        setErroGeral(null);
                        if (novoCheckOut && novoCheckOut <= val) {
                          setNovoCheckOut('');
                        }
                        if (errosCampos.checkIn) {
                          setErrosCampos((prev) => ({
                            ...prev,
                            checkIn: undefined,
                          }));
                        }
                      }}
                      title={
                        emAndamento
                          ? `Entrada fixa em ${formatKeyBR(checkInOriginal)} pois o hóspede já iniciou a estadia`
                          : undefined
                      }
                      className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-medium outline-none transition-all disabled:bg-slate-100 disabled:text-slate-400 ${
                        errosCampos.checkIn
                          ? 'border-red-400 bg-red-50/30'
                          : 'border-slate-200 hover:border-slate-300 focus:border-slate-800 focus:ring-3 focus:ring-slate-900/5'
                      }`}
                    />
                    {errosCampos.checkIn && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {errosCampos.checkIn}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Saída (Check-out)
                    </label>
                    <input
                      type="date"
                      required
                      min={minCheckOut}
                      value={novoCheckOut}
                      onChange={(e) => {
                        setNovoCheckOut(e.target.value);
                        setErroGeral(null);
                        if (errosCampos.checkOut) {
                          setErrosCampos((prev) => ({
                            ...prev,
                            checkOut: undefined,
                          }));
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-medium outline-none transition-all ${
                        errosCampos.checkOut
                          ? 'border-red-400 bg-red-50/30'
                          : 'border-slate-200 hover:border-slate-300 focus:border-slate-800 focus:ring-3 focus:ring-slate-900/5'
                      }`}
                    />
                    {errosCampos.checkOut && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {errosCampos.checkOut}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Acomodação / Quarto
                    </label>
                    {trocouQuarto && !quartoIndisponivel && quartoSelecionado && (
                      <span className="hs-reveal inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        <ArrowRightLeft className="w-3 h-3" />
                        {reserva.quartoNumero} → {quartoSelecionado.numero}
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <BedDouble className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <select
                      value={quartoSelecionadoId}
                      onChange={(e) => {
                        setQuartoSelecionadoId(e.target.value);
                        setErroGeral(null);
                        if (errosCampos.novoQuartoId) {
                          setErrosCampos((prev) => ({
                            ...prev,
                            novoQuartoId: undefined,
                          }));
                        }
                      }}
                      className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-sm font-medium bg-white outline-none transition-all cursor-pointer ${
                        errosCampos.novoQuartoId || quartoIndisponivel
                          ? 'border-red-400 bg-red-50/20'
                          : trocouQuarto
                            ? 'border-emerald-500 ring-3 ring-emerald-500/10'
                            : 'border-slate-200 hover:border-slate-300 focus:border-slate-800'
                      }`}
                    >
                      {disponibilidadePorQuarto.map((item) => (
                        <option
                          key={item.quarto.id}
                          value={item.quarto.id}
                          disabled={
                            !item.disponivel &&
                            item.quarto.id !== quartoSelecionadoId
                          }
                        >
                          Quarto {item.quarto.numero} — {item.quarto.tipo} (
                          {formatBRL(item.quarto.valorDiaria)}) · {item.motivo}
                        </option>
                      ))}
                    </select>
                  </div>

                  {errosCampos.novoQuartoId && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosCampos.novoQuartoId}
                    </p>
                  )}
                </div>

                {permiteCortesia && (
                  <div className="hs-reveal flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">
                          Upgrade cortesia
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Manter diária anterior de{' '}
                          {formatBRL(tarifaOriginalContratada)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={manterTarifaOriginal}
                      onClick={() => setManterTarifaOriginal((prev) => !prev)}
                      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer"
                      style={{
                        backgroundColor: manterTarifaOriginal
                          ? corDestaque
                          : '#cbd5e1',
                      }}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                          manterTarifaOriginal
                            ? 'translate-x-4'
                            : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {quartoIndisponivel && (
                  <div className="hs-reveal p-3 rounded-2xl bg-red-50/90 border border-red-200 text-xs space-y-2">
                    <p className="font-semibold text-red-800 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="truncate">
                        {statusQuartoSelecionado?.reservaConflitante
                          ? `Ocupado pela reserva #${statusQuartoSelecionado.reservaConflitante.codigoLocalizador} (${formatKeyCurta(statusQuartoSelecionado.reservaConflitante.checkInISO.slice(0, 10))}–${formatKeyCurta(statusQuartoSelecionado.reservaConflitante.checkOutISO.slice(0, 10))})`
                          : `Quarto ${quartoSelecionado?.numero} indisponível neste período`}
                      </span>
                    </p>

                    {sugestoesQuartosLivres.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-red-700 font-medium mr-0.5">
                          Trocar para:
                        </span>
                        {sugestoesQuartosLivres.map((sug) => (
                          <button
                            key={sug.quarto.id}
                            type="button"
                            onClick={() => {
                              setQuartoSelecionadoId(sug.quarto.id);
                              setErroGeral(null);
                              setErrosCampos((prev) => ({
                                ...prev,
                                novoQuartoId: undefined,
                              }));
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-red-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-800 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            Quarto {sug.quarto.numero}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-red-700">
                        Nenhum outro quarto livre para todo esse intervalo.
                      </p>
                    )}
                  </div>
                )}

                {erroGeral && !quartoIndisponivel && (
                  <div
                    role="alert"
                    className="hs-reveal p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{erroGeral}</span>
                  </div>
                )}
              </div>

              {emAndamento && (
                <p className="text-[11px] text-slate-400 pt-1">
                  Check-in iniciado em {formatKeyBR(checkInOriginal)}. Altere a saída
                  ou transfira o hóspede para um quarto livre.
                </p>
              )}
            </div>

            <div className="md:col-span-5 rounded-2xl bg-slate-50/90 border border-slate-200/85 p-4 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Wallet className="w-3.5 h-3.5" />
                    Resumo financeiro
                  </span>
                  {simulacao && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700">
                      {simulacao.novasDiarias}{' '}
                      {simulacao.novasDiarias === 1 ? 'diária' : 'diárias'}
                    </span>
                  )}
                </div>

                {simulacao ? (
                  <div className="hs-reveal bg-white rounded-xl border border-slate-200/75 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Período atual ({diariasAtuais}d)</span>
                      <span className="font-medium text-slate-700">
                        {formatBRL(reserva.valorTotal)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-slate-500">
                      <span>Diária aplicada</span>
                      <span className="font-medium text-slate-700">
                        {formatBRL(tarifaAplicada)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-semibold text-slate-800">
                        Novo total
                      </span>
                      <strong className="text-base font-extrabold text-slate-900">
                        {formatBRL(simulacao.novoTotal)}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between text-emerald-700">
                      <span>Já pago</span>
                      <strong className="font-bold">
                        {formatBRL(reserva.valorPago)}
                      </strong>
                    </div>

                    {simulacao.diferencaPendente > 0 && (
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-amber-700 font-bold">
                        <span>Saldo restante</span>
                        <span className="text-sm">
                          {formatBRL(simulacao.diferencaPendente)}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                    Selecione uma data de saída posterior à entrada para calcular o
                    novo valor.
                  </div>
                )}
              </div>

              <div>
                {simulacao &&
                  simulacao.diferencaPendente > 0 &&
                  reserva.status !== StatusReserva.PENDENTE && (
                    <div className="hs-reveal bg-white rounded-xl border border-slate-200/80 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          Receber na recepção agora
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={quitarDiferencaAgora}
                          onClick={() =>
                            setQuitarDiferencaAgora((prev) => !prev)
                          }
                          className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer"
                          style={{
                            backgroundColor: quitarDiferencaAgora
                              ? '#059669'
                              : '#cbd5e1',
                          }}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                              quitarDiferencaAgora
                                ? 'translate-x-4'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {quitarDiferencaAgora ? (
                        <select
                          aria-label="Forma de pagamento da diferença"
                          value={metodoDiferenca}
                          onChange={(e) =>
                            setMetodoDiferenca(
                              e.target.value as MetodoRecebimento
                            )
                          }
                          className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-slate-50 text-slate-800 outline-none cursor-pointer"
                        >
                          <option value="PIX">Pix Presencial</option>
                          <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                          <option value="CARTAO_DEBITO">Cartão de Débito</option>
                          <option value="DINHEIRO">Dinheiro</option>
                        </select>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Ficará pendente para cobrança no check-in ou check-out.
                        </p>
                      )}
                    </div>
                  )}

                {simulacao && simulacao.creditoExcedente > 0 && (
                  <div className="hs-reveal p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-[11px] leading-relaxed flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      Pago <strong>{formatBRL(simulacao.creditoExcedente)}</strong>{' '}
                      acima do novo total. O caixa atual é preservado.
                    </span>
                  </div>
                )}

                {simulacao &&
                  simulacao.diferencaPendente === 0 &&
                  simulacao.creditoExcedente === 0 &&
                  !semAlteracao &&
                  !quartoIndisponivel && (
                    <div className="hs-reveal p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>Sem diferença financeira a cobrar.</span>
                    </div>
                  )}

                {semAlteracao && (
                  <p className="text-[11px] text-slate-400 text-center py-1">
                    Altere uma data ou o quarto ao lado para simular.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={salvando}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={salvando || quartoIndisponivel || semAlteracao}
              style={{ backgroundColor: corDestaque }}
              className="group relative overflow-hidden px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
            >
              <span
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                aria-hidden="true"
              />
              {salvando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <span>Salvar alterações</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}