'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CargoFuncionario, StatusQuarto, StatusReserva } from '@prisma/client';
import {
  ArrowRight,
  BedDouble,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  QrCode,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

interface MapaQuartosSectionProps {
  slug: string;
  cargoUsuario: CargoFuncionario;
  data: DashboardOverviewData;
}

type FiltroStatus = 'TODOS' | StatusQuarto;
type ModalAtivo = 'WALKIN' | 'VOUCHER' | 'CHECKOUT' | 'QUARTO_FORM' | null;
type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function isSafeImagePath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('https://')
  );
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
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

function formatSaidaCurta(iso: string): string {
  const dt = new Date(iso);
  const dia = String(dt.getUTCDate()).padStart(2, '0');
  const mes = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(dt)
    .replace('.', '');
  return `${dia} ${mes}`;
}

function extrairIniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0] || '')
    .join('')
    .toUpperCase();
}

function extrairAndarLabel(numero: string): string {
  const digitos = numero.replace(/\D/g, '');
  if (digitos.length >= 3) {
    const andar = digitos.slice(0, digitos.length - 2);
    return `${andar}º andar`;
  }
  return 'Térreo';
}

function resumirNomeTipo(tipo: string): string {
  const limpo = tipo.replace(/^Quarto\s+/i, '').trim();
  return limpo || tipo;
}

const STATUS_STYLE: Record<
  StatusQuarto,
  {
    label: string;
    topBar: string;
    badgeBg: string;
    badgeText: string;
    avatarBg: string;
  }
> = {
  DISPONIVEL: {
    label: 'DISPONÍVEL',
    topBar: '#16a34a',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    avatarBg: '#16a34a',
  },
  OCUPADO: {
    label: 'OCUPADO',
    topBar: '#2563eb',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700',
    avatarBg: '#476b9e',
  },
  RESERVADO: {
    label: 'RESERVADO',
    topBar: '#d97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    avatarBg: '#d97706',
  },
  MANUTENCAO: {
    label: 'MANUTENÇÃO',
    topBar: '#0d9488',
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-700',
    avatarBg: '#0d9488',
  },
};

