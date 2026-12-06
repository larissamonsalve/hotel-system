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
import { createReservaBalcaoSchema } from '@/schemas/admin.schema';

interface MapaQuartosSectionProps {
  slug: string;
  cargoUsuario: CargoFuncionario;
  data: DashboardOverviewData;
}

type FiltroStatus = 'TODOS' | StatusQuarto;
type ModalAtivo = 'WALKIN' | 'VOUCHER' | 'CHECKOUT' | 'QUARTO_FORM' | null;
type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';
type ErrosWalkInCampos = Partial<
  Record<'nome' | 'email' | 'whatsapp' | 'quartoId' | 'checkIn' | 'checkOut', string>
>;

const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{6})$/;
const ORDEM_ANDARES = ['1º andar', '2º andar', 'Último andar'];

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

function classificarAndarQuarto(
  numero: string,
  indexOrdenado: number,
  usarDistribuicaoPorPosicao: boolean
): string {
  if (usarDistribuicaoPorPosicao) {
    if (indexOrdenado < 2) return '1º andar';
    if (indexOrdenado < 10) return '2º andar';
    return 'Último andar';
  }

  const digitos = numero.replace(/\D/g, '');
  if (digitos.length >= 3) {
    const centena = Number(digitos.slice(0, digitos.length - 2));
    if (centena === 1) return '1º andar';
    if (centena === 2) return '2º andar';
    if (centena >= 3) return 'Último andar';
  }

  const valorNum = Number(digitos);
  if (valorNum >= 1 && valorNum <= 2) return '1º andar';
  if (valorNum >= 3 && valorNum <= 10) return '2º andar';
  return 'Último andar';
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
    topBar: '#dc2626',
    badgeBg: 'bg-red-50',
    badgeText: 'text-red-700',
    avatarBg: '#dc2626',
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
  const [erroQuartoForm, setErroQuartoForm] = useState<string | null>(null);

  const [walkInQuartoId, setWalkInQuartoId] = useState(data.quartos[0]?.id || '');
  const [walkInNome, setWalkInNome] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInWhats, setWalkInWhats] = useState('');
  const [walkInCheckIn, setWalkInCheckIn] = useState(hojeISO);
  const [walkInCheckOut, setWalkInCheckOut] = useState('');
  const [walkInMetodo, setWalkInMetodo] = useState<MetodoRecebimento>('PIX');
  const [errosWalkIn, setErrosWalkIn] = useState<ErrosWalkInCampos>({});
  const [erroWalkInGeral, setErroWalkInGeral] = useState<string | null>(null);

  const [buscaVoucher, setBuscaVoucher] = useState('');
  const [metodosPorReserva, setMetodosPorReserva] = useState<
    Record<string, MetodoRecebimento>
  >({});

  const quartosEnriquecidos = useMemo(() => {
    const ordenados = [...data.quartos].sort((a, b) =>
      a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
    );

    const possuiNumeracaoAntigaSeed =
      ordenados.length === 20 &&
      ordenados.some((q) => q.numero === '106') &&
      !ordenados.some((q) => q.numero === '206');

    return ordenados.map((q, idx) => {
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
        andar: classificarAndarQuarto(q.numero, idx, possuiNumeracaoAntigaSeed),
        statusEfetivo,
        reservaAtiva: reservaEmAndamento || null,
        reservaReservada: reservaChegadaHoje || null,
      };
    });
  }, [data.quartos, data.reservas, hojeISO]);

  const opcoesAndares = useMemo(() => {
    const contagemPorAndar = new Map<string, number>();
    for (const q of quartosEnriquecidos) {
      contagemPorAndar.set(q.andar, (contagemPorAndar.get(q.andar) || 0) + 1);
    }

    return ORDEM_ANDARES.filter((nome) => contagemPorAndar.has(nome)).map(
      (nome) => ({
        nome,
        qtd: contagemPorAndar.get(nome) || 0,
      })
    );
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
      const matchStatus =
        filtroStatus === 'TODOS' || q.statusEfetivo === filtroStatus;
      return matchAndar && matchStatus;
    });
  }, [filtroAndar, filtroStatus, quartosEnriquecidos]);

  const resumoWalkIn = useMemo(() => {
    if (!walkInCheckIn || !walkInCheckOut) return null;
    const inicio = new Date(`${walkInCheckIn}T12:00:00.000Z`);
    const fim = new Date(`${walkInCheckOut}T12:00:00.000Z`);
    const dias = Math.round(
      (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (dias <= 0 || dias > 60) return null;
    const quarto = quartosEnriquecidos.find((q) => q.id === walkInQuartoId);
    if (!quarto) return null;
    const total = Math.round(quarto.valorDiaria * dias * 100) / 100;
    return { dias, total };
  }, [quartosEnriquecidos, walkInCheckIn, walkInCheckOut, walkInQuartoId]);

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
    setErrosWalkIn({});
    setErroWalkInGeral(null);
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
    setErroQuartoForm(null);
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
    setErroQuartoForm(null);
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

  const handleLiberarQuartoFisico = async (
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
    setErroQuartoForm(null);

    if (isAdmin) {
      if (!numero.trim() || !tipo.trim()) {
        setErroQuartoForm('Preencha o número e a categoria da acomodação.');
        return;
      }
      const diariaNum = Number(valorDiaria);
      const capNum = Number(capacidade);
      if (!Number.isFinite(diariaNum) || diariaNum <= 0) {
        setErroQuartoForm('Informe um valor de diária maior que zero.');
        return;
      }
      if (!Number.isInteger(capNum) || capNum < 1 || capNum > 20) {
        setErroQuartoForm('A capacidade deve ser entre 1 e 20 hóspedes.');
        return;
      }
    }

    if (!isSafeImagePath(imagemUrl)) {
      setErroQuartoForm(
        'Informe um caminho local (/foto.jpg) ou URL segura (https://).'
      );
      return;
    }

    setBusyId('saving-room');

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
        setErroQuartoForm(json.error || 'Erro ao salvar dados do quarto.');
        return;
      }

      setModalAtivo(null);
      setFeedback({ tipo: 'ok', texto: 'Acomodação atualizada com sucesso.' });
      router.refresh();
    } catch {
      setErroQuartoForm('Erro de conexão ao salvar quarto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCriarWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroWalkInGeral(null);

    const payloadBruto = {
      nome: walkInNome,
      email: walkInEmail,
      whatsapp: walkInWhats,
      quartoId: walkInQuartoId,
      checkIn: walkInCheckIn,
      checkOut: walkInCheckOut,
      metodoPagamento: walkInMetodo,
      pagoIntegralNoAto: true,
    };

    const validacao = createReservaBalcaoSchema.safeParse(payloadBruto);
    if (!validacao.success) {
      const novosErros: ErrosWalkInCampos = {};
      for (const issue of validacao.error.issues) {
        const campo = issue.path[0] as keyof ErrosWalkInCampos | undefined;
        if (campo && !novosErros[campo]) {
          novosErros[campo] = issue.message;
        }
      }
      setErrosWalkIn(novosErros);
      setErroWalkInGeral(
        'Revise os campos destacados antes de confirmar a hospedagem.'
      );
      return;
    }

    if (validacao.data.checkIn < hojeISO) {
      setErrosWalkIn({
        checkIn: 'A data de entrada não pode ser anterior a hoje.',
      });
      setErroWalkInGeral('Verifique a data de entrada informada.');
      return;
    }

    const quartoSelecionado = quartosEnriquecidos.find(
      (q) => q.id === validacao.data.quartoId
    );
    if (quartoSelecionado?.statusEfetivo === 'MANUTENCAO') {
      setErrosWalkIn({
        quartoId: 'Este quarto está em manutenção e não pode receber hóspedes.',
      });
      setErroWalkInGeral('Escolha um quarto disponível.');
      return;
    }

    if (
      quartoSelecionado?.statusEfetivo === 'OCUPADO' &&
      validacao.data.checkIn <= hojeISO
    ) {
      setErrosWalkIn({
        quartoId: 'Este quarto já está ocupado hoje. Selecione outro quarto ou data.',
      });
      setErroWalkInGeral('Quarto ocupado na data selecionada.');
      return;
    }

    setErrosWalkIn({});
    setBusyId('saving-walkin');

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBruto),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        field?: keyof ErrosWalkInCampos;
        codigoLocalizador?: string;
      };

      if (!res.ok) {
        if (json.field) {
          setErrosWalkIn({ [json.field]: json.error || 'Valor inválido.' });
        }
        setErroWalkInGeral(json.error || 'Não foi possível registrar a reserva.');
        return;
      }

      setWalkInNome('');
      setWalkInEmail('');
      setWalkInWhats('');
      setWalkInCheckOut('');
      setErrosWalkIn({});
      setModalAtivo(null);
      setFeedback({
        tipo: 'ok',
        texto: `Reserva presencial #${json.codigoLocalizador || ''} registrada com sucesso.`,
      });
      router.refresh();
    } catch {
      setErroWalkInGeral('Erro de conexão ao registrar reserva.');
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

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
          Status dos quartos
        </h1>

        {isAdmin && (
          <button
            type="button"
            onClick={abrirModalNovoQuarto}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs transition-all hover:-translate-y-0.5 hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: corSecundaria }}
          >
            <Plus className="w-4 h-4" />
            Novo quarto
          </button>
        )}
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
                const corContadorAtivo =
                  aba.id === 'OCUPADO'
                    ? 'bg-red-50 text-red-700'
                    : aba.id === 'RESERVADO'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700';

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
                        ativo ? corContadorAtivo : 'bg-slate-200/90 text-slate-600'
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
                <option value="TODOS">
                  Todos os andares ({quartosEnriquecidos.length})
                </option>
                {opcoesAndares.map((item) => (
                  <option key={item.nome} value={item.nome}>
                    {item.nome} ({item.qtd} {item.qtd === 1 ? 'quarto' : 'quartos'})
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
                          Quarto · {q.andar}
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
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[11px] font-bold text-red-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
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
                            onClick={() => handleLiberarQuartoFisico(q)}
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
                            onClick={() => {
                              if (q.reservaReservada!.saldoPendente > 0) {
                                setBuscaVoucher(q.reservaReservada!.codigoLocalizador);
                                setModalAtivo('VOUCHER');
                              } else {
                                handleAcaoReservaRapida(
                                  q.reservaReservada!.id,
                                  'INICIAR_CHECKIN'
                                );
                              }
                            }}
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
                          onClick={() => handleLiberarQuartoFisico(q)}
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
                <div className="w-10 h-10 rounded-xl bg-red-50 text-red-700 flex items-center justify-center shrink-0">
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
              <span className="text-[11px] font-medium text-slate-400">Hoje</span>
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
                  Nova Reserva de Balcão
                </h3>
                <p className="text-xs text-slate-500">
                  Preencha os dados válidos do hóspede para registrar a estadia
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

            {erroWalkInGeral && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{erroWalkInGeral}</span>
              </div>
            )}

            <form onSubmit={handleCriarWalkIn} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quarto selecionado
                </label>
                <select
                  value={walkInQuartoId}
                  onChange={(e) => {
                    setWalkInQuartoId(e.target.value);
                    if (errosWalkIn.quartoId) {
                      setErrosWalkIn((prev) => ({ ...prev, quartoId: undefined }));
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 border rounded-xl text-sm bg-white outline-none ${
                    errosWalkIn.quartoId ? 'border-red-400' : 'border-slate-200'
                  }`}
                >
                  {quartosEnriquecidos.map((q) => (
                    <option
                      key={q.id}
                      value={q.id}
                      disabled={q.statusEfetivo === 'MANUTENCAO'}
                    >
                      Quarto {q.numero} ({q.andar}) — {q.tipo} ({formatBRL(q.valorDiaria)}/noite)
                      {q.statusEfetivo === 'MANUTENCAO'
                        ? ' [Manutenção]'
                        : q.statusEfetivo === 'OCUPADO'
                          ? ' [Ocupado hoje]'
                          : ''}
                    </option>
                  ))}
                </select>
                {errosWalkIn.quartoId && (
                  <p className="text-[11px] font-medium text-red-600 mt-1">
                    {errosWalkIn.quartoId}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome completo do hóspede
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={walkInNome}
                  onChange={(e) => {
                    setWalkInNome(e.target.value);
                    if (errosWalkIn.nome) {
                      setErrosWalkIn((prev) => ({ ...prev, nome: undefined }));
                    }
                  }}
                  placeholder="Ex.: João Silva"
                  className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                    errosWalkIn.nome
                      ? 'border-red-400 bg-red-50/30'
                      : 'border-slate-200 focus:border-slate-400'
                  }`}
                />
                {errosWalkIn.nome && (
                  <p className="text-[11px] font-medium text-red-600 mt-1">
                    {errosWalkIn.nome}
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
                    value={walkInEmail}
                    onChange={(e) => {
                      setWalkInEmail(e.target.value);
                      if (errosWalkIn.email) {
                        setErrosWalkIn((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="hospede@email.com"
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosWalkIn.email
                        ? 'border-red-400 bg-red-50/30'
                        : 'border-slate-200 focus:border-slate-400'
                    }`}
                  />
                  {errosWalkIn.email && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosWalkIn.email}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp com DDD
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={15}
                    value={walkInWhats}
                    onChange={(e) => {
                      setWalkInWhats(formatarTelefoneInput(e.target.value));
                      if (errosWalkIn.whatsapp) {
                        setErrosWalkIn((prev) => ({ ...prev, whatsapp: undefined }));
                      }
                    }}
                    placeholder="(92) 99999-9999"
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosWalkIn.whatsapp
                        ? 'border-red-400 bg-red-50/30'
                        : 'border-slate-200 focus:border-slate-400'
                    }`}
                  />
                  {errosWalkIn.whatsapp && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosWalkIn.whatsapp}
                    </p>
                  )}
                </div>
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
                    onChange={(e) => {
                      const novaEntrada = e.target.value;
                      setWalkInCheckIn(novaEntrada);
                      if (walkInCheckOut && walkInCheckOut <= novaEntrada) {
                        setWalkInCheckOut('');
                      }
                      if (errosWalkIn.checkIn) {
                        setErrosWalkIn((prev) => ({ ...prev, checkIn: undefined }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosWalkIn.checkIn ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {errosWalkIn.checkIn && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosWalkIn.checkIn}
                    </p>
                  )}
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
                    onChange={(e) => {
                      setWalkInCheckOut(e.target.value);
                      if (errosWalkIn.checkOut) {
                        setErrosWalkIn((prev) => ({ ...prev, checkOut: undefined }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none ${
                      errosWalkIn.checkOut ? 'border-red-400' : 'border-slate-200'
                    }`}
                  />
                  {errosWalkIn.checkOut && (
                    <p className="text-[11px] font-medium text-red-600 mt-1">
                      {errosWalkIn.checkOut}
                    </p>
                  )}
                </div>
              </div>

              {resumoWalkIn && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/70 flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-900">
                    Estadia de {resumoWalkIn.dias}{' '}
                    {resumoWalkIn.dias === 1 ? 'diária' : 'diárias'}
                  </span>
                  <strong className="font-bold text-emerald-800 text-sm">
                    {formatBRL(resumoWalkIn.total)}
                  </strong>
                </div>
              )}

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
                  Pesquise pelo código localizador, nome do hóspede ou número do quarto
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

            <div className="relative mb-4">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={buscaVoucher}
                onChange={(e) => setBuscaVoucher(e.target.value)}
                placeholder="Buscar por código (#HS...), hóspede ou quarto..."
                className="w-full pl-9 pr-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-slate-400"
              />
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-2xl">
              {reservasAguardandoCheckin.map((r) => {
                const possuiRestante = r.saldoPendente > 0;
                const metodoEscolhido = metodosPorReserva[r.id] || 'PIX';

                return (
                  <div
                    key={r.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        <span className="font-mono text-emerald-700">
                          #{r.codigoLocalizador}
                        </span>{' '}
                        · {r.hospedeNome}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Quarto {r.quartoNumero} ({r.quartoTipo})
                      </p>
                      {possuiRestante ? (
                        <p className="text-[11px] text-amber-700 font-semibold mt-1">
                          70% restante a cobrar na entrada: {formatBRL(r.saldoPendente)}
                        </p>
                      ) : (
                        <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                          Reserva 100% quitada
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {possuiRestante && (
                        <select
                          aria-label="Como o hóspede pagou os 70% restantes na recepção"
                          value={metodoEscolhido}
                          onChange={(e) =>
                            setMetodosPorReserva((prev) => ({
                              ...prev,
                              [r.id]: e.target.value as MetodoRecebimento,
                            }))
                          }
                          className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-700"
                        >
                          <option value="PIX">Pix</option>
                          <option value="CARTAO_CREDITO">Crédito</option>
                          <option value="CARTAO_DEBITO">Débito</option>
                          <option value="DINHEIRO">Dinheiro</option>
                        </select>
                      )}

                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handleAcaoReservaRapida(
                            r.id,
                            'INICIAR_CHECKIN',
                            metodoEscolhido
                          )
                        }
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {busyId === r.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LogIn className="w-3.5 h-3.5" />
                        )}
                        Check-in
                      </button>
                    </div>
                  </div>
                );
              })}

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
                    className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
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
                    ? 'Use 101–199 (1º andar), 201–299 (2º andar) ou 301+ (Último andar).'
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

            {erroQuartoForm && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{erroQuartoForm}</span>
              </div>
            )}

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