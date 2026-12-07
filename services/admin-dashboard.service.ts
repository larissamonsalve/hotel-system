import {
  CargoFuncionario,
  MetodoPagamento,
  OrigemReserva,
  StatusQuarto,
  StatusReserva,
  TipoPagamento,
} from '@prisma/client';
import prisma from '@/lib/prisma';

export interface PontoOcupacao {
  label: string;
  sublabel: string;
  percentual: number;
}

export interface ResumoMetodoPagamento {
  total: number;
  online: number;
  presencial: number;
  quantidade: number;
}

export interface DashboardOverviewData {
  hotel: {
    id: string;
    slug: string;
    nome: string;
    cnpj: string;
    telefone: string | null;
    endereco: string | null;
    logoUrl: string | null;
    corPrincipal: string;
    corSecundaria: string;
    politicaCancelamento: string | null;
  };
  kpis: {
    taxaOcupacao: number;
    deltaOcupacao: number;
    faturamentoMes: number;
    deltaFaturamento: number;
    novosLeadsMes: number;
    deltaLeads: number;
    reservasConfirmadasMes: number;
    deltaReservas: number;
  };
  ocupacaoSemanal: {
    mediaSemanal: number;
    dias: Array<{ diaSemana: string; dataCurta: string; percentual: number }>;
  };
  ocupacaoPeriodos: {
    semana: {
      media: number;
      pontos: PontoOcupacao[];
    };
    mes: {
      media: number;
      pontos: PontoOcupacao[];
    };
    trimestre: {
      media: number;
      pontos: PontoOcupacao[];
    };
  };
  movimentoHoje: {
    checkInsHoje: number;
    checkOutsHoje: number;
    quartosOcupados: number;
    totalQuartos: number;
    quartosDisponiveis: number;
  };
  funil: {
    totalLeads: number;
    leadsEmailValidado: number;
    leadsComReservaIniciada: number;
    leadsConvertidos: number;
    leadsSemReserva: number;
    leadsValidadosSemReserva: number;
    abandonosPreOtp: number;
    abandonosCheckout: number;
    taxaConversaoGlobal: number;
    taxaAbandonoGlobal: number;
    totalOportunidades: number;
    identificacoesConfirmadas: number;
    reservasIniciadas: number;
    vendasConfirmadas: number;
    vendasOnline: number;
    vendasPresenciais: number;
    reservasPendentes: number;
    reservasCanceladas: number;
    naoConcluidas: number;
    valorTotalVendas: number;
    totalDiariasConfirmadas: number;
    ticketMedioReserva: number;
    diariaMedia: number;
    mediaDiariasPorReserva: number;
  };
  conciliacao: {
    receitaTotalAprovada: number;
    receitaDigitalSinais: number;
    receitaDigitalPix: number;
    receitaDigitalCartao: number;
    receitaPresencialTotal: number;
    receitaPresencialBalcaoSaldos: number;
    receitaConsumosExtras: number;
    previsaoSaldoCheckin70: number;
    totaisPorMetodo: {
      PIX: ResumoMetodoPagamento;
      CARTAO_CREDITO: ResumoMetodoPagamento;
      CARTAO_DEBITO: ResumoMetodoPagamento;
      DINHEIRO: ResumoMetodoPagamento;
    };
    totalConfirmadoPorMetodo: number;
    outrosSemMetodoRegistrado: number;
    ultimosPagamentos: Array<{
      id: string;
      codigoReserva: string;
      hospedeNome: string;
      valor: number;
      tipo: TipoPagamento;
      metodo: MetodoPagamento;
      canal: 'DIGITAL' | 'PRESENCIAL';
      criadoEmISO: string;
    }>;
  };
  reservas: Array<{
    id: string;
    leadId: string;
    qtdHospedesFicha: number;
    codigoLocalizador: string;
    origem: OrigemReserva;
    status: StatusReserva;
    hospedeNome: string;
    hospedeEmail: string;
    hospedeWhatsapp: string;
    quartoId: string;
    quartoNumero: string;
    quartoTipo: string;
    checkInISO: string;
    checkOutISO: string;
    valorTotal: number;
    valorPago: number;
    saldoPendente: number;
    criadoEmISO: string;
  }>;
  leads: Array<{
    id: string;
    nome: string;
    email: string;
    whatsapp: string;
    emailValidado: boolean;
    totalReservas: number;
    possuiReservaConfirmada: boolean;
    etapaFunil: 'CONVERTIDO' | 'ABANDONO_PAGAMENTO' | 'EMAIL_VERIFICADO' | 'LEAD_SEM_OTP';
    criadoEmISO: string;
  }>;
  quartos: Array<{
    id: string;
    numero: string;
    tipo: string;
    capacidade: number;
    valorDiaria: number;
    status: StatusQuarto;
    descricao: string | null;
    imagemUrl: string | null;
  }>;
  funcionarios: Array<{
    id: string;
    nome: string;
    usuario: string;
    email: string | null;
    cargo: CargoFuncionario;
    ativo: boolean;
    criadoEmISO: string;
  }>;
}