export default function MapaQuartosSection({
  slug,
  cargoUsuario,
  data,
}: MapaQuartosSectionProps) {
  const router = useRouter();
  const isAdmin = cargoUsuario === CargoFuncionario.ADMIN;

  const corPrimaria = sanitizeHexColor(data.hotel.corPrincipal, '#1B2A41');
  const corSecundaria = sanitizeHexColor(data.hotel.corSecundaria, '#8B1E32');
  const hojeISO = useMemo(() => getLocalTodayISO(), []);

  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('TODOS');
  const [filtroAndar, setFiltroAndar] = useState<string>('TODOS');
  const [modalAtivo, setModalAtivo] = useState<ModalAtivo>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(
    null
  );

  const [quartoEditId, setQuartoEditId] = useState<string | null>(null);
  const [numero, setNumero] = useState('');
  const [tipo, setTipo] = useState('');
  const [capacidade, setCapacidade] = useState('2');
  const [valorDiaria, setValorDiaria] = useState('');
  const [statusQuarto, setStatusQuarto] = useState<StatusQuarto>('DISPONIVEL');
  const [descricao, setDescricao] = useState('');
  const [imagemUrl, setImagemUrl] = useState('');

  const [walkInQuartoId, setWalkInQuartoId] = useState(data.quartos[0]?.id || '');
  const [walkInNome, setWalkInNome] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInWhats, setWalkInWhats] = useState('');
  const [walkInCheckIn, setWalkInCheckIn] = useState(hojeISO);
  const [walkInCheckOut, setWalkInCheckOut] = useState('');
  const [walkInMetodo, setWalkInMetodo] = useState<MetodoRecebimento>('PIX');

  const [buscaVoucher, setBuscaVoucher] = useState('');
  const [metodoSaldoCheckin, setMetodoSaldoCheckin] = useState<MetodoRecebimento>('PIX');

  const dataHojeExtenso = useMemo(
    () =>
      new Intl.DateTimeFormat('pt-BR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'America/Manaus',
      }).format(new Date()),
    []
  );

  const quartosEnriquecidos = useMemo(() => {
    return data.quartos.map((q) => {
      const reservaEmAndamento = data.reservas.find(
        (r) => r.quartoId === q.id && r.status === StatusReserva.EM_ANDAMENTO
      );

      const reservaChegadaHoje = data.reservas.find(
        (r) =>
          r.quartoId === q.id &&
          (r.status === StatusReserva.TAXA_RESERVA ||
            r.status === StatusReserva.CONFIRMADA_BALCAO) &&
          r.checkInISO.slice(0, 10) <= hojeISO &&
          r.checkOutISO.slice(0, 10) > hojeISO
      );

      let statusEfetivo: StatusQuarto = q.status;
      if (reservaEmAndamento) {
        statusEfetivo = StatusQuarto.OCUPADO;
      } else if (q.status === StatusQuarto.MANUTENCAO) {
        statusEfetivo = StatusQuarto.MANUTENCAO;
      } else if (q.status === StatusQuarto.OCUPADO) {
        statusEfetivo = StatusQuarto.OCUPADO;
      } else if (reservaChegadaHoje || q.status === StatusQuarto.RESERVADO) {
        statusEfetivo = StatusQuarto.RESERVADO;
      } else {
        statusEfetivo = StatusQuarto.DISPONIVEL;
      }

      return {
        ...q,
        andar: extrairAndarLabel(q.numero),
        statusEfetivo,
        reservaAtiva: reservaEmAndamento || null,
        reservaReservada: reservaChegadaHoje || null,
      };
    });
  }, [data.quartos, data.reservas, hojeISO]);

  const andaresDisponiveis = useMemo(() => {
    const unicos = Array.from(new Set(quartosEnriquecidos.map((q) => q.andar)));
    return unicos.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  }, [quartosEnriquecidos]);

  const contadores = useMemo(() => {
    const base =
      filtroAndar === 'TODOS'
        ? quartosEnriquecidos
        : quartosEnriquecidos.filter((q) => q.andar === filtroAndar);

    return {
      TODOS: base.length,
      DISPONIVEL: base.filter((q) => q.statusEfetivo === 'DISPONIVEL').length,
      OCUPADO: base.filter((q) => q.statusEfetivo === 'OCUPADO').length,
      RESERVADO: base.filter((q) => q.statusEfetivo === 'RESERVADO').length,
      MANUTENCAO: base.filter((q) => q.statusEfetivo === 'MANUTENCAO').length,
    };
  }, [filtroAndar, quartosEnriquecidos]);

  const quartosFiltrados = useMemo(() => {
    return quartosEnriquecidos.filter((q) => {
      const matchAndar = filtroAndar === 'TODOS' || q.andar === filtroAndar;
      const matchStatus = filtroStatus === 'TODOS' || q.statusEfetivo === filtroStatus;
      return matchAndar && matchStatus;
    });
  }, [filtroAndar, filtroStatus, quartosEnriquecidos]);

  const reservasAguardandoCheckin = useMemo(() => {
    const termo = buscaVoucher.trim().toLowerCase();
    return data.reservas.filter((r) => {
      const elegivel =
        r.status === StatusReserva.TAXA_RESERVA ||
        r.status === StatusReserva.CONFIRMADA_BALCAO;
      if (!elegivel) return false;
      if (!termo) return true;
      return (
        r.codigoLocalizador.toLowerCase().includes(termo) ||
        r.hospedeNome.toLowerCase().includes(termo) ||
        r.quartoNumero.toLowerCase().includes(termo)
      );
    });
  }, [buscaVoucher, data.reservas]);

  const reservasEmEstadia = useMemo(
    () => data.reservas.filter((r) => r.status === StatusReserva.EM_ANDAMENTO),
    [data.reservas]
  );

  const checkInsConcluidosHoje = useMemo(
    () =>
      data.reservas.filter(
        (r) =>
          (r.status === StatusReserva.EM_ANDAMENTO ||
            r.status === StatusReserva.FINALIZADA) &&
          r.checkInISO.slice(0, 10) <= hojeISO &&
          r.checkOutISO.slice(0, 10) >= hojeISO
      ).length,
    [data.reservas, hojeISO]
  );

  const abrirModalWalkIn = (quartoPreSelecionadoId?: string) => {
    const disponivelPadrao =
      quartosEnriquecidos.find((q) => q.statusEfetivo === 'DISPONIVEL')?.id ||
      data.quartos[0]?.id ||
      '';
    setWalkInQuartoId(quartoPreSelecionadoId || disponivelPadrao);
    setWalkInCheckIn(hojeISO);
    setFeedback(null);
    setModalAtivo('WALKIN');
  };

  const abrirModalNovoQuarto = () => {
    setQuartoEditId(null);
    setNumero('');
    setTipo('');
    setCapacidade('2');
    setValorDiaria('');
    setStatusQuarto('DISPONIVEL');
    setDescricao('');
    setImagemUrl('');
    setFeedback(null);
    setModalAtivo('QUARTO_FORM');
  };

  const abrirModalEditarQuarto = (
    q: DashboardOverviewData['quartos'][number]
  ) => {
    setQuartoEditId(q.id);
    setNumero(q.numero);
    setTipo(q.tipo);
    setCapacidade(String(q.capacidade));
    setValorDiaria(String(q.valorDiaria));
    setStatusQuarto(q.status);
    setDescricao(q.descricao || '');
    setImagemUrl(q.imagemUrl || '');
    setFeedback(null);
    setModalAtivo('QUARTO_FORM');
  };

  const handleAcaoReservaRapida = async (
    reservaId: string,
    acao: 'INICIAR_CHECKIN' | 'FINALIZAR_ESTADIA',
    metodoSaldo: MetodoRecebimento = 'PIX'
  ) => {
    setBusyId(reservaId);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reservaId, acao, metodoSaldo }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Não foi possível concluir a operação.',
        });
        return;
      }

      setFeedback({
        tipo: 'ok',
        texto:
          acao === 'INICIAR_CHECKIN'
            ? 'Check-in realizado e quarto atualizado para ocupado.'
            : 'Check-out concluído e quarto liberado.',
      });
      setModalAtivo(null);
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão com o servidor.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleLiberarManutencao = async (
    q: DashboardOverviewData['quartos'][number]
  ) => {
    setBusyId(q.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/quartos`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: q.id,
          numero: q.numero,
          tipo: q.tipo,
          capacidade: q.capacidade,
          valorDiaria: q.valorDiaria,
          status: 'DISPONIVEL',
          descricao: q.descricao || null,
          imagemUrl: q.imagemUrl || null,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Não foi possível liberar o quarto.',
        });
        return;
      }

      setFeedback({
        tipo: 'ok',
        texto: `Quarto ${q.numero} marcado como disponível.`,
      });
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão ao atualizar quarto.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSalvarQuarto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeImagePath(imagemUrl)) {
      setFeedback({
        tipo: 'erro',
        texto: 'Informe um caminho local (/foto.jpg) ou URL segura (https://).',
      });
      return;
    }

    setBusyId('saving-room');
    setFeedback(null);

    try {
      const metodo = quartoEditId ? 'PATCH' : 'POST';
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/quartos`, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(quartoEditId ? { id: quartoEditId } : {}),
          numero: numero.trim(),
          tipo: tipo.trim(),
          capacidade: Number(capacidade),
          valorDiaria: Number(valorDiaria),
          status: statusQuarto,
          descricao: descricao.trim() || null,
          imagemUrl: imagemUrl.trim() || null,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Erro ao salvar dados do quarto.',
        });
        return;
      }

      setModalAtivo(null);
      setFeedback({ tipo: 'ok', texto: 'Acomodação atualizada com sucesso.' });
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão ao salvar quarto.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCriarWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('saving-walkin');
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: walkInNome.trim(),
          email: walkInEmail.trim().toLowerCase(),
          whatsapp: walkInWhats.trim(),
          quartoId: walkInQuartoId,
          checkIn: walkInCheckIn,
          checkOut: walkInCheckOut,
          metodoPagamento: walkInMetodo,
          pagoIntegralNoAto: true,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        codigoLocalizador?: string;
      };

      if (!res.ok) {
        setFeedback({
          tipo: 'erro',
          texto: json.error || 'Não foi possível registrar a reserva.',
        });
        return;
      }

      setWalkInNome('');
      setWalkInEmail('');
      setWalkInWhats('');
      setWalkInCheckOut('');
      setModalAtivo(null);
      setFeedback({
        tipo: 'ok',
        texto: `Reserva presencial #${json.codigoLocalizador || ''} registrada com sucesso.`,
      });
      router.refresh();
    } catch {
      setFeedback({ tipo: 'erro', texto: 'Erro de conexão ao registrar reserva.' });
    } finally {
      setBusyId(null);
    }
  };

  const abasFiltro: Array<{ id: FiltroStatus; label: string; qtd: number }> = [
    { id: 'TODOS', label: 'Todos', qtd: contadores.TODOS },
    { id: 'DISPONIVEL', label: 'Disponível', qtd: contadores.DISPONIVEL },
    { id: 'OCUPADO', label: 'Ocupado', qtd: contadores.OCUPADO },
    { id: 'RESERVADO', label: 'Reservado', qtd: contadores.RESERVADO },
    { id: 'MANUTENCAO', label: 'Manutenção', qtd: contadores.MANUTENCAO },
  ];

  return (
    <div className="space-y-6">
      <style>{`
        @keyframes hsRoomEnter {
          0% { opacity: 0; transform: translateY(10px) scale(0.985); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsModalScale {
          0% { opacity: 0; transform: translateY(8px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .hs-room-card {
          animation: hsRoomEnter 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-modal-box {
          animation: hsModalScale 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-room-card, .hs-modal-box {
            animation: none !important;
          }
        }
      `}</style>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p
            className="text-[11px] font-bold uppercase tracking-[0.16em] mb-1"
            style={{ color: corPrimaria }}
          >
            Operação de recepção
          </p>
          <h2 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Status dos quartos
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Atualização em tempo real · Hoje, {dataHojeExtenso}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-xs font-semibold text-emerald-800">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
            </span>
            Operação online
          </span>

          {isAdmin && (
            <button
              type="button"
              onClick={abrirModalNovoQuarto}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition-all hover:-translate-y-0.5 hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: corSecundaria }}
            >
              <Plus className="w-4 h-4" />
              Novo quarto
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 transition-all ${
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl bg-slate-200/65 border border-slate-200/80">
              {abasFiltro.map((aba) => {
                const ativo = filtroStatus === aba.id;
                return (
                  <button
                    key={aba.id}
                    type="button"
                    onClick={() => setFiltroStatus(aba.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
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
                          : 'bg-slate-200/90 text-slate-600'
                      }`}
                    >
                      {aba.qtd}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative inline-flex items-center">
              <select
                aria-label="Filtrar por andar"
                value={filtroAndar}
                onChange={(e) => setFiltroAndar(e.target.value)}
                className="appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-4 pr-9 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs outline-none cursor-pointer transition-all"
              >
                <option value="TODOS">Todos os andares</option>
                {andaresDisponiveis.map((andar) => (
                  <option key={andar} value={andar}>
                    {andar}
                  </option>
                ))}
              </select>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-3 rotate-90" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quartosFiltrados.map((q, index) => {
              const visual = STATUS_STYLE[q.statusEfetivo];
              const isBusy =
                busyId === q.id ||
                (q.reservaAtiva && busyId === q.reservaAtiva.id) ||
                (q.reservaReservada && busyId === q.reservaReservada.id);

              return (
                <div
                  key={`${filtroStatus}-${filtroAndar}-${q.id}`}
                  style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}
                  className="hs-room-card group bg-white rounded-[20px] border border-slate-200/85 shadow-2xs hover:shadow-[0_14px_30px_-12px_rgba(15,23,42,0.14)] hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="h-1.5 w-full transition-opacity duration-300"
                      style={{ backgroundColor: visual.topBar }}
                    />

                    <div className="p-5 pb-4">
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Quarto
                        </span>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-extrabold tracking-wide px-2.5 py-1 rounded-full ${visual.badgeBg} ${visual.badgeText}`}
                          >
                            {visual.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => abrirModalEditarQuarto(q)}
                            title={
                              isAdmin
                                ? 'Editar tarifa e acomodação'
                                : 'Alterar status físico do quarto'
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[32px] leading-none font-extrabold text-slate-900 tracking-tight">
                          {q.numero}
                        </h3>
                        <span className="text-xs font-bold text-slate-700">
                          {formatBRL(q.valorDiaria)}
                          <span className="text-[10px] font-normal text-slate-400">
                            /noite
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-2.5">
                        <BedDouble className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-medium truncate">
                          {resumirNomeTipo(q.tipo)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          Até {q.capacidade} {q.capacidade === 1 ? 'pessoa' : 'pessoas'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-slate-100">
                    {q.statusEfetivo === 'DISPONIVEL' && (
                      <button
                        type="button"
                        onClick={() => abrirModalWalkIn(q.id)}
                        className="group/btn w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <span>Registrar hóspede</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 transition-transform duration-200 group-hover/btn:translate-x-1 group-hover/btn:text-emerald-700" />
                      </button>
                    )}

                    {q.statusEfetivo === 'OCUPADO' && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: visual.avatarBg }}
                          >
                            {q.reservaAtiva
                              ? extrairIniciais(q.reservaAtiva.hospedeNome)
                              : 'HP'}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {q.reservaAtiva
                                ? q.reservaAtiva.hospedeNome
                                : 'Estadia em curso'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {q.reservaAtiva
                                ? `Saída ${formatSaidaCurta(q.reservaAtiva.checkOutISO)}`
                                : 'Ocupado manualmente'}
                            </p>
                          </div>
                        </div>

                        {q.reservaAtiva ? (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() =>
                              handleAcaoReservaRapida(
                                q.reservaAtiva!.id,
                                'FINALIZAR_ESTADIA'
                              )
                            }
                            title="Concluir estadia e liberar quarto"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-[11px] font-bold text-slate-700 hover:text-blue-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              'Saída'
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => handleLiberarManutencao(q)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[11px] font-bold text-slate-700 hover:text-emerald-700 transition-colors shrink-0 cursor-pointer"
                          >
                            Liberar
                          </button>
                        )}
                      </div>
                    )}

                    {q.statusEfetivo === 'RESERVADO' && (
                      <div className="rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {q.reservaReservada
                              ? q.reservaReservada.hospedeNome
                              : 'Reserva aguardando'}
                          </p>
                          <p className="text-[11px] text-amber-700 truncate">
                            {q.reservaReservada
                              ? `#${q.reservaReservada.codigoLocalizador} · Chegada`
                              : 'Bloqueado para reserva'}
                          </p>
                        </div>

                        {q.reservaReservada ? (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() =>
                              handleAcaoReservaRapida(
                                q.reservaReservada!.id,
                                'INICIAR_CHECKIN'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              'Check-in'
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => abrirModalEditarQuarto(q)}
                            className="text-[11px] font-bold text-amber-800 hover:underline shrink-0 cursor-pointer"
                          >
                            Ajustar
                          </button>
                        )}
                      </div>
                    )}

                    {q.statusEfetivo === 'MANUTENCAO' && (
                      <div className="rounded-xl bg-slate-100/85 px-3 py-2.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 truncate">
                          <Wrench className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="truncate">
                            {q.descricao || 'Em manutenção preventiva'}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={Boolean(isBusy)}
                          onClick={() => handleLiberarManutencao(q)}
                          className="text-[11px] font-bold text-teal-700 hover:underline shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? '...' : 'Liberar'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {quartosFiltrados.length === 0 && (
              <div className="col-span-full bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum quarto encontrado para este filtro.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFiltroStatus('TODOS');
                    setFiltroAndar('TODOS');
                  }}
                  className="mt-3 text-xs font-bold hover:underline cursor-pointer"
                  style={{ color: corPrimaria }}
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="xl:col-span-4 bg-white rounded-[24px] border border-slate-200/85 p-6 shadow-2xs space-y-6">
          <div>
            <p
              className="text-[11px] font-bold uppercase tracking-[0.16em] mb-1"
              style={{ color: corPrimaria }}
            >
              Atalhos
            </p>
            <h3 className="text-lg font-bold text-slate-900">Ações rápidas</h3>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => abrirModalWalkIn()}
              style={{ backgroundColor: corPrimaria }}
              className="group w-full p-4 rounded-2xl text-left text-white flex items-center justify-between gap-3 shadow-sm hover:opacity-95 hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <CalendarPlus className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-bold leading-snug">Nova reserva balcão</p>
                  <p className="text-xs text-white/75">Cadastre em poucos cliques</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBuscaVoucher('');
                setModalAtivo('VOUCHER');
              }}
              className="group w-full p-4 rounded-2xl border border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/70 text-left flex items-center justify-between gap-3 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 leading-snug">
                    Localizar voucher
                  </p>
                  <p className="text-xs text-slate-500">
                    Check-in rápido por código ou nome
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setModalAtivo('CHECKOUT')}
              className="group w-full p-4 rounded-2xl border border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/70 text-left flex items-center justify-between gap-3 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 leading-snug">
                    Realizar check-out
                  </p>
                  <p className="text-xs text-slate-500">Finalizar uma estadia ativa</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={abrirModalNovoQuarto}
                className="group w-full p-4 rounded-2xl border border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50/70 text-left flex items-center justify-between gap-3 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">
                      Cadastrar acomodação
                    </p>
                    <p className="text-xs text-slate-500">
                      Adicionar quarto e definir tarifa
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">Resumo do dia</h4>
              <span className="text-[11px] font-medium text-slate-400">Tempo real</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Check-ins realizados</span>
                <strong className="text-slate-900 font-bold">
                  {checkInsConcluidosHoje} /{' '}
                  {Math.max(checkInsConcluidosHoje, data.movimentoHoje.checkInsHoje)}
                </strong>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Check-outs previstos hoje</span>
                <strong className="text-slate-900 font-bold">
                  {data.movimentoHoje.checkOutsHoje}
                </strong>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Quartos disponíveis agora</span>
                <strong className="text-emerald-700 font-bold">
                  {contadores.DISPONIVEL} de {contadores.TODOS}
                </strong>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Reservas aguardando entrada</span>
                <strong className="text-amber-600 font-bold">
                  {reservasAguardandoCheckin.length}
                </strong>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {modalAtivo === 'WALKIN' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="hs-modal-box bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Registrar Hóspede (Balcão)
                </h3>
                <p className="text-xs text-slate-500">
                  Cria a reserva presencial e contabiliza no caixa da recepção
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAtivo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCriarWalkIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quarto selecionado
                </label>
                <select
                  value={walkInQuartoId}
                  onChange={(e) => setWalkInQuartoId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  {quartosEnriquecidos.map((q) => (
                    <option key={q.id} value={q.id}>
                      Quarto {q.numero} — {q.tipo} ({formatBRL(q.valorDiaria)}/noite)
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={walkInNome}
                onChange={(e) => setWalkInNome(e.target.value)}
                placeholder="Nome completo do hóspede"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  value={walkInEmail}
                  onChange={(e) => setWalkInEmail(e.target.value)}
                  placeholder="E-mail do hóspede"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
                <input
                  type="text"
                  required
                  minLength={10}
                  maxLength={20}
                  value={walkInWhats}
                  onChange={(e) => setWalkInWhats(e.target.value)}
                  placeholder="WhatsApp com DDD"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Entrada
                  </label>
                  <input
                    type="date"
                    required
                    min={hojeISO}
                    value={walkInCheckIn}
                    onChange={(e) => setWalkInCheckIn(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Saída
                  </label>
                  <input
                    type="date"
                    required
                    min={walkInCheckIn || hojeISO}
                    value={walkInCheckOut}
                    onChange={(e) => setWalkInCheckOut(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Forma de pagamento na recepção
                </label>
                <select
                  value={walkInMetodo}
                  onChange={(e) =>
                    setWalkInMetodo(e.target.value as MetodoRecebimento)
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                >
                  <option value="PIX">Pix Presencial</option>
                  <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                  <option value="CARTAO_DEBITO">Cartão de Débito</option>
                  <option value="DINHEIRO">Dinheiro</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={busyId === 'saving-walkin'}
                style={{ backgroundColor: corSecundaria }}
                className="w-full py-3.5 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {busyId === 'saving-walkin' && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                Confirmar hospedagem
              </button>
            </form>
          </div>
        </div>
      )}

      {modalAtivo === 'VOUCHER' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="hs-modal-box bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Localizar Voucher para Check-in
                </h3>
                <p className="text-xs text-slate-500">
                  Busque pelo código localizador (#HS...) ou nome do hóspede
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAtivo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-4">
              <div className="sm:col-span-7 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={buscaVoucher}
                  onChange={(e) => setBuscaVoucher(e.target.value)}
                  placeholder="Código #HS ou nome..."
                  className="w-full pl-9 pr-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="sm:col-span-5">
                <select
                  value={metodoSaldoCheckin}
                  onChange={(e) =>
                    setMetodoSaldoCheckin(e.target.value as MetodoRecebimento)
                  }
                  title="Método para quitação do saldo restante de 70%"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-700"
                >
                  <option value="PIX">Saldo em Pix</option>
                  <option value="CARTAO_CREDITO">Saldo no Crédito</option>
                  <option value="CARTAO_DEBITO">Saldo no Débito</option>
                  <option value="DINHEIRO">Saldo em Dinheiro</option>
                </select>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-2xl">
              {reservasAguardandoCheckin.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      <span className="font-mono text-emerald-700">
                        #{r.codigoLocalizador}
                      </span>{' '}
                      · {r.hospedeNome}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Quarto {r.quartoNumero} ({r.quartoTipo}) · Saldo a receber:{' '}
                      <strong className="text-slate-800">
                        {formatBRL(r.saldoPendente)}
                      </strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      handleAcaoReservaRapida(
                        r.id,
                        'INICIAR_CHECKIN',
                        metodoSaldoCheckin
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyId === r.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" />
                    )}
                    Check-in
                  </button>
                </div>
              ))}

              {reservasAguardandoCheckin.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  Nenhuma reserva confirmada aguardando check-in.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {modalAtivo === 'CHECKOUT' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="hs-modal-box bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Realizar Check-out
                </h3>
                <p className="text-xs text-slate-500">
                  Selecione a estadia em andamento para liberar o quarto
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAtivo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-2xl">
              {reservasEmEstadia.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Quarto {r.quartoNumero} · {r.hospedeNome}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      #{r.codigoLocalizador} · Saída prevista{' '}
                      {formatSaidaCurta(r.checkOutISO)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() =>
                      handleAcaoReservaRapida(r.id, 'FINALIZAR_ESTADIA')
                    }
                    className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyId === r.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCheck className="w-3.5 h-3.5" />
                    )}
                    Finalizar
                  </button>
                </div>
              ))}

              {reservasEmEstadia.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  Nenhuma estadia ativa no momento.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {modalAtivo === 'QUARTO_FORM' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="hs-modal-box bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {quartoEditId
                    ? `Quarto ${numero} — Configuração`
                    : 'Cadastrar Nova Acomodação'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isAdmin
                    ? 'Ajuste número, categoria, tarifa da diária e disponibilidade.'
                    : 'Perfil Recepção: permitido atualizar o status operacional do quarto.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAtivo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarQuarto} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Número
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={!isAdmin}
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="101"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Capacidade
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    disabled={!isAdmin}
                    value={capacidade}
                    onChange={(e) => setCapacidade(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoria / Nome Comercial
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  disabled={!isAdmin}
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  placeholder="Quarto Casal"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tarifa da Diária (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    disabled={!isAdmin}
                    value={valorDiaria}
                    onChange={(e) => setValorDiaria(e.target.value)}
                    placeholder="289.00"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status físico
                  </label>
                  <select
                    value={statusQuarto}
                    onChange={(e) =>
                      setStatusQuarto(e.target.value as StatusQuarto)
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value="DISPONIVEL">Disponível</option>
                    <option value="OCUPADO">Ocupado</option>
                    <option value="RESERVADO">Reservado</option>
                    <option value="MANUTENCAO">Manutenção</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Foto da acomodação (opcional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  disabled={!isAdmin}
                  value={imagemUrl}
                  onChange={(e) => setImagemUrl(e.target.value)}
                  placeholder="/quarto-casal.jpg"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descrição ou observação de manutenção
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  disabled={!isAdmin}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex.: Ar-condicionado em revisão ou descrição da cama"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={busyId === 'saving-room' || (!isAdmin && !quartoEditId)}
                  style={{ backgroundColor: corSecundaria }}
                  className="flex-1 py-3 px-4 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {busyId === 'saving-room' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {quartoEditId ? 'Salvar alterações' : 'Cadastrar quarto'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalAtivo(null)}
                  className="px-4 py-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}