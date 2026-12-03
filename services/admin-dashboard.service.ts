import {
  CargoFuncionario,
  MetodoPagamento,
  OrigemReserva,
  StatusQuarto,
  StatusReserva,
  TipoPagamento,
} from '@prisma/client';
import prisma from '@/lib/prisma';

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
    abandonosPreOtp: number;
    abandonosCheckout: number;
    taxaConversaoGlobal: number;
    taxaAbandonoGlobal: number;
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
    const inicioHoje = new Date(
      Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 0, 0, 0)
    );
    const fimHoje = new Date(
      Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 23, 59, 59)
    );

    const inicioMesAtual = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1));
    const inicioMesAnterior = new Date(
      Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - 1, 1)
    );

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
          },
          orderBy: { criadoEm: 'desc' },
          take: 150,
        }),
        prisma.lead.findMany({
          where: { hotelId: hotel.id },
          include: {
            reservas: {
              select: { id: true, status: true },
            },
          },
          orderBy: { criadoEm: 'desc' },
          take: 200,
        }),
        prisma.pagamento.findMany({
          where: { hotelId: hotel.id, status: 'APROVADO' },
          include: {
            reserva: {
              select: {
                codigoLocalizador: true,
                origem: true,
                lead: { select: { nome: true } },
              },
            },
          },
          orderBy: { criadoEm: 'desc' },
        }),
        prisma.consumo.findMany({
          where: { hotelId: hotel.id },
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

    const quartosComReservaHojeIds = new Set(
      reservas
        .filter(
          (r) =>
            STATUS_CONFIRMADOS.includes(r.status) &&
            r.status !== StatusReserva.FINALIZADA &&
            r.checkInPrevisto <= fimHoje &&
            r.checkOutPrevisto > inicioHoje
        )
        .map((r) => r.quartoId)
    );

    quartos.forEach((q) => {
      if (q.status === StatusQuarto.OCUPADO || q.status === StatusQuarto.RESERVADO) {
        quartosComReservaHojeIds.add(q.id);
      }
    });

    const quartosOcupadosHoje = Math.min(totalQuartos, quartosComReservaHojeIds.size);
    const quartosManutencao = quartos.filter((q) => q.status === StatusQuarto.MANUTENCAO).length;
    const quartosDisponiveis = Math.max(
      0,
      totalQuartos - quartosOcupadosHoje - quartosManutencao
    );
    const taxaOcupacao =
      totalQuartos > 0 ? Math.round((quartosOcupadosHoje / totalQuartos) * 100) : 0;

    const faturamentoMes = roundCurrency(
      pagamentosAprovados
        .filter((p) => p.criadoEm >= inicioMesAtual)
        .reduce((acc, p) => acc + Number(p.valor), 0)
    );
    const faturamentoMesAnterior = roundCurrency(
      pagamentosAprovados
        .filter((p) => p.criadoEm >= inicioMesAnterior && p.criadoEm < inicioMesAtual)
        .reduce((acc, p) => acc + Number(p.valor), 0)
    );

    const novosLeadsMes = leads.filter((l) => l.criadoEm >= inicioMesAtual).length;
    const leadsMesAnterior = leads.filter(
      (l) => l.criadoEm >= inicioMesAnterior && l.criadoEm < inicioMesAtual
    ).length;

    const reservasConfirmadasMes = reservas.filter(
      (r) => r.criadoEm >= inicioMesAtual && STATUS_CONFIRMADOS.includes(r.status)
    ).length;
    const reservasMesAnterior = reservas.filter(
      (r) =>
        r.criadoEm >= inicioMesAnterior &&
        r.criadoEm < inicioMesAtual &&
        STATUS_CONFIRMADOS.includes(r.status)
    ).length;

    const nomesDias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const diasSemana: Array<{ diaSemana: string; dataCurta: string; percentual: number }> = [];

    for (let offset = 6; offset >= 0; offset--) {
      const refStart = new Date(inicioHoje.getTime() - offset * 24 * 60 * 60 * 1000);
      const refEnd = new Date(refStart.getTime() + 23 * 60 * 60 * 1000);

      const ocupadosDia = new Set(
        reservas
          .filter(
            (r) =>
              STATUS_CONFIRMADOS.includes(r.status) &&
              r.checkInPrevisto <= refEnd &&
              r.checkOutPrevisto > refStart
          )
          .map((r) => r.quartoId)
      );

      if (offset === 0) {
        quartosComReservaHojeIds.forEach((id) => ocupadosDia.add(id));
      }

      const perc =
        totalQuartos > 0 ? Math.min(100, Math.round((ocupadosDia.size / totalQuartos) * 100)) : 0;

      diasSemana.push({
        diaSemana: nomesDias[refStart.getUTCDay()],
        dataCurta: `${String(refStart.getUTCDate()).padStart(2, '0')}/${String(refStart.getUTCMonth() + 1).padStart(2, '0')}`,
        percentual: perc,
      });
    }

    const mediaSemanal =
      diasSemana.length > 0
        ? Math.round(diasSemana.reduce((acc, d) => acc + d.percentual, 0) / diasSemana.length)
        : 0;

    const checkInsHoje = reservas.filter(
      (r) =>
        STATUS_CONFIRMADOS.includes(r.status) &&
        r.checkInPrevisto >= inicioHoje &&
        r.checkInPrevisto <= fimHoje
    ).length;

    const checkOutsHoje = reservas.filter(
      (r) =>
        STATUS_CONFIRMADOS.includes(r.status) &&
        r.checkOutPrevisto >= inicioHoje &&
        r.checkOutPrevisto <= fimHoje
    ).length;

    const totalLeads = leads.length;
    const leadsEmailValidado = leads.filter((l) => l.emailValidado).length;
    const leadsComReservaIniciada = leads.filter((l) => l.reservas.length > 0).length;
    const leadsConvertidos = leads.filter((l) =>
      l.reservas.some((r) => STATUS_CONFIRMADOS.includes(r.status))
    ).length;

    const abandonosPreOtp = Math.max(0, totalLeads - leadsEmailValidado);
    const abandonosCheckout = Math.max(0, leadsEmailValidado - leadsConvertidos);
    const taxaConversaoGlobal =
      totalLeads > 0 ? Math.round((leadsConvertidos / totalLeads) * 1000) / 10 : 0;
    const taxaAbandonoGlobal =
      totalLeads > 0 ? Math.round(((totalLeads - leadsConvertidos) / totalLeads) * 1000) / 10 : 0;

    let receitaDigitalSinais = 0;
    let receitaDigitalPix = 0;
    let receitaDigitalCartao = 0;
    let receitaPresencialBalcaoSaldos = 0;
    let pagamentosConsumoExtra = 0;

    pagamentosAprovados.forEach((p) => {
      const val = Number(p.valor);
      const isDigital =
        p.tipo === TipoPagamento.SINAL_30 && p.reserva.origem === OrigemReserva.ONLINE;

      if (isDigital) {
        receitaDigitalSinais += val;
        if (p.metodo === MetodoPagamento.PIX) receitaDigitalPix += val;
        else receitaDigitalCartao += val;
      } else if (p.tipo === TipoPagamento.CONSUMO_EXTRA) {
        pagamentosConsumoExtra += val;
      } else {
        receitaPresencialBalcaoSaldos += val;
      }
    });

    const totalConsumosLancados = consumos.reduce((acc, c) => acc + Number(c.valorTotal), 0);
    const receitaConsumosExtras = roundCurrency(
      Math.max(pagamentosConsumoExtra, totalConsumosLancados)
    );
    const receitaPresencialTotal = roundCurrency(
      receitaPresencialBalcaoSaldos + receitaConsumosExtras
    );
    receitaDigitalSinais = roundCurrency(receitaDigitalSinais);
    const receitaTotalAprovada = roundCurrency(receitaDigitalSinais + receitaPresencialTotal);

    const previsaoSaldoCheckin70 = roundCurrency(
      reservas
        .filter(
          (r) =>
            r.status === StatusReserva.TAXA_RESERVA || r.status === StatusReserva.EM_ANDAMENTO
        )
        .reduce((acc, r) => acc + Math.max(0, Number(r.valorTotal) - Number(r.valorPago)), 0)
    );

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
        dias: diasSemana,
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
        abandonosPreOtp,
        abandonosCheckout,
        taxaConversaoGlobal,
        taxaAbandonoGlobal,
      },
      conciliacao: {
        receitaTotalAprovada,
        receitaDigitalSinais,
        receitaDigitalPix: roundCurrency(receitaDigitalPix),
        receitaDigitalCartao: roundCurrency(receitaDigitalCartao),
        receitaPresencialTotal,
        receitaPresencialBalcaoSaldos: roundCurrency(receitaPresencialBalcaoSaldos),
        receitaConsumosExtras,
        previsaoSaldoCheckin70,
        ultimosPagamentos: pagamentosAprovados.slice(0, 15).map((p) => ({
          id: p.id,
          codigoReserva: p.reserva.codigoLocalizador || 'BALCAO',
          hospedeNome: p.reserva.lead.nome,
          valor: Number(p.valor),
          tipo: p.tipo,
          metodo: p.metodo,
          canal:
            p.tipo === TipoPagamento.SINAL_30 && p.reserva.origem === OrigemReserva.ONLINE
              ? 'DIGITAL'
              : 'PRESENCIAL',
          criadoEmISO: p.criadoEm.toISOString(),
        })),
      },
      reservas: reservas.map((r) => {
        const total = Number(r.valorTotal);
        const pago = Number(r.valorPago);
        return {
          id: r.id,
          codigoLocalizador: r.codigoLocalizador || r.id.slice(0, 6).toUpperCase(),
          origem: r.origem,
          status: r.status,
          hospedeNome: r.lead.nome,
          hospedeEmail: r.lead.email,
          hospedeWhatsapp: r.lead.whatsapp,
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
      leads: leads.map((l) => {
        const possuiConfirmada = l.reservas.some((r) => STATUS_CONFIRMADOS.includes(r.status));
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