'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCheck,
  CreditCard,
  Loader2,
  LogIn,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';

type ReservaItem = DashboardOverviewData['reservas'][number];
type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';
export type ModoQuitacaoReserva = 'CHECKIN' | 'CHECKOUT';

interface ModalQuitacaoCheckoutProps {
  slug: string;
  modo?: ModoQuitacaoReserva;
  corPrincipal?: string;
  corSecundaria: string;
  reserva: ReservaItem;
  onClose: () => void;
  onSuccess: () => void;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

function sanitizeHex(color: string | undefined, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

const OPCOES_METODO: Array<{
  id: MetodoRecebimento;
  titulo: string;
  subtitulo: string;
  icon: React.ElementType;
}> = [
  {
    id: 'PIX',
    titulo: 'Pix Presencial',
    subtitulo: 'Transferência imediata',
    icon: QrCode,
  },
  {
    id: 'CARTAO_CREDITO',
    titulo: 'Cartão de Crédito',
    subtitulo: 'Maquininha recepção',
    icon: CreditCard,
  },
  {
    id: 'CARTAO_DEBITO',
    titulo: 'Cartão de Débito',
    subtitulo: 'Débito à vista',
    icon: Wallet,
  },
  {
    id: 'DINHEIRO',
    titulo: 'Dinheiro',
    subtitulo: 'Espécie no caixa',
    icon: Banknote,
  },
];

export default function ModalQuitacaoCheckout({
  slug,
  modo = 'CHECKOUT',
  corPrincipal,
  corSecundaria,
  reserva,
  onClose,
  onSuccess,
}: ModalQuitacaoCheckoutProps) {
  const corPrimariaSegura = sanitizeHex(corPrincipal, '#1B2A41');
  const corSecundariaSegura = sanitizeHex(corSecundaria, '#8B1E32');
  const isCheckin = modo === 'CHECKIN';

  const [metodoSelecionado, setMetodoSelecionado] =
    useState<MetodoRecebimento>('PIX');
  const [confirmouRecebimento, setConfirmouRecebimento] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !salvando) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, salvando]);

  const saldoCalculado = Math.max(
    0,
    Math.round((reserva.valorTotal - reserva.valorPago) * 100) / 100
  );
  const valorExibido =
    reserva.saldoPendente > 0 ? reserva.saldoPendente : saldoCalculado;

  const acaoApi = isCheckin ? 'INICIAR_CHECKIN' : 'FINALIZAR_ESTADIA';

  const handleConfirmarPagamento = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    if (!confirmouRecebimento) {
      setErro(
        isCheckin
          ? 'Confirme o recebimento do saldo restante para liberar o check-in.'
          : 'Confirme o recebimento do saldo restante para liberar a saída.'
      );
      return;
    }

    setSalvando(true);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservaId: reserva.id,
          acao: acaoApi,
          metodoSaldo: metodoSelecionado,
          confirmarQuitacaoSaldo: true,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErro(
          json.error || 'Não foi possível registrar o pagamento na recepção.'
        );
        return;
      }

      onSuccess();
    } catch {
      setErro('Erro de conexão com o servidor.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
      className="hs-quitacao-backdrop fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4"
    >
      <style>{`
        @keyframes hsQuitacaoBackdropIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes hsQuitacaoSpringIn {
          0% { opacity: 0; transform: translateY(14px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsMetodoCardIn {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .hs-quitacao-backdrop {
          animation: hsQuitacaoBackdropIn 0.2s ease-out forwards;
        }
        .hs-quitacao-modal {
          animation: hsQuitacaoSpringIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .hs-metodo-item {
          animation: hsMetodoCardIn 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-quitacao-backdrop, .hs-quitacao-modal, .hs-metodo-item {
            animation: none !important;
          }
        }
      `}</style>

      <div className="hs-quitacao-modal bg-white rounded-[26px] max-w-2xl w-full shadow-[0_28px_70px_-15px_rgba(15,23,42,0.48)] border border-slate-200/85 overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-slate-50/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
              style={{
                backgroundColor: isCheckin
                  ? `${corPrimariaSegura}14`
                  : '#fef3c7',
                color: isCheckin ? corPrimariaSegura : '#b45309',
              }}
            >
              {isCheckin ? (
                <LogIn className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  {isCheckin
                    ? 'Quitação para Check-in'
                    : 'Quitação para Check-out'}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white font-mono">
                  #{reserva.codigoLocalizador}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {reserva.hospedeNome} · Quarto{' '}
                <strong className="text-slate-700">{reserva.quartoNumero}</strong> (
                {reserva.quartoTipo})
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
          onSubmit={handleConfirmarPagamento}
          className="flex flex-col flex-1 overflow-y-auto"
        >
          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            <div className="md:col-span-5 rounded-2xl bg-slate-50/90 border border-slate-200/85 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-bold text-amber-800">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600" />
                  </span>
                  {isCheckin
                    ? 'Entrada retida · Saldo pendente'
                    : 'Saída retida · Saldo em aberto'}
                </div>

                <div className="bg-white rounded-xl border border-slate-200/75 p-3.5 space-y-2 text-xs shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Total da estadia</span>
                    <span className="font-semibold text-slate-800">
                      {formatBRL(reserva.valorTotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-emerald-700">
                    <span>Já pago</span>
                    <span className="font-semibold">
                      {formatBRL(reserva.valorPago)}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-baseline justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Receber agora
                    </span>
                    <strong
                      className={`text-lg font-extrabold tracking-tight ${
                        isCheckin ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatBRL(valorExibido)}
                    </strong>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-snug flex items-start gap-1.5">
                <ShieldCheck
                  className="w-3.5 h-3.5 shrink-0 mt-0.5"
                  style={{ color: corPrimariaSegura }}
                />
                <span>
                  Valor contabilizado automaticamente no caixa presencial desta
                  unidade.
                </span>
              </p>
            </div>

            <div className="md:col-span-7 flex flex-col justify-between space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Forma de pagamento recebida na recepção
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  {OPCOES_METODO.map((opcao, idx) => {
                    const Icon = opcao.icon;
                    const selecionado = metodoSelecionado === opcao.id;

                    return (
                      <button
                        key={opcao.id}
                        type="button"
                        style={{
                          animationDelay: `${idx * 35}ms`,
                          ...(selecionado
                            ? {
                                backgroundColor: corPrimariaSegura,
                                borderColor: corPrimariaSegura,
                              }
                            : {}),
                        }}
                        onClick={() => setMetodoSelecionado(opcao.id)}
                        className={`hs-metodo-item p-3 rounded-xl border text-left transition-all duration-200 flex items-start gap-2.5 cursor-pointer ${
                          selecionado
                            ? 'text-white shadow-sm -translate-y-0.5'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-800'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mt-0.5 shrink-0 transition-transform ${
                            selecionado
                              ? 'text-white scale-110'
                              : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {opcao.titulo}
                          </p>
                          <p
                            className={`text-[10px] truncate ${
                              selecionado ? 'text-white/75' : 'text-slate-400'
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

              <div className="space-y-2.5">
                <div
                  onClick={() => {
                    setConfirmouRecebimento((prev) => !prev);
                    if (erro) setErro(null);
                  }}
                  className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all duration-200 cursor-pointer select-none ${
                    confirmouRecebimento
                      ? 'bg-emerald-50/75 border-emerald-300 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Confirmo o recebimento de {formatBRL(valorExibido)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {isCheckin
                        ? `Libera a entrada e ocupa o quarto ${reserva.quartoNumero}`
                        : `Finaliza a estadia e libera o quarto ${reserva.quartoNumero}`}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={confirmouRecebimento}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmouRecebimento((prev) => !prev);
                      if (erro) setErro(null);
                    }}
                    className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer"
                    style={{
                      backgroundColor: confirmouRecebimento
                        ? '#059669'
                        : '#cbd5e1',
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                        confirmouRecebimento
                          ? 'translate-x-4'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {erro && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{erro}</span>
                  </div>
                )}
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
              disabled={salvando || !confirmouRecebimento}
              style={{
                backgroundColor: confirmouRecebimento
                  ? '#059669'
                  : corSecundariaSegura,
              }}
              className="group relative overflow-hidden px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              <span
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                aria-hidden="true"
              />
              {salvando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processando...</span>
                </>
              ) : (
                <>
                  <CheckCheck className="w-4 h-4" />
                  <span>
                    {isCheckin
                      ? 'Receber e iniciar Check-in'
                      : 'Receber e concluir Saída'}
                  </span>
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