'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { StatusQuarto, StatusReserva } from '@prisma/client';
import {
  ArrowRight,
  Banknote,
  BedDouble,
  CalendarPlus,
  CreditCard,
  Loader2,
  Mail,
  Phone,
  QrCode,
  ShieldAlert,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import { createReservaBalcaoSchema } from '@/schemas/admin.schema';

type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';

type ErrosCamposBalcao = Partial<
  Record<'nome' | 'email' | 'whatsapp' | 'quartoId' | 'checkIn' | 'checkOut', string>
>;

interface ModalNovaReservaBalcaoProps {
  slug: string;
  corPrincipal: string;
  corSecundaria: string;
  quartos: DashboardOverviewData['quartos'];
  reservas: DashboardOverviewData['reservas'];
  quartoInicialId?: string;
  onClose: () => void;
  onSuccess: (codigoLocalizador: string) => void;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

const STATUS_BLOQUEIO_DATAS: StatusReserva[] = [
  StatusReserva.TAXA_RESERVA,
  StatusReserva.CONFIRMADA_BALCAO,
  StatusReserva.EM_ANDAMENTO,
];

const OPCOES_PAGAMENTO: Array<{
  id: MetodoRecebimento;
  titulo: string;
  subtitulo: string;
  icon: React.ElementType;
}> = [
  {
    id: 'PIX',
    titulo: 'Pix Presencial',
    subtitulo: ' Instantâneo',
    icon: QrCode,
  },
  {
    id: 'CARTAO_CREDITO',
    titulo: 'Crédito',
    subtitulo: 'Maquininha',
    icon: CreditCard,
  },
  {
    id: 'CARTAO_DEBITO',
    titulo: 'Débito',
    subtitulo: 'À vista',
    icon: Wallet,
  },
  {
    id: 'DINHEIRO',
    titulo: 'Dinheiro',
    subtitulo: 'Espécie',
    icon: Banknote,
  },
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

function adicionarDiasISO(dateISO: string, dias: number): string {
  const dt = new Date(`${dateISO}T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return dateISO;
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

function classificarAndarCurto(numero: string, idx: number, legado: boolean): string {
  if (legado) {
    if (idx < 2) return '1º andar';
    if (idx < 10) return '2º andar';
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

export default function ModalNovaReservaBalcao({
  slug,
  corPrincipal,
  corSecundaria,
  quartos,
  reservas,
  quartoInicialId,
  onClose,
  onSuccess,
}: ModalNovaReservaBalcaoProps) {
  const corPrimariaSegura = sanitizeHex(corPrincipal, '#1B2A41');
  const corSecundariaSegura = sanitizeHex(corSecundaria, '#8B1E32');
  const hojeISO = useMemo(() => getLocalTodayISO(), []);
  const amanhaISO = useMemo(() => adicionarDiasISO(hojeISO, 1), [hojeISO]);

  const quartosOrdenados = useMemo(
    () =>
      [...quartos].sort((a, b) =>
        a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
      ),
    [quartos]
  );

  const quartoPadraoId = useMemo(() => {
    if (
      quartoInicialId &&
      quartosOrdenados.some(
        (q) => q.id === quartoInicialId && q.status !== StatusQuarto.MANUTENCAO
      )
    ) {
      return quartoInicialId;
    }
    return (
      quartosOrdenados.find((q) => q.status === StatusQuarto.DISPONIVEL)?.id ||
      quartosOrdenados.find((q) => q.status !== StatusQuarto.MANUTENCAO)?.id ||
      quartosOrdenados[0]?.id ||
      ''
    );
  }, [quartoInicialId, quartosOrdenados]);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [quartoId, setQuartoId] = useState(quartoPadraoId);
  const [checkIn, setCheckIn] = useState(hojeISO);
  const [checkOut, setCheckOut] = useState(amanhaISO);
  const [pagoIntegralNoAto, setPagoIntegralNoAto] = useState(true);
  const [metodoPagamento, setMetodoPagamento] =
    useState<MetodoRecebimento>('PIX');

  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [errosCampos, setErrosCampos] = useState<ErrosCamposBalcao>({});
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !salvando) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, salvando]);

  const disponibilidadeQuartos = useMemo(() => {
    const possuiNumeracaoLegada =
      quartosOrdenados.length === 20 &&
      quartosOrdenados.some((q) => q.numero === '106') &&
      !quartosOrdenados.some((q) => q.numero === '206');

    const datasValidas = Boolean(checkIn && checkOut && checkOut > checkIn);

    return quartosOrdenados.map((q, idx) => {
      const andar = classificarAndarCurto(q.numero, idx, possuiNumeracaoLegada);

      if (q.status === StatusQuarto.MANUTENCAO) {
        return {
          quarto: q,
          andar,
          disponivel: false,
          etiqueta: 'Manutenção',
        };
      }

      const emEstadiaAgora = reservas.some(
        (r) => r.quartoId === q.id && r.status === StatusReserva.EM_ANDAMENTO
      );

      if ((q.status === StatusQuarto.OCUPADO || emEstadiaAgora) && checkIn <= hojeISO) {
        return {
          quarto: q,
          andar,
          disponivel: false,
          etiqueta: 'Ocupado hoje',
        };
      }

      if (datasValidas) {
        const conflito = reservas.find((r) => {
          if (r.quartoId !== q.id) return false;
          if (!STATUS_BLOQUEIO_DATAS.includes(r.status)) return false;
          const inicioExistente = r.checkInISO.slice(0, 10);
          const fimExistente = r.checkOutISO.slice(0, 10);
          return inicioExistente < checkOut && fimExistente > checkIn;
        });

        if (conflito) {
          return {
            quarto: q,
            andar,
            disponivel: false,
            etiqueta: `Reservado (#${conflito.codigoLocalizador})`,
          };
        }
      }

      return {
        quarto: q,
        andar,
        disponivel: true,
        etiqueta: 'Livre',
      };
    });
  }, [checkIn, checkOut, hojeISO, quartosOrdenados, reservas]);

  const infoQuartoSelecionado = useMemo(
    () =>
      disponibilidadeQuartos.find((item) => item.quarto.id === quartoId) ||
      disponibilidadeQuartos[0] ||
      null,
    [disponibilidadeQuartos, quartoId]
  );

  const resumoFinanceiro = useMemo(() => {
    if (!checkIn || !checkOut || !infoQuartoSelecionado) return null;
    const inicio = new Date(`${checkIn}T00:00:00.000Z`);
    const fim = new Date(`${checkOut}T00:00:00.000Z`);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
      return null;
    }

    const dias = Math.round(
      (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (dias <= 0 || dias > 60) return null;

    const diaria = infoQuartoSelecionado.quarto.valorDiaria;
    const total = Math.round(diaria * dias * 100) / 100;
    return { dias, diaria, total };
  }, [checkIn, checkOut, infoQuartoSelecionado]);

  const dispararErro = (
    mensagem: string,
    campos?: ErrosCamposBalcao
  ) => {
    if (campos) setErrosCampos(campos);
    setErroGeral(mensagem);
    setShakeKey((prev) => prev + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroGeral(null);

    const payloadBruto = {
      nome,
      email,
      whatsapp,
      quartoId,
      checkIn,
      checkOut,
      metodoPagamento,
      pagoIntegralNoAto,
    };

    const validacao = createReservaBalcaoSchema.safeParse(payloadBruto);
    if (!validacao.success) {
      const novosErros: ErrosCamposBalcao = {};
      for (const issue of validacao.error.issues) {
        const campo = issue.path[0] as keyof ErrosCamposBalcao | undefined;
        if (campo && !novosErros[campo]) {
          novosErros[campo] = issue.message;
        }
      }
      dispararErro(
        'Revise os campos destacados antes de confirmar a hospedagem.',
        novosErros
      );
      return;
    }

    if (validacao.data.checkIn < hojeISO) {
      dispararErro('A data de entrada não pode ser anterior a hoje.', {
        checkIn: 'Data anterior a hoje.',
      });
      return;
    }

    if (!infoQuartoSelecionado || !infoQuartoSelecionado.disponivel) {
      dispararErro(
        `O quarto ${infoQuartoSelecionado?.quarto.numero || ''} está indisponível para essas datas. Escolha outra acomodação ou período.`,
        { quartoId: 'Quarto indisponível para o período selecionado.' }
      );
      return;
    }

    setErrosCampos({});
    setSalvando(true);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBruto),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        field?: keyof ErrosCamposBalcao;
        codigoLocalizador?: string;
      };

      if (!res.ok) {
        dispararErro(
          json.error || 'Não foi possível registrar a reserva.',
          json.field ? { [json.field]: json.error || 'Valor inválido.' } : undefined
        );
        return;
      }

      onSuccess(json.codigoLocalizador || '');
    } catch {
      dispararErro('Erro de conexão com o servidor. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  };

  const minCheckOut = useMemo(
    () => adicionarDiasISO(checkIn || hojeISO, 1),
    [checkIn, hojeISO]
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
      className="hs-walkin-backdrop fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4"
    >
      <style>{`
        @keyframes hsWalkinBackdrop {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes hsWalkinSpring {
          0% { opacity: 0; transform: translateY(14px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsWalkinCardStagger {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes hsWalkinShake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        .hs-walkin-backdrop {
          animation: hsWalkinBackdrop 0.2s ease-out forwards;
        }
        .hs-walkin-modal {
          animation: hsWalkinSpring 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .hs-walkin-stagger {
          animation: hsWalkinCardStagger 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hs-walkin-shake {
          animation: hsWalkinShake 0.38s ease-in-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-walkin-backdrop, .hs-walkin-modal, .hs-walkin-stagger, .hs-walkin-shake {
            animation: none !important;
          }
        }
      `}</style>

      <div className="hs-walkin-modal w-full max-w-3xl">
        <div
          key={shakeKey}
          className={`bg-white rounded-[26px] w-full shadow-[0_28px_70px_-15px_rgba(15,23,42,0.48)] border border-slate-200/85 overflow-hidden max-h-[92dvh] flex flex-col ${
            erroGeral ? 'hs-walkin-shake' : ''
          }`}
        >
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-slate-50/60 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
                style={{
                  backgroundColor: `${corPrimariaSegura}14`,
                  color: corPrimariaSegura,
                }}
              >
                <CalendarPlus className="w-5 h-5" />
              </div>

              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  Nova Reserva de Balcão
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  Atendimento presencial · Contabilizada na Receita Presencial
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={salvando}
              onClick={onClose}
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
              <div className="md:col-span-7 flex flex-col justify-between space-y-3.5">
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Nome completo do hóspede
                    </label>
                    <div
                      className={`group flex items-center rounded-xl border px-3.5 py-2.5 transition-all duration-200 ${
                        errosCampos.nome
                          ? 'border-red-400 bg-red-50/30'
                          : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 focus-within:bg-white focus-within:border-slate-800 focus-within:ring-3 focus-within:ring-slate-900/5'
                      }`}
                    >
                      <User className="w-4 h-4 text-slate-400 mr-2.5 shrink-0 group-focus-within:text-slate-700 transition-colors" />
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={nome}
                        onChange={(e) => {
                          setNome(e.target.value);
                          setErroGeral(null);
                          if (errosCampos.nome) {
                            setErrosCampos((prev) => ({ ...prev, nome: undefined }));
                          }
                        }}
                        placeholder="Ex.: Maria Oliveira"
                        className="w-full bg-transparent text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                      />
                    </div>
                    {errosCampos.nome && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {errosCampos.nome}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        E-mail
                      </label>
                      <div
                        className={`group flex items-center rounded-xl border px-3 py-2.5 transition-all duration-200 ${
                          errosCampos.email
                            ? 'border-red-400 bg-red-50/30'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 focus-within:bg-white focus-within:border-slate-800 focus-within:ring-3 focus-within:ring-slate-900/5'
                        }`}
                      >
                        <Mail className="w-4 h-4 text-slate-400 mr-2 shrink-0 group-focus-within:text-slate-700 transition-colors" />
                        <input
                          type="email"
                          required
                          maxLength={120}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setErroGeral(null);
                            if (errosCampos.email) {
                              setErrosCampos((prev) => ({
                                ...prev,
                                email: undefined,
                              }));
                            }
                          }}
                          placeholder="hospede@email.com"
                          className="w-full bg-transparent text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                        />
                      </div>
                      {errosCampos.email && (
                        <p className="text-[11px] font-medium text-red-600 mt-1">
                          {errosCampos.email}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        WhatsApp com DDD
                      </label>
                      <div
                        className={`group flex items-center rounded-xl border px-3 py-2.5 transition-all duration-200 ${
                          errosCampos.whatsapp
                            ? 'border-red-400 bg-red-50/30'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 focus-within:bg-white focus-within:border-slate-800 focus-within:ring-3 focus-within:ring-slate-900/5'
                        }`}
                      >
                        <Phone className="w-4 h-4 text-slate-400 mr-2 shrink-0 group-focus-within:text-slate-700 transition-colors" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          required
                          maxLength={15}
                          value={whatsapp}
                          onChange={(e) => {
                            setWhatsapp(formatarTelefoneInput(e.target.value));
                            setErroGeral(null);
                            if (errosCampos.whatsapp) {
                              setErrosCampos((prev) => ({
                                ...prev,
                                whatsapp: undefined,
                              }));
                            }
                          }}
                          placeholder="(92) 99999-9999"
                          className="w-full bg-transparent text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                        />
                      </div>
                      {errosCampos.whatsapp && (
                        <p className="text-[11px] font-medium text-red-600 mt-1">
                          {errosCampos.whatsapp}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Check-in (Entrada)
                      </label>
                      <input
                        type="date"
                        required
                        min={hojeISO}
                        value={checkIn}
                        onChange={(e) => {
                          const novaEntrada = e.target.value;
                          setCheckIn(novaEntrada);
                          setErroGeral(null);
                          if (checkOut && checkOut <= novaEntrada) {
                            setCheckOut(adicionarDiasISO(novaEntrada, 1));
                          }
                          if (errosCampos.checkIn) {
                            setErrosCampos((prev) => ({
                              ...prev,
                              checkIn: undefined,
                            }));
                          }
                        }}
                        className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-medium outline-none transition-all ${
                          errosCampos.checkIn
                            ? 'border-red-400 bg-red-50/30'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 focus:bg-white focus:border-slate-800 focus:ring-3 focus:ring-slate-900/5'
                        }`}
                      />
                      {errosCampos.checkIn && (
                        <p className="text-[11px] font-medium text-red-600 mt-1">
                          {errosCampos.checkIn}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Check-out (Saída)
                      </label>
                      <input
                        type="date"
                        required
                        min={minCheckOut}
                        value={checkOut}
                        onChange={(e) => {
                          setCheckOut(e.target.value);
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
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 focus:bg-white focus:border-slate-800 focus:ring-3 focus:ring-slate-900/5'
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
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Acomodação
                      </label>
                      {infoQuartoSelecionado && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            infoQuartoSelecionado.disponivel
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {infoQuartoSelecionado.etiqueta}
                        </span>
                      )}
                    </div>

                    <div className="relative">
                      <BedDouble className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <select
                        value={quartoId}
                        onChange={(e) => {
                          setQuartoId(e.target.value);
                          setErroGeral(null);
                          if (errosCampos.quartoId) {
                            setErrosCampos((prev) => ({
                              ...prev,
                              quartoId: undefined,
                            }));
                          }
                        }}
                        className={`w-full pl-10 pr-3.5 py-2.5 border rounded-xl text-sm font-medium bg-white outline-none transition-all cursor-pointer ${
                          errosCampos.quartoId ||
                          (infoQuartoSelecionado &&
                            !infoQuartoSelecionado.disponivel)
                            ? 'border-red-400 bg-red-50/20'
                            : 'border-slate-200 hover:border-slate-300 focus:border-slate-800'
                        }`}
                      >
                        {disponibilidadeQuartos.map((item) => (
                          <option
                            key={item.quarto.id}
                            value={item.quarto.id}
                            disabled={
                              !item.disponivel && item.quarto.id !== quartoId
                            }
                          >
                            Quarto {item.quarto.numero} ({item.andar}) —{' '}
                            {item.quarto.tipo} (
                            {formatBRL(item.quarto.valorDiaria)}/noite) ·{' '}
                            {item.etiqueta}
                          </option>
                        ))}
                      </select>
                    </div>

                    {errosCampos.quartoId && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {errosCampos.quartoId}
                      </p>
                    )}
                  </div>
                </div>

                {erroGeral && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{erroGeral}</span>
                  </div>
                )}
              </div>

              <div className="md:col-span-5 rounded-2xl bg-slate-50/90 border border-slate-200/85 p-4 flex flex-col justify-between space-y-3.5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Resumo da estadia
                    </span>
                    {resumoFinanceiro && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700">
                        {resumoFinanceiro.dias}{' '}
                        {resumoFinanceiro.dias === 1 ? 'diária' : 'diárias'}
                      </span>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/75 p-3.5 space-y-2 text-xs shadow-2xs">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Quarto escolhido</span>
                      <strong className="font-bold text-slate-800">
                        {infoQuartoSelecionado
                          ? `${infoQuartoSelecionado.quarto.numero} · ${infoQuartoSelecionado.andar}`
                          : '—'}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between text-slate-500">
                      <span>Tarifa por noite</span>
                      <span className="font-semibold text-slate-700">
                        {infoQuartoSelecionado
                          ? formatBRL(infoQuartoSelecionado.quarto.valorDiaria)
                          : '—'}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        Valor total
                      </span>
                      <strong
                        className="text-lg font-extrabold tracking-tight"
                        style={{ color: corPrimariaSegura }}
                      >
                        {resumoFinanceiro
                          ? formatBRL(resumoFinanceiro.total)
                          : 'Selecione as datas'}
                      </strong>
                    </div>
                  </div>

                  <div
                    onClick={() => setPagoIntegralNoAto((prev) => !prev)}
                    className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                      pagoIntegralNoAto
                        ? 'bg-emerald-50/75 border-emerald-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {pagoIntegralNoAto
                          ? 'Receber pagamento no ato'
                          : 'Cobrar depois na recepção'}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {pagoIntegralNoAto
                          ? 'Lança imediatamente no caixa presencial'
                          : 'Bloqueia check-in/saída até quitar'}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={pagoIntegralNoAto}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPagoIntegralNoAto((prev) => !prev);
                      }}
                      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer"
                      style={{
                        backgroundColor: pagoIntegralNoAto
                          ? '#059669'
                          : '#d97706',
                      }}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                          pagoIntegralNoAto ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className={`transition-opacity duration-200 ${
                    pagoIntegralNoAto ? 'opacity-100' : 'opacity-55'
                  }`}
                >
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    {pagoIntegralNoAto
                      ? 'Método recebido na recepção'
                      : 'Método previsto'}
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    {OPCOES_PAGAMENTO.map((opcao, idx) => {
                      const Icon = opcao.icon;
                      const ativo = metodoPagamento === opcao.id;

                      return (
                        <button
                          key={opcao.id}
                          type="button"
                          style={{
                            animationDelay: `${idx * 35}ms`,
                            ...(ativo
                              ? {
                                  backgroundColor: corPrimariaSegura,
                                  borderColor: corPrimariaSegura,
                                }
                              : {}),
                          }}
                          onClick={() => setMetodoPagamento(opcao.id)}
                          className={`hs-walkin-stagger p-2.5 rounded-xl border text-left transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                            ativo
                              ? 'text-white shadow-xs -translate-y-0.5'
                              : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              ativo ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-tight truncate">
                              {opcao.titulo}
                            </p>
                            <p
                              className={`text-[10px] leading-tight truncate ${
                                ativo ? 'text-white/75' : 'text-slate-400'
                              }`}
                            >
                              {opcao.subtitulo}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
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
                disabled={
                  salvando ||
                  Boolean(
                    infoQuartoSelecionado && !infoQuartoSelecionado.disponivel
                  )
                }
                style={{ backgroundColor: corSecundariaSegura }}
                className="group relative overflow-hidden px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                <span
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                  aria-hidden="true"
                />
                {salvando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Registrando...</span>
                  </>
                ) : (
                  <>
                    <span>Confirmar Reserva Presencial</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}