const HOTEL_TIMEZONE = 'America/Manaus';

const STATUS_CONFIRMADOS: StatusReserva[] = [
  StatusReserva.TAXA_RESERVA,
  StatusReserva.CONFIRMADA_BALCAO,
  StatusReserva.EM_ANDAMENTO,
  StatusReserva.FINALIZADA,
];

function calcDeltaPercent(atual: number, anterior: number): number {
  if (anterior <= 0) return atual > 0 ? 100 : 0;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

function toHotelDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function toPlannedDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function calcularDiariasPlanejadas(checkIn: Date, checkOut: Date): number {
  const inicio = new Date(`${toPlannedDateKey(checkIn)}T00:00:00.000Z`).getTime();
  const fim = new Date(`${toPlannedDateKey(checkOut)}T00:00:00.000Z`).getTime();
  return Math.max(1, Math.round((fim - inicio) / (1000 * 60 * 60 * 24)));
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function formatShortDDMM(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  return `${day}/${month}`;
}

function getMonthPrefix(year: number, monthIndexZero: number): string {
  const d = new Date(Date.UTC(year, monthIndexZero, 1, 12, 0, 0));
  return d.toISOString().slice(0, 7);
}

function getDaysInMonth(year: number, monthIndexZero: number): number {
  return new Date(Date.UTC(year, monthIndexZero + 1, 0)).getUTCDate();
}

interface ReservaOcupacaoRef {
  quartoId: string;
  status: StatusReserva;
  inPrevKey: string;
  outPrevKey: string;
  inRealKey: string | null;
  outRealKey: string | null;
}

function contarQuartosOcupadosNoDia(
  dayKey: string,
  hojeKey: string,
  quartosOcupadosAgoraIds: Set<string>,
  reservasConfirmadas: ReservaOcupacaoRef[]
): number {
  const ocupados = new Set<string>();

  if (dayKey === hojeKey) {
    quartosOcupadosAgoraIds.forEach((id) => ocupados.add(id));
  }

  for (const r of reservasConfirmadas) {
    if (r.status === StatusReserva.EM_ANDAMENTO) {
      const startAtivo =
        r.inRealKey && r.inRealKey < r.inPrevKey
          ? r.inRealKey
          : r.inRealKey || r.inPrevKey;
      const endAtivo =
        r.outPrevKey > hojeKey ? r.outPrevKey : addDaysToKey(hojeKey, 1);
      if (dayKey >= startAtivo && dayKey < endAtivo) {
        ocupados.add(r.quartoId);
        continue;
      }
    }

    if (r.status === StatusReserva.FINALIZADA && r.inRealKey && r.outRealKey) {
      if (r.inRealKey === r.outRealKey) {
        if (dayKey === r.inRealKey && dayKey !== hojeKey) {
          ocupados.add(r.quartoId);
        }
        continue;
      }
      if (dayKey >= r.inRealKey && dayKey < r.outRealKey) {
        ocupados.add(r.quartoId);
        continue;
      }
    }

    if (dayKey >= r.inPrevKey && dayKey < r.outPrevKey) {
      if (
        r.status === StatusReserva.FINALIZADA &&
        r.outRealKey &&
        dayKey >= r.outRealKey
      ) {
        continue;
      }
      ocupados.add(r.quartoId);
    }
  }

  return ocupados.size;
}

export class AdminDashboardService {
  async obterDadosCompletos(
    slug: string,
    cargoSolicitante: CargoFuncionario
  ): Promise<DashboardOverviewData | null> {
    const hotel = await prisma.hotel.findUnique({
      where: { slug, ativo: true },
    });

    if (!hotel) return null;

    const agora = new Date();
    const hojeKey = toHotelDateKey(agora);
    const [anoAtualStr, mesAtualStr] = hojeKey.split('-');
    const anoAtual = Number(anoAtualStr);
    const mesIndexAtual = Number(mesAtualStr) - 1;

    const mesAtualPrefix = getMonthPrefix(anoAtual, mesIndexAtual);
    const mesAnteriorPrefix = getMonthPrefix(anoAtual, mesIndexAtual - 1);

    const [quartos, reservas, leads, pagamentosAprovados, consumos, funcionarios] =
      await Promise.all([
        prisma.quarto.findMany({
          where: { hotelId: hotel.id },
          orderBy: { numero: 'asc' },
        }),
        prisma.reserva.findMany({
          where: { hotelId: hotel.id },
          include: {
            lead: true,
            quarto: true,
            _count: {
              select: { hospedesFnrh: true },
            },
          },
          orderBy: { criadoEm: 'desc' },
        }),
        prisma.lead.findMany({
          where: { hotelId: hotel.id },
          include: {
            reservas: {
              select: { id: true, status: true },
            },
          },
          orderBy: { criadoEm: 'desc' },
        }),
        prisma.pagamento.findMany({
          where: {
            hotelId: hotel.id,
            status: 'APROVADO',
            reserva: {
              status: { not: StatusReserva.CANCELADA },
            },
          },
          include: {
            reserva: {
              select: {
                id: true,
                status: true,
                codigoLocalizador: true,
                origem: true,
                hospedeNome: true,
                lead: { select: { nome: true } },
              },
            },
          },
          orderBy: { criadoEm: 'desc' },
        }),
        prisma.consumo.findMany({
          where: {
            hotelId: hotel.id,
            reserva: {
              status: { not: StatusReserva.CANCELADA },
            },
          },
        }),
        cargoSolicitante === CargoFuncionario.ADMIN
          ? prisma.funcionario.findMany({
              where: { hotelId: hotel.id },
              select: {
                id: true,
                nome: true,
                usuario: true,
                email: true,
                cargo: true,
                ativo: true,
                criadoEm: true,
              },
              orderBy: { criadoEm: 'asc' },
            })
          : Promise.resolve([]),
      ]);

    const totalQuartos = quartos.length;

    const reservasOcupacao: ReservaOcupacaoRef[] = reservas
      .filter((r) => STATUS_CONFIRMADOS.includes(r.status))
      .map((r) => ({
        quartoId: r.quartoId,
        status: r.status,
        inPrevKey: toPlannedDateKey(r.checkInPrevisto),
        outPrevKey: toPlannedDateKey(r.checkOutPrevisto),
        inRealKey: r.checkInReal ? toHotelDateKey(r.checkInReal) : null,
        outRealKey: r.checkOutReal ? toHotelDateKey(r.checkOutReal) : null,
      }));

    const quartosOcupadosAgoraIds = new Set<string>();

    reservasOcupacao.forEach((r) => {
      if (r.status === StatusReserva.EM_ANDAMENTO) {
        quartosOcupadosAgoraIds.add(r.quartoId);
        return;
      }

      if (
        (r.status === StatusReserva.TAXA_RESERVA ||
          r.status === StatusReserva.CONFIRMADA_BALCAO) &&
        r.inPrevKey <= hojeKey &&
        r.outPrevKey > hojeKey
      ) {
        quartosOcupadosAgoraIds.add(r.quartoId);
      }
    });

    quartos.forEach((q) => {
      if (q.status === StatusQuarto.OCUPADO || q.status === StatusQuarto.RESERVADO) {
        quartosOcupadosAgoraIds.add(q.id);
      }
    });

    const quartosOcupadosHoje = Math.min(totalQuartos, quartosOcupadosAgoraIds.size);
    const quartosManutencao = quartos.filter(
      (q) => q.status === StatusQuarto.MANUTENCAO && !quartosOcupadosAgoraIds.has(q.id)
    ).length;
    const quartosDisponiveis = Math.max(
      0,
      totalQuartos - quartosOcupadosHoje - quartosManutencao
    );
    const taxaOcupacao =
      totalQuartos > 0 ? roundOneDecimal((quartosOcupadosHoje / totalQuartos) * 100) : 0;

    const nomesDias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const pontosSemana: PontoOcupacao[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const dayKey = addDaysToKey(hojeKey, -offset);
      const dtNoon = new Date(`${dayKey}T12:00:00.000Z`);
      const qtdOcupados =
        offset === 0
          ? quartosOcupadosHoje
          : Math.min(
              totalQuartos,
              contarQuartosOcupadosNoDia(
                dayKey,
                hojeKey,
                quartosOcupadosAgoraIds,
                reservasOcupacao
              )
            );

      const perc =
        totalQuartos > 0
          ? Math.min(100, roundOneDecimal((qtdOcupados / totalQuartos) * 100))
          : 0;

      pontosSemana.push({
        label: nomesDias[dtNoon.getUTCDay()],
        sublabel: formatShortDDMM(dayKey),
        percentual: perc,
      });
    }

    const mediaSemanal =
      pontosSemana.length > 0
        ? roundOneDecimal(
            pontosSemana.reduce((acc, d) => acc + d.percentual, 0) / pontosSemana.length
          )
        : 0;

    const pontosMes: PontoOcupacao[] = [];
    for (let w = 3; w >= 0; w--) {
      const startOffset = w * 7 + 6;
      const endOffset = w * 7;
      const startKey = addDaysToKey(hojeKey, -startOffset);
      const endKey = addDaysToKey(hojeKey, -endOffset);

      let quartosDiaAcumulados = 0;
      for (let d = startOffset; d >= endOffset; d--) {
        const currentKey = addDaysToKey(hojeKey, -d);
        quartosDiaAcumulados +=
          d === 0
            ? quartosOcupadosHoje
            : Math.min(
                totalQuartos,
                contarQuartosOcupadosNoDia(
                  currentKey,
                  hojeKey,
                  quartosOcupadosAgoraIds,
                  reservasOcupacao
                )
              );
      }

      const capacidadeJanela = totalQuartos * 7;
      const rawPerc =
        capacidadeJanela > 0 ? (quartosDiaAcumulados / capacidadeJanela) * 100 : 0;
      const perc =
        quartosDiaAcumulados > 0
          ? Math.min(100, Math.max(0.1, roundOneDecimal(rawPerc)))
          : 0;

      pontosMes.push({
        label: `Semana ${4 - w}`,
        sublabel: `${formatShortDDMM(startKey)}–${formatShortDDMM(endKey)}`,
        percentual: perc,
      });
    }

    const mediaMensal =
      pontosMes.length > 0
        ? roundOneDecimal(
            pontosMes.reduce((acc, p) => acc + p.percentual, 0) / pontosMes.length
          )
        : 0;

    const pontosTrimestre: PontoOcupacao[] = [];
    for (let m = 2; m >= 0; m--) {
      const refDate = new Date(Date.UTC(anoAtual, mesIndexAtual - m, 1, 12, 0, 0));
      const rYear = refDate.getUTCFullYear();
      const rMonthIdx = refDate.getUTCMonth();
      const totalDiasMes = getDaysInMonth(rYear, rMonthIdx);
      const prefix = getMonthPrefix(rYear, rMonthIdx);

      let quartosDiaMes = 0;
      for (let dia = 1; dia <= totalDiasMes; dia++) {
        const dKey = `${prefix}-${String(dia).padStart(2, '0')}`;
        quartosDiaMes +=
          dKey === hojeKey
            ? quartosOcupadosHoje
            : Math.min(
                totalQuartos,
                contarQuartosOcupadosNoDia(
                  dKey,
                  hojeKey,
                  quartosOcupadosAgoraIds,
                  reservasOcupacao
                )
              );
      }

      const capacidadeMes = totalQuartos * totalDiasMes;
      const rawPerc = capacidadeMes > 0 ? (quartosDiaMes / capacidadeMes) * 100 : 0;
      const perc =
        quartosDiaMes > 0 ? Math.min(100, Math.max(0.1, roundOneDecimal(rawPerc))) : 0;

      const nomeMesCurto = new Intl.DateTimeFormat('pt-BR', {
        month: 'short',
        timeZone: 'UTC',
      })
        .format(refDate)
        .replace('.', '');

      pontosTrimestre.push({
        label: nomeMesCurto.charAt(0).toUpperCase() + nomeMesCurto.slice(1),
        sublabel: `${String(rMonthIdx + 1).padStart(2, '0')}/${String(rYear).slice(-2)}`,
        percentual: perc,
      });
    }

    const mediaTrimestral =
      pontosTrimestre.length > 0
        ? roundOneDecimal(
            pontosTrimestre.reduce((acc, p) => acc + p.percentual, 0) /
              pontosTrimestre.length
          )
        : 0;

    const checkInsHojeIds = new Set<string>();
    const checkOutsHojeIds = new Set<string>();

    reservas.forEach((r) => {
      if (r.status === StatusReserva.CANCELADA) return;

      const inRealHoje = r.checkInReal
        ? toHotelDateKey(r.checkInReal) === hojeKey
        : false;
      const outRealHoje = r.checkOutReal
        ? toHotelDateKey(r.checkOutReal) === hojeKey
        : false;

      const inPrevHoje =
        STATUS_CONFIRMADOS.includes(r.status) &&
        toPlannedDateKey(r.checkInPrevisto) === hojeKey;
      const outPrevHoje =
        STATUS_CONFIRMADOS.includes(r.status) &&
        toPlannedDateKey(r.checkOutPrevisto) === hojeKey;

      if (inRealHoje || inPrevHoje) {
        checkInsHojeIds.add(r.id);
      }

      if (outRealHoje || outPrevHoje) {
        checkOutsHojeIds.add(r.id);
      }
    });

    const checkInsHoje = checkInsHojeIds.size;
    const checkOutsHoje = checkOutsHojeIds.size;

    let receitaDigitalSinais = 0;
    let receitaDigitalPix = 0;
    let receitaDigitalCartao = 0;
    let receitaPresencialBalcaoSaldos = 0;
    let pagamentosConsumoExtra = 0;

    let faturamentoMes = 0;
    let faturamentoMesAnterior = 0;

    const totaisPorMetodo: Record<MetodoPagamento, ResumoMetodoPagamento> = {
      PIX: { total: 0, online: 0, presencial: 0, quantidade: 0 },
      CARTAO_CREDITO: { total: 0, online: 0, presencial: 0, quantidade: 0 },
      CARTAO_DEBITO: { total: 0, online: 0, presencial: 0, quantidade: 0 },
      DINHEIRO: { total: 0, online: 0, presencial: 0, quantidade: 0 },
    };

    // Soma apenas pagamentos de diárias/taxa de reserva para reconciliar com reserva.valorPago
    const somaPagamentosHospedagemPorReserva = new Map<string, number>();

    pagamentosAprovados.forEach((p) => {
      const val = Number(p.valor);
      const mesPagamento = toHotelDateKey(p.criadoEm).slice(0, 7);

      if (p.tipo !== TipoPagamento.CONSUMO_EXTRA) {
        somaPagamentosHospedagemPorReserva.set(
          p.reservaId,
          roundCurrency((somaPagamentosHospedagemPorReserva.get(p.reservaId) || 0) + val)
        );
      }

      if (mesPagamento === mesAtualPrefix) {
        faturamentoMes += val;
      } else if (mesPagamento === mesAnteriorPrefix) {
        faturamentoMesAnterior += val;
      }

      const isDigital =
        p.reserva.origem === OrigemReserva.ONLINE && p.tipo === TipoPagamento.SINAL_30;

      const bucket = totaisPorMetodo[p.metodo];
      if (bucket) {
        bucket.total += val;
        bucket.quantidade += 1;
        if (isDigital) {
          bucket.online += val;
        } else {
          bucket.presencial += val;
        }
      }

      if (isDigital) {
        receitaDigitalSinais += val;
        if (p.metodo === MetodoPagamento.PIX) {
          receitaDigitalPix += val;
        } else {
          receitaDigitalCartao += val;
        }
      } else if (p.tipo === TipoPagamento.CONSUMO_EXTRA) {
        pagamentosConsumoExtra += val;
      } else {
        receitaPresencialBalcaoSaldos += val;
      }
    });

    reservas.forEach((r) => {
      if (!STATUS_CONFIRMADOS.includes(r.status)) return;

      const pagoReserva = Number(r.valorPago);
      const pagoNosRegistros = somaPagamentosHospedagemPorReserva.get(r.id) || 0;
      const diferencaNaoRegistrada = roundCurrency(pagoReserva - pagoNosRegistros);

      if (diferencaNaoRegistrada >= 0.01) {
        const mesCriacao = toHotelDateKey(r.criadoEm).slice(0, 7);
        if (mesCriacao === mesAtualPrefix) {
          faturamentoMes += diferencaNaoRegistrada;
        } else if (mesCriacao === mesAnteriorPrefix) {
          faturamentoMesAnterior += diferencaNaoRegistrada;
        }

        if (
          r.origem === OrigemReserva.ONLINE &&
          r.status === StatusReserva.TAXA_RESERVA
        ) {
          receitaDigitalSinais += diferencaNaoRegistrada;
          receitaDigitalPix += diferencaNaoRegistrada;
        } else {
          receitaPresencialBalcaoSaldos += diferencaNaoRegistrada;
        }
      }
    });

    const totalConsumosLancados = consumos.reduce(
      (acc, c) => acc + Number(c.valorTotal),
      0
    );
    const consumosNaoPagosDireto = Math.max(
      0,
      totalConsumosLancados - pagamentosConsumoExtra
    );

    if (consumosNaoPagosDireto > 0) {
      consumos.forEach((c) => {
        const mesConsumo = toHotelDateKey(c.criadoEm).slice(0, 7);
        const valConsumo = Number(c.valorTotal);
        if (mesConsumo === mesAtualPrefix) {
          faturamentoMes += valConsumo;
        } else if (mesConsumo === mesAnteriorPrefix) {
          faturamentoMesAnterior += valConsumo;
        }
      });
      if (pagamentosConsumoExtra > 0) {
        pagamentosAprovados
          .filter((p) => p.tipo === TipoPagamento.CONSUMO_EXTRA)
          .forEach((p) => {
            const mesPag = toHotelDateKey(p.criadoEm).slice(0, 7);
            const valPag = Number(p.valor);
            if (mesPag === mesAtualPrefix) {
              faturamentoMes -= valPag;
            } else if (mesPag === mesAnteriorPrefix) {
              faturamentoMesAnterior -= valPag;
            }
          });
      }
    }

    faturamentoMes = roundCurrency(Math.max(0, faturamentoMes));
    faturamentoMesAnterior = roundCurrency(Math.max(0, faturamentoMesAnterior));

    (Object.keys(totaisPorMetodo) as MetodoPagamento[]).forEach((key) => {
      totaisPorMetodo[key].total = roundCurrency(totaisPorMetodo[key].total);
      totaisPorMetodo[key].online = roundCurrency(totaisPorMetodo[key].online);
      totaisPorMetodo[key].presencial = roundCurrency(totaisPorMetodo[key].presencial);
    });

    const receitaConsumosExtras = roundCurrency(
      Math.max(pagamentosConsumoExtra, totalConsumosLancados)
    );
    receitaPresencialBalcaoSaldos = roundCurrency(receitaPresencialBalcaoSaldos);
    const receitaPresencialTotal = roundCurrency(
      receitaPresencialBalcaoSaldos + receitaConsumosExtras
    );
    receitaDigitalSinais = roundCurrency(receitaDigitalSinais);
    receitaDigitalPix = roundCurrency(receitaDigitalPix);
    receitaDigitalCartao = roundCurrency(receitaDigitalCartao);
    const receitaTotalAprovada = roundCurrency(
      receitaDigitalSinais + receitaPresencialTotal
    );

    const totalConfirmadoPorMetodo = roundCurrency(
      totaisPorMetodo.PIX.total +
        totaisPorMetodo.CARTAO_CREDITO.total +
        totaisPorMetodo.CARTAO_DEBITO.total +
        totaisPorMetodo.DINHEIRO.total
    );

    const outrosSemMetodoRegistrado = roundCurrency(
      Math.max(0, receitaTotalAprovada - totalConfirmadoPorMetodo)
    );

    const previsaoSaldoCheckin70 = roundCurrency(
      reservas
        .filter(
          (r) =>
            r.status === StatusReserva.TAXA_RESERVA ||
            r.status === StatusReserva.CONFIRMADA_BALCAO ||
            r.status === StatusReserva.EM_ANDAMENTO
        )
        .reduce(
          (acc, r) => acc + Math.max(0, Number(r.valorTotal) - Number(r.valorPago)),
          0
        )
    );

    const novosLeadsMes = leads.filter(
      (l) => toHotelDateKey(l.criadoEm).slice(0, 7) === mesAtualPrefix
    ).length;
    const leadsMesAnterior = leads.filter(
      (l) => toHotelDateKey(l.criadoEm).slice(0, 7) === mesAnteriorPrefix
    ).length;

    const reservasConfirmadasMes = reservas.filter(
      (r) =>
        toHotelDateKey(r.criadoEm).slice(0, 7) === mesAtualPrefix &&
        STATUS_CONFIRMADOS.includes(r.status)
    ).length;
    const reservasMesAnterior = reservas.filter(
      (r) =>
        toHotelDateKey(r.criadoEm).slice(0, 7) === mesAnteriorPrefix &&
        STATUS_CONFIRMADOS.includes(r.status)
    ).length;

    // Matemática fechada da jornada de solicitações -> reservas confirmadas
    const totalLeads = leads.length;
    const leadsEmailValidado = leads.filter((l) => l.emailValidado).length;
    const leadsComReservaIniciada = leads.filter((l) => l.reservas.length > 0).length;
    const leadsConvertidos = leads.filter((l) =>
      l.reservas.some((r) => STATUS_CONFIRMADOS.includes(r.status))
    ).length;

    const leadsSemReserva = leads.filter((l) => l.reservas.length === 0).length;
    const leadsSemOtp = leads.filter(
      (l) => !l.emailValidado && l.reservas.length === 0
    ).length;
    const leadsValidadosSemReserva = Math.max(0, leadsSemReserva - leadsSemOtp);

    const vendasConfirmadasLista = reservas.filter((r) =>
      STATUS_CONFIRMADOS.includes(r.status)
    );
    const vendasConfirmadas = vendasConfirmadasLista.length;
    const vendasOnline = vendasConfirmadasLista.filter(
      (r) => r.origem === OrigemReserva.ONLINE
    ).length;
    const vendasPresenciais = vendasConfirmadasLista.filter(
      (r) => r.origem === OrigemReserva.BALCAO
    ).length;
    const reservasPendentes = reservas.filter(
      (r) => r.status === StatusReserva.PENDENTE
    ).length;
    const reservasCanceladas = reservas.filter(
      (r) => r.status === StatusReserva.CANCELADA
    ).length;

    const reservasIniciadas =
      vendasConfirmadas + reservasPendentes + reservasCanceladas;

    const totalOportunidades = reservasIniciadas + leadsSemReserva;
    const identificacoesConfirmadas = reservasIniciadas + leadsValidadosSemReserva;
    const naoConcluidas =
      leadsSemOtp + leadsValidadosSemReserva + reservasPendentes + reservasCanceladas;
    const abandonosPreOtp = leadsSemOtp;
    const abandonosCheckout =
      leadsValidadosSemReserva + reservasPendentes + reservasCanceladas;

    const valorTotalVendas = roundCurrency(
      vendasConfirmadasLista.reduce((acc, r) => acc + Number(r.valorTotal), 0)
    );

    const totalDiariasConfirmadas = vendasConfirmadasLista.reduce(
      (acc, r) => acc + calcularDiariasPlanejadas(r.checkInPrevisto, r.checkOutPrevisto),
      0
    );

    const ticketMedioReserva =
      vendasConfirmadas > 0 ? roundCurrency(valorTotalVendas / vendasConfirmadas) : 0;

    const diariaMedia =
      totalDiariasConfirmadas > 0
        ? roundCurrency(valorTotalVendas / totalDiariasConfirmadas)
        : 0;

    const mediaDiariasPorReserva =
      vendasConfirmadas > 0
        ? roundOneDecimal(totalDiariasConfirmadas / vendasConfirmadas)
        : 0;

    const taxaConversaoGlobal =
      totalOportunidades > 0
        ? roundOneDecimal((vendasConfirmadas / totalOportunidades) * 100)
        : 0;
    const taxaAbandonoGlobal =
      totalOportunidades > 0 ? roundOneDecimal(100 - taxaConversaoGlobal) : 0;

    return {
      hotel: {
        id: hotel.id,
        slug: hotel.slug,
        nome: hotel.nome,
        cnpj: hotel.cnpj,
        telefone: hotel.telefone,
        endereco: hotel.endereco,
        logoUrl: hotel.logoUrl,
        corPrincipal: hotel.corPrincipal,
        corSecundaria: hotel.corSecundaria,
        politicaCancelamento: hotel.politicaCancelamento,
      },
      kpis: {
        taxaOcupacao,
        deltaOcupacao: calcDeltaPercent(taxaOcupacao, mediaSemanal || taxaOcupacao),
        faturamentoMes,
        deltaFaturamento: calcDeltaPercent(faturamentoMes, faturamentoMesAnterior),
        novosLeadsMes,
        deltaLeads: calcDeltaPercent(novosLeadsMes, leadsMesAnterior),
        reservasConfirmadasMes,
        deltaReservas: calcDeltaPercent(reservasConfirmadasMes, reservasMesAnterior),
      },
      ocupacaoSemanal: {
        mediaSemanal,
        dias: pontosSemana.map((p) => ({
          diaSemana: p.label,
          dataCurta: p.sublabel,
          percentual: p.percentual,
        })),
      },
      ocupacaoPeriodos: {
        semana: {
          media: mediaSemanal,
          pontos: pontosSemana,
        },
        mes: {
          media: mediaMensal,
          pontos: pontosMes,
        },
        trimestre: {
          media: mediaTrimestral,
          pontos: pontosTrimestre,
        },
      },
      movimentoHoje: {
        checkInsHoje,
        checkOutsHoje,
        quartosOcupados: quartosOcupadosHoje,
        totalQuartos,
        quartosDisponiveis,
      },
      funil: {
        totalLeads,
        leadsEmailValidado,
        leadsComReservaIniciada,
        leadsConvertidos,
        leadsSemReserva,
        leadsValidadosSemReserva,
        abandonosPreOtp,
        abandonosCheckout,
        taxaConversaoGlobal,
        taxaAbandonoGlobal,
        totalOportunidades,
        identificacoesConfirmadas,
        reservasIniciadas,
        vendasConfirmadas,
        vendasOnline,
        vendasPresenciais,
        reservasPendentes,
        reservasCanceladas,
        naoConcluidas,
        valorTotalVendas,
        totalDiariasConfirmadas,
        ticketMedioReserva,
        diariaMedia,
        mediaDiariasPorReserva,
      },
      conciliacao: {
        receitaTotalAprovada,
        receitaDigitalSinais,
        receitaDigitalPix,
        receitaDigitalCartao,
        receitaPresencialTotal,
        receitaPresencialBalcaoSaldos,
        receitaConsumosExtras,
        previsaoSaldoCheckin70,
        totaisPorMetodo,
        totalConfirmadoPorMetodo,
        outrosSemMetodoRegistrado,
        ultimosPagamentos: pagamentosAprovados.slice(0, 30).map((p) => ({
          id: p.id,
          codigoReserva: p.reserva.codigoLocalizador || 'BALCAO',
          hospedeNome: p.reserva.hospedeNome || p.reserva.lead.nome,
          valor: Number(p.valor),
          tipo: p.tipo,
          metodo: p.metodo,
          canal:
            p.tipo === TipoPagamento.SINAL_30 &&
            p.reserva.origem === OrigemReserva.ONLINE
              ? 'DIGITAL'
              : 'PRESENCIAL',
          criadoEmISO: p.criadoEm.toISOString(),
        })),
      },
      reservas: reservas.slice(0, 200).map((r) => {
        const total = Number(r.valorTotal);
        const pago = Number(r.valorPago);
        return {
          id: r.id,
          leadId: r.leadId,
          qtdHospedesFicha: r._count.hospedesFnrh,
          codigoLocalizador: r.codigoLocalizador || r.id.slice(0, 6).toUpperCase(),
          origem: r.origem,
          status: r.status,
          hospedeNome: r.hospedeNome || r.lead.nome,
          hospedeEmail: r.hospedeEmail || r.lead.email,
          hospedeWhatsapp: r.hospedeWhatsapp || r.lead.whatsapp,
          quartoId: r.quartoId,
          quartoNumero: r.quarto.numero,
          quartoTipo: r.quarto.tipo,
          checkInISO: r.checkInPrevisto.toISOString(),
          checkOutISO: r.checkOutPrevisto.toISOString(),
          valorTotal: total,
          valorPago: pago,
          saldoPendente: roundCurrency(Math.max(0, total - pago)),
          criadoEmISO: r.criadoEm.toISOString(),
        };
      }),
      leads: leads.slice(0, 200).map((l) => {
        const possuiConfirmada = l.reservas.some((r) =>
          STATUS_CONFIRMADOS.includes(r.status)
        );
        const etapaFunil = possuiConfirmada
          ? 'CONVERTIDO'
          : l.reservas.length > 0
            ? 'ABANDONO_PAGAMENTO'
            : l.emailValidado
              ? 'EMAIL_VERIFICADO'
              : 'LEAD_SEM_OTP';

        return {
          id: l.id,
          nome: l.nome,
          email: l.email,
          whatsapp: l.whatsapp,
          emailValidado: l.emailValidado,
          totalReservas: l.reservas.length,
          possuiReservaConfirmada: possuiConfirmada,
          etapaFunil,
          criadoEmISO: l.criadoEm.toISOString(),
        };
      }),
      quartos: quartos.map((q) => ({
        id: q.id,
        numero: q.numero,
        tipo: q.tipo,
        capacidade: q.capacidade,
        valorDiaria: Number(q.valorDiaria),
        status: q.status,
        descricao: q.descricao,
        imagemUrl: q.imagemUrl,
      })),
      funcionarios: funcionarios.map((f) => ({
        id: f.id,
        nome: f.nome,
        usuario: f.usuario,
        email: f.email,
        cargo: f.cargo,
        ativo: f.ativo,
        criadoEmISO: f.criadoEm.toISOString(),
      })),
    };
  }
}