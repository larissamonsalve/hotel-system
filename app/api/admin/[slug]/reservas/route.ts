import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  OrigemReserva,
  StatusQuarto,
  StatusReserva,
  TipoPagamento,
} from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  createReservaBalcaoSchema,
  updateReservaStatusSchema,
} from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

const HOTEL_TIMEZONE = 'America/Manaus';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function getTodayHotelKey(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function formatKeyBR(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  return `${day}/${month}/${year}`;
}

function formatBRLServer(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function calcularDiariasUTC(checkInKey: string, checkOutKey: string): number {
  const inicio = new Date(`${checkInKey}T00:00:00.000Z`);
  const fim = new Date(`${checkOutKey}T00:00:00.000Z`);
  return Math.round((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
}

function normalizarDocumento(
  tipo: 'CPF' | 'RG' | 'PASSAPORTE' | 'CERTIDAO_NASCIMENTO',
  documento: string
): string {
  if (tipo === 'CPF') return documento.replace(/\D/g, '');
  if (tipo === 'PASSAPORTE') {
    return documento.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }
  return documento.replace(/[^A-Za-z0-9./-]/g, '').toUpperCase();
}

function mascararDocumentoTitular(
  tipo: 'CPF' | 'RG' | 'PASSAPORTE' | 'CERTIDAO_NASCIMENTO',
  documentoLimpo: string
): string {
  if (tipo === 'CPF' && documentoLimpo.length === 11) {
    return `***.${documentoLimpo.slice(3, 6)}.${documentoLimpo.slice(6, 9)}-**`;
  }
  if (documentoLimpo.length <= 4) return '****';
  return `${documentoLimpo.slice(0, 2)}****${documentoLimpo.slice(-2)}`;
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function hasJsonContentType(request: Request): boolean {
  const contentType = request.headers.get('content-type') || '';
  return contentType.includes('application/json');
}

function generateLocalizer(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'HB';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

async function validarColaboradorAtivo(
  sub: string,
  hotelId: string
): Promise<boolean> {
  const funcionario = await prisma.funcionario.findFirst({
    where: {
      id: sub,
      hotelId,
      ativo: true,
      hotel: {
        ativo: true,
      },
    },
    select: { id: true },
  });
  return Boolean(funcionario);
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    if (!checkRateLimit(`admin-reservas-get:${ip}`, 40, 60000)) {
      return NextResponse.json(
        { error: 'Muitas solicitações. Aguarde instantes.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json(
        { error: 'Não autorizado.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const colaboradorAtivo = await validarColaboradorAtivo(
      session.sub,
      session.hotelId
    );
    if (!colaboradorAtivo) {
      return NextResponse.json(
        { error: 'Sessão revogada ou colaborador inativo.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { searchParams } = new URL(request.url);
    const reservaId = searchParams.get('reservaId')?.trim() || '';

    if (!UUID_REGEX.test(reservaId)) {
      return NextResponse.json(
        { error: 'Identificador de reserva inválido.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const reserva = await prisma.reserva.findFirst({
      where: {
        id: reservaId,
        hotelId: session.hotelId,
      },
      select: {
        id: true,
        codigoLocalizador: true,
        motivoViagem: true,
        meioTransporte: true,
        checkInPrevisto: true,
        checkOutPrevisto: true,
        checkInReal: true,
        checkOutReal: true,
        hospedesFnrh: {
          orderBy: [{ isTitular: 'desc' }, { criadoEm: 'asc' }],
          select: {
            id: true,
            isTitular: true,
            nomeCompleto: true,
            tipoDocumento: true,
            documento: true,
            dataNascimento: true,
            nacionalidade: true,
            vinculoResponsavel: true,
            autorizacaoConferida: true,
            telefone: true,
            email: true,
            cep: true,
            endereco: true,
            cidade: true,
            estado: true,
            pais: true,
          },
        },
      },
    });

    if (!reserva) {
      return NextResponse.json(
        { error: 'Reserva não encontrada.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        motivoViagem: reserva.motivoViagem,
        meioTransporte: reserva.meioTransporte,
        checkInRealISO: reserva.checkInReal?.toISOString() ?? null,
        checkOutRealISO: reserva.checkOutReal?.toISOString() ?? null,
        hospedes: reserva.hospedesFnrh.map((h) => ({
          ...h,
          dataNascimento: h.dataNascimento.toISOString().slice(0, 10),
        })),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('[GET /api/admin/[slug]/reservas] Erro:', error);
    return NextResponse.json(
      { error: 'Erro ao consultar a Ficha da reserva.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Origem da requisição não permitida.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (!hasJsonContentType(request)) {
      return NextResponse.json(
        { error: 'Formato de requisição inválido.' },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    if (!checkRateLimit(`admin-reservas-post:${ip}`, 20, 60000)) {
      return NextResponse.json(
        { error: 'Muitas solicitações seguidas. Aguarde um instante.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json(
        { error: 'Não autorizado.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const colaboradorAtivo = await validarColaboradorAtivo(
      session.sub,
      session.hotelId
    );
    if (!colaboradorAtivo) {
      return NextResponse.json(
        { error: 'Sessão revogada ou colaborador inativo.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createReservaBalcaoSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: issue?.message || 'Dados inválidos.',
          field: issue?.path?.[0] ? String(issue.path[0]) : undefined,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const dto = parsed.data;
    const emailNormalizado = dto.email.trim().toLowerCase();
    const hojeKey = getTodayHotelKey();

    if (dto.checkIn < hojeKey) {
      return NextResponse.json(
        {
          error: 'A data de entrada não pode ser anterior a hoje.',
          field: 'checkIn',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const checkInDate = new Date(`${dto.checkIn}T00:00:00.000Z`);
    const checkOutDate = new Date(`${dto.checkOut}T00:00:00.000Z`);
    const qtdDiarias = calcularDiariasUTC(dto.checkIn, dto.checkOut);

    if (qtdDiarias <= 0 || qtdDiarias > 60) {
      return NextResponse.json(
        { error: 'Período de estadia inválido.', field: 'checkOut' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const quarto = await prisma.quarto.findFirst({
      where: { id: dto.quartoId, hotelId: session.hotelId },
    });

    if (!quarto) {
      return NextResponse.json(
        { error: 'Acomodação não encontrada.', field: 'quartoId' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (quarto.status === StatusQuarto.MANUTENCAO) {
      return NextResponse.json(
        {
          error: 'Este quarto está em manutenção e não pode receber reservas.',
          field: 'quartoId',
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const valorTotal = roundCurrency(Number(quarto.valorDiaria) * qtdDiarias);
    const valorPago = dto.pagoIntegralNoAto ? valorTotal : 0;

    let codigoLocalizador = generateLocalizer();
    const codigoExistente = await prisma.reserva.findUnique({
      where: { codigoLocalizador },
      select: { id: true },
    });
    if (codigoExistente) {
      codigoLocalizador = `${generateLocalizer()}${crypto.randomInt(10, 99)}`;
    }

    const resultado = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${session.hotelId}:${quarto.id}`}))`;

      const reservasQuarto = await tx.reserva.findMany({
        where: {
          hotelId: session.hotelId,
          quartoId: quarto.id,
          status: {
            in: [
              StatusReserva.TAXA_RESERVA,
              StatusReserva.CONFIRMADA_BALCAO,
              StatusReserva.EM_ANDAMENTO,
            ],
          },
        },
        select: {
          id: true,
          checkInPrevisto: true,
          checkOutPrevisto: true,
        },
      });

      const temConflitoData = reservasQuarto.some((r) => {
        const inicioKey = r.checkInPrevisto.toISOString().slice(0, 10);
        const fimKey = r.checkOutPrevisto.toISOString().slice(0, 10);
        return inicioKey < dto.checkOut && fimKey > dto.checkIn;
      });

      if (temConflitoData) {
        return {
          conflito: true as const,
          mensagem: `O quarto ${quarto.numero} já está reservado ou ocupado nesse período. Escolha outras datas ou outro quarto.`,
        };
      }

      if (quarto.status === StatusQuarto.OCUPADO && dto.checkIn <= hojeKey) {
        return {
          conflito: true as const,
          mensagem: `O quarto ${quarto.numero} encontra-se ocupado hoje. Escolha outro quarto ou data posterior.`,
        };
      }

      // Preserva o cadastro principal do Lead se já validado, evitando sobrescrever histórico
      const leadExistente = await tx.lead.findUnique({
        where: {
          hotelId_email: {
            hotelId: session.hotelId,
            email: emailNormalizado,
          },
        },
        select: { id: true, emailValidado: true },
      });

      const lead = leadExistente
        ? leadExistente.emailValidado
          ? leadExistente
          : await tx.lead.update({
              where: { id: leadExistente.id },
              data: {
                nome: dto.nome,
                whatsapp: dto.whatsapp,
                emailValidado: true,
              },
              select: { id: true },
            })
        : await tx.lead.create({
            data: {
              hotelId: session.hotelId,
              nome: dto.nome,
              email: emailNormalizado,
              whatsapp: dto.whatsapp,
              emailValidado: true,
            },
            select: { id: true },
          });

      const reserva = await tx.reserva.create({
        data: {
          hotelId: session.hotelId,
          codigoLocalizador,
          hospedeNome: dto.nome,
          hospedeEmail: emailNormalizado,
          hospedeWhatsapp: dto.whatsapp,
          origem: OrigemReserva.BALCAO,
          status: StatusReserva.CONFIRMADA_BALCAO,
          leadId: lead.id,
          quartoId: quarto.id,
          funcionarioId: session.sub,
          checkInPrevisto: checkInDate,
          checkOutPrevisto: checkOutDate,
          valorTotal,
          valorPago,
        },
      });

      if (dto.pagoIntegralNoAto) {
        await tx.pagamento.create({
          data: {
            hotelId: session.hotelId,
            reservaId: reserva.id,
            funcionarioId: session.sub,
            valor: valorTotal,
            tipo: TipoPagamento.INTEGRAL,
            metodo: dto.metodoPagamento,
            status: 'APROVADO',
          },
        });
      }

      return { conflito: false as const };
    });

    if (resultado.conflito) {
      return NextResponse.json(
        {
          error: resultado.mensagem,
          field: 'checkIn',
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, codigoLocalizador },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('[POST /api/admin/[slug]/reservas] Erro:', error);
    return NextResponse.json(
      { error: 'Erro ao criar reserva de balcão.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Origem da requisição não permitida.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (!hasJsonContentType(request)) {
      return NextResponse.json(
        { error: 'Formato de requisição inválido.' },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    if (!checkRateLimit(`admin-reservas-patch:${ip}`, 30, 60000)) {
      return NextResponse.json(
        { error: 'Muitas solicitações seguidas. Aguarde um instante.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json(
        { error: 'Não autorizado.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const colaboradorAtivo = await validarColaboradorAtivo(
      session.sub,
      session.hotelId
    );
    if (!colaboradorAtivo) {
      return NextResponse.json(
        { error: 'Sessão revogada ou colaborador inativo.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateReservaStatusSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: issue?.message || 'Dados inválidos.',
          field: issue?.path?.join('.') || undefined,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const {
      reservaId,
      acao,
      metodoSaldo,
      confirmarQuitacaoSaldo,
      fnrh,
      novoQuartoId,
      checkIn,
      checkOut,
      quitarDiferencaAgora,
      manterTarifaOriginal,
    } = parsed.data;

    const reservaInicial = await prisma.reserva.findFirst({
      where: { id: reservaId, hotelId: session.hotelId },
      select: { id: true, quartoId: true },
    });

    if (!reservaInicial) {
      return NextResponse.json(
        { error: 'Reserva não encontrada.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const hojeKey = getTodayHotelKey();

    if (acao === 'ALTERAR_DATAS' && checkIn && checkOut) {
      const novoCheckInDate = new Date(`${checkIn}T00:00:00.000Z`);
      const novoCheckOutDate = new Date(`${checkOut}T00:00:00.000Z`);
      const novasDiarias = calcularDiariasUTC(checkIn, checkOut);

      if (novasDiarias <= 0 || novasDiarias > 60) {
        return NextResponse.json(
          { error: 'Período de estadia inválido.', field: 'checkOut' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const destinoQuartoId = novoQuartoId || reservaInicial.quartoId;
      const chavesLockOrdenadas = Array.from(
        new Set([
          `${session.hotelId}:${reservaInicial.quartoId}`,
          `${session.hotelId}:${destinoQuartoId}`,
        ])
      ).sort();

      const resultadoReagendamento = await prisma.$transaction(async (tx) => {
        for (const chaveLock of chavesLockOrdenadas) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chaveLock}))`;
        }

        const reserva = await tx.reserva.findFirst({
          where: { id: reservaInicial.id, hotelId: session.hotelId },
          include: { quarto: true },
        });

        if (!reserva) {
          return {
            ok: false as const,
            statusHttp: 404,
            error: 'Reserva não encontrada.',
          };
        }

        if (
          reserva.status === StatusReserva.FINALIZADA ||
          reserva.status === StatusReserva.CANCELADA
        ) {
          return {
            ok: false as const,
            statusHttp: 409,
            error:
              'Reservas finalizadas ou canceladas não podem ser alteradas.',
          };
        }

        const quartoDestino =
          destinoQuartoId === reserva.quartoId
            ? reserva.quarto
            : await tx.quarto.findFirst({
                where: { id: destinoQuartoId, hotelId: session.hotelId },
              });

        if (!quartoDestino) {
          return {
            ok: false as const,
            statusHttp: 404,
            field: 'novoQuartoId',
            error: 'O quarto selecionado não foi encontrado neste estabelecimento.',
          };
        }

        const trocouQuarto = quartoDestino.id !== reserva.quartoId;
        const checkInAtualKey = reserva.checkInPrevisto.toISOString().slice(0, 10);
        const checkOutAtualKey = reserva.checkOutPrevisto.toISOString().slice(0, 10);

        if (
          !trocouQuarto &&
          checkIn === checkInAtualKey &&
          checkOut === checkOutAtualKey
        ) {
          return {
            ok: false as const,
            statusHttp: 400,
            field: 'checkOut',
            error: 'Altere as datas ou selecione outro quarto antes de salvar.',
          };
        }

        if (trocouQuarto && quartoDestino.status === StatusQuarto.MANUTENCAO) {
          return {
            ok: false as const,
            statusHttp: 409,
            field: 'novoQuartoId',
            error: `O quarto ${quartoDestino.numero} está em manutenção e não pode receber hóspedes.`,
          };
        }

        if (reserva.status === StatusReserva.EM_ANDAMENTO) {
          if (checkIn !== checkInAtualKey) {
            return {
              ok: false as const,
              statusHttp: 400,
              field: 'checkIn',
              error:
                'Hóspede já está em estadia: mantenha a data de entrada e altere apenas a saída ou o quarto.',
            };
          }

          if (trocouQuarto && checkOut <= hojeKey) {
            return {
              ok: false as const,
              statusHttp: 400,
              field: 'checkOut',
              error:
                'Para transferir um hóspede em estadia de quarto, a saída deve ser posterior a hoje.',
            };
          }

          if (!trocouQuarto && checkOut < hojeKey) {
            return {
              ok: false as const,
              statusHttp: 400,
              field: 'checkOut',
              error: 'A nova data de saída não pode ser anterior a hoje.',
            };
          }

          if (trocouQuarto && quartoDestino.status === StatusQuarto.OCUPADO) {
            return {
              ok: false as const,
              statusHttp: 409,
              field: 'novoQuartoId',
              error: `O quarto ${quartoDestino.numero} encontra-se ocupado no momento.`,
            };
          }
        } else {
          if (checkIn < hojeKey) {
            return {
              ok: false as const,
              statusHttp: 400,
              field: 'checkIn',
              error: 'A nova data de entrada não pode ser anterior a hoje.',
            };
          }

          if (
            quartoDestino.status === StatusQuarto.MANUTENCAO &&
            checkIn <= hojeKey
          ) {
            return {
              ok: false as const,
              statusHttp: 409,
              field: 'novoQuartoId',
              error: `O quarto ${quartoDestino.numero} está em manutenção hoje.`,
            };
          }

          if (
            quartoDestino.status === StatusQuarto.OCUPADO &&
            checkIn <= hojeKey
          ) {
            return {
              ok: false as const,
              statusHttp: 409,
              field: 'novoQuartoId',
              error: `O quarto ${quartoDestino.numero} encontra-se ocupado hoje. Escolha outro quarto ou entrada futura.`,
            };
          }
        }

        const inicioJanelaConflito =
          reserva.status === StatusReserva.EM_ANDAMENTO && checkIn < hojeKey
            ? hojeKey
            : checkIn;

        const outrasReservasDestino = await tx.reserva.findMany({
          where: {
            hotelId: session.hotelId,
            quartoId: quartoDestino.id,
            id: { not: reserva.id },
            status: {
              in: [
                StatusReserva.TAXA_RESERVA,
                StatusReserva.CONFIRMADA_BALCAO,
                StatusReserva.EM_ANDAMENTO,
              ],
            },
          },
          select: {
            id: true,
            status: true,
            codigoLocalizador: true,
            checkInPrevisto: true,
            checkOutPrevisto: true,
          },
        });

        const conflito = outrasReservasDestino.find((outra) => {
          if (
            (reserva.status === StatusReserva.EM_ANDAMENTO ||
              checkIn <= hojeKey) &&
            outra.status === StatusReserva.EM_ANDAMENTO
          ) {
            return true;
          }

          const inicioOutra = outra.checkInPrevisto.toISOString().slice(0, 10);
          const fimOutra = outra.checkOutPrevisto.toISOString().slice(0, 10);
          return inicioOutra < checkOut && fimOutra > inicioJanelaConflito;
        });

        if (conflito) {
          const inConflito = conflito.checkInPrevisto.toISOString().slice(0, 10);
          const outConflito = conflito.checkOutPrevisto.toISOString().slice(0, 10);
          return {
            ok: false as const,
            statusHttp: 409,
            field: trocouQuarto ? 'novoQuartoId' : 'checkOut',
            error: `Conflito: o quarto ${quartoDestino.numero} já possui a reserva #${conflito.codigoLocalizador || 'ATIVA'} de ${formatKeyBR(inConflito)} até ${formatKeyBR(outConflito)}.`,
          };
        }

        const diariasOriginais = Math.max(
          1,
          calcularDiariasUTC(checkInAtualKey, checkOutAtualKey)
        );
        const tarifaOriginalContratada = roundCurrency(
          Number(reserva.valorTotal) / diariasOriginais
        );
        const tarifaDestino = Number(quartoDestino.valorDiaria);

        const tarifaAplicada =
          trocouQuarto && manterTarifaOriginal
            ? Math.min(tarifaDestino, tarifaOriginalContratada)
            : tarifaDestino;

        const novoValorTotal = roundCurrency(tarifaAplicada * novasDiarias);
        const valorPagoAtual = roundCurrency(Number(reserva.valorPago));
        const diferencaPendente = roundCurrency(
          Math.max(0, novoValorTotal - valorPagoAtual)
        );

        const receberDiferencaAgora =
          Boolean(quitarDiferencaAgora) &&
          diferencaPendente > 0 &&
          reserva.status !== StatusReserva.PENDENTE;

        const novoValorPago = receberDiferencaAgora
          ? novoValorTotal
          : valorPagoAtual;

        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            quartoId: quartoDestino.id,
            checkInPrevisto: novoCheckInDate,
            checkOutPrevisto: novoCheckOutDate,
            valorTotal: novoValorTotal,
            valorPago: novoValorPago,
            funcionarioId: session.sub,
          },
        });

        if (receberDiferencaAgora) {
          await tx.pagamento.create({
            data: {
              hotelId: session.hotelId,
              reservaId: reserva.id,
              funcionarioId: session.sub,
              valor: diferencaPendente,
              tipo:
                valorPagoAtual > 0
                  ? TipoPagamento.SALDO_70
                  : TipoPagamento.INTEGRAL,
              metodo: metodoSaldo || 'PIX',
              status: 'APROVADO',
            },
          });
        }

        if (trocouQuarto) {
          const reservasRestantesOrigem = await tx.reserva.findMany({
            where: {
              hotelId: session.hotelId,
              quartoId: reserva.quartoId,
              id: { not: reserva.id },
              status: {
                in: [
                  StatusReserva.TAXA_RESERVA,
                  StatusReserva.CONFIRMADA_BALCAO,
                  StatusReserva.EM_ANDAMENTO,
                ],
              },
            },
            select: {
              status: true,
              checkInPrevisto: true,
              checkOutPrevisto: true,
            },
          });

          if (reserva.status === StatusReserva.EM_ANDAMENTO) {
            await tx.quarto.update({
              where: { id: quartoDestino.id },
              data: { status: StatusQuarto.OCUPADO },
            });

            if (reserva.quarto.status !== StatusQuarto.MANUTENCAO) {
              const possuiOutraEmAndamento = reservasRestantesOrigem.some(
                (r) => r.status === StatusReserva.EM_ANDAMENTO
              );
              const possuiChegadaHoje = reservasRestantesOrigem.some((r) => {
                const inKey = r.checkInPrevisto.toISOString().slice(0, 10);
                const outKey = r.checkOutPrevisto.toISOString().slice(0, 10);
                return inKey <= hojeKey && outKey > hojeKey;
              });

              await tx.quarto.update({
                where: { id: reserva.quartoId },
                data: {
                  status: possuiOutraEmAndamento
                    ? StatusQuarto.OCUPADO
                    : possuiChegadaHoje
                      ? StatusQuarto.RESERVADO
                      : StatusQuarto.DISPONIVEL,
                },
              });
            }
          } else if (reserva.quarto.status === StatusQuarto.RESERVADO) {
            const possuiChegadaHoje = reservasRestantesOrigem.some((r) => {
              const inKey = r.checkInPrevisto.toISOString().slice(0, 10);
              const outKey = r.checkOutPrevisto.toISOString().slice(0, 10);
              return inKey <= hojeKey && outKey > hojeKey;
            });

            if (!possuiChegadaHoje) {
              await tx.quarto.update({
                where: { id: reserva.quartoId },
                data: { status: StatusQuarto.DISPONIVEL },
              });
            }
          }
        } else if (
          reserva.status !== StatusReserva.EM_ANDAMENTO &&
          reserva.quarto.status === StatusQuarto.RESERVADO &&
          checkIn > hojeKey
        ) {
          const outraReservaHoje = outrasReservasDestino.some((outra) => {
            const inKey = outra.checkInPrevisto.toISOString().slice(0, 10);
            const outKey = outra.checkOutPrevisto.toISOString().slice(0, 10);
            return inKey <= hojeKey && outKey > hojeKey;
          });

          if (!outraReservaHoje) {
            await tx.quarto.update({
              where: { id: reserva.quartoId },
              data: { status: StatusQuarto.DISPONIVEL },
            });
          }
        }

        return { ok: true as const };
      });

      if (!resultadoReagendamento.ok) {
        return NextResponse.json(
          {
            error: resultadoReagendamento.error,
            field: resultadoReagendamento.field,
          },
          { status: resultadoReagendamento.statusHttp, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    const resultadoStatus = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${session.hotelId}:${reservaInicial.quartoId}`}))`;

      const reserva = await tx.reserva.findFirst({
        where: { id: reservaInicial.id, hotelId: session.hotelId },
        include: { quarto: true },
      });

      if (!reserva) {
        return {
          ok: false as const,
          statusHttp: 404,
          error: 'Reserva não encontrada.',
        };
      }

      if (acao === 'CONFIRMAR_BALCAO') {
        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.CONFIRMADA_BALCAO,
            funcionarioId: session.sub,
          },
        });
        return { ok: true as const };
      }

      if (acao === 'INICIAR_CHECKIN') {
        if (!fnrh) {
          return {
            ok: false as const,
            statusHttp: 400,
            code: 'FICHA_OBRIGATORIA',
            error:
              'O registro completo da Ficha (titular e acompanhantes) é obrigatório para concluir o check-in.',
          };
        }

        if (
          reserva.status !== StatusReserva.TAXA_RESERVA &&
          reserva.status !== StatusReserva.CONFIRMADA_BALCAO
        ) {
          return {
            ok: false as const,
            statusHttp: 409,
            error: 'Esta reserva não está elegível para check-in.',
          };
        }

        if (reserva.quarto.status === StatusQuarto.MANUTENCAO) {
          return {
            ok: false as const,
            statusHttp: 409,
            error: `O quarto ${reserva.quarto.numero} está em manutenção. Libere a manutenção antes de realizar o check-in.`,
          };
        }

        const totalOcupantesFicha = 1 + fnrh.acompanhantes.length;
        if (totalOcupantesFicha > reserva.quarto.capacidade) {
          return {
            ok: false as const,
            statusHttp: 400,
            error: `A quantidade de hóspedes registrados (${totalOcupantesFicha}) excede a capacidade máxima do quarto ${reserva.quarto.numero} (${reserva.quarto.capacidade} pessoa(s)).`,
          };
        }

        const outraEmAndamentoMesmoQuarto = await tx.reserva.findFirst({
          where: {
            hotelId: session.hotelId,
            quartoId: reserva.quartoId,
            id: { not: reserva.id },
            status: StatusReserva.EM_ANDAMENTO,
          },
          select: { codigoLocalizador: true },
        });

        if (outraEmAndamentoMesmoQuarto) {
          return {
            ok: false as const,
            statusHttp: 409,
            error: `O quarto ${reserva.quarto.numero} ainda possui uma estadia ativa (#${outraEmAndamentoMesmoQuarto.codigoLocalizador || 'EM_CURSO'}). Realize o check-out anterior ou transfira de quarto.`,
          };
        }

        const valorTotalNum = roundCurrency(Number(reserva.valorTotal));
        const valorPagoNum = roundCurrency(Number(reserva.valorPago));
        const saldo = roundCurrency(Math.max(0, valorTotalNum - valorPagoNum));

        if (saldo > 0 && (!confirmarQuitacaoSaldo || !metodoSaldo)) {
          return {
            ok: false as const,
            statusHttp: 409,
            code: 'SALDO_PENDENTE_CHECKIN',
            saldoPendente: saldo,
            error: `Check-in bloqueado: o hóspede possui saldo pendente de ${formatBRLServer(saldo)}. Confirme o recebimento na recepção antes de iniciar a estadia.`,
          };
        }

        const docTitularLimpo = normalizarDocumento(
          fnrh.titular.tipoDocumento,
          fnrh.titular.documento
        );
        const cpfMascaradoTitular = mascararDocumentoTitular(
          fnrh.titular.tipoDocumento,
          docTitularLimpo
        );

        await tx.hospedeFnrh.deleteMany({
          where: {
            hotelId: session.hotelId,
            reservaId: reserva.id,
          },
        });

        const registrosFicha = [
          {
            hotelId: session.hotelId,
            reservaId: reserva.id,
            isTitular: true,
            nomeCompleto: fnrh.titular.nomeCompleto,
            tipoDocumento: fnrh.titular.tipoDocumento,
            documento: docTitularLimpo,
            dataNascimento: new Date(`${fnrh.titular.dataNascimento}T12:00:00.000Z`),
            nacionalidade: fnrh.titular.nacionalidade,
            vinculoResponsavel: fnrh.titular.vinculoResponsavel,
            autorizacaoConferida: fnrh.titular.autorizacaoConferida,
            telefone: fnrh.titular.telefone,
            email: fnrh.titular.email,
            cep: fnrh.titular.cep,
            endereco: fnrh.titular.endereco,
            cidade: fnrh.titular.cidade,
            estado: fnrh.titular.estado,
            pais: fnrh.titular.pais,
          },
          ...fnrh.acompanhantes.map((acomp) => ({
            hotelId: session.hotelId,
            reservaId: reserva.id,
            isTitular: false,
            nomeCompleto: acomp.nomeCompleto,
            tipoDocumento: acomp.tipoDocumento,
            documento: normalizarDocumento(acomp.tipoDocumento, acomp.documento),
            dataNascimento: new Date(`${acomp.dataNascimento}T12:00:00.000Z`),
            nacionalidade: acomp.nacionalidade,
            vinculoResponsavel: acomp.vinculoResponsavel,
            autorizacaoConferida: acomp.autorizacaoConferida,
            telefone: acomp.telefone,
            email: acomp.email,
            cep: acomp.cep,
            endereco: acomp.endereco,
            cidade: acomp.cidade,
            estado: acomp.estado,
            pais: acomp.pais,
          })),
        ];

        await tx.hospedeFnrh.createMany({
          data: registrosFicha,
        });

        const valorPagoFinal = Math.max(valorPagoNum, valorTotalNum);

        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.EM_ANDAMENTO,
            checkInReal: new Date(),
            cpfMascarado: cpfMascaradoTitular,
            motivoViagem: fnrh.motivoViagem,
            meioTransporte: fnrh.meioTransporte,
            valorPago: valorPagoFinal,
            funcionarioId: session.sub,
          },
        });

        await tx.quarto.update({
          where: { id: reserva.quartoId },
          data: { status: StatusQuarto.OCUPADO },
        });

        if (saldo > 0 && metodoSaldo) {
          await tx.pagamento.create({
            data: {
              hotelId: session.hotelId,
              reservaId: reserva.id,
              funcionarioId: session.sub,
              valor: saldo,
              tipo:
                valorPagoNum > 0
                  ? TipoPagamento.SALDO_70
                  : TipoPagamento.INTEGRAL,
              metodo: metodoSaldo,
              status: 'APROVADO',
            },
          });
        }

        return { ok: true as const };
      }

      if (acao === 'FINALIZAR_ESTADIA') {
        if (reserva.status !== StatusReserva.EM_ANDAMENTO) {
          return {
            ok: false as const,
            statusHttp: 409,
            error: 'Apenas estadias em andamento podem realizar check-out.',
          };
        }

        const valorTotalNum = roundCurrency(Number(reserva.valorTotal));
        const valorPagoNum = roundCurrency(Number(reserva.valorPago));
        const saldoRestanteCheckout = roundCurrency(
          Math.max(0, valorTotalNum - valorPagoNum)
        );

        if (saldoRestanteCheckout > 0 && (!confirmarQuitacaoSaldo || !metodoSaldo)) {
          return {
            ok: false as const,
            statusHttp: 409,
            code: 'SALDO_PENDENTE_CHECKOUT',
            saldoPendente: saldoRestanteCheckout,
            error: `Saída bloqueada: o hóspede possui saldo pendente de ${formatBRLServer(saldoRestanteCheckout)}. Confirme o recebimento do valor restante antes de concluir o check-out.`,
          };
        }

        const valorPagoFinal = Math.max(valorPagoNum, valorTotalNum);

        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.FINALIZADA,
            checkOutReal: new Date(),
            valorPago: valorPagoFinal,
            funcionarioId: session.sub,
          },
        });

        if (saldoRestanteCheckout > 0 && metodoSaldo) {
          await tx.pagamento.create({
            data: {
              hotelId: session.hotelId,
              reservaId: reserva.id,
              funcionarioId: session.sub,
              valor: saldoRestanteCheckout,
              tipo:
                valorPagoNum > 0
                  ? TipoPagamento.SALDO_70
                  : TipoPagamento.INTEGRAL,
              metodo: metodoSaldo,
              status: 'APROVADO',
            },
          });
        }

        if (reserva.quarto.status !== StatusQuarto.MANUTENCAO) {
          const outrasAtivasQuarto = await tx.reserva.findMany({
            where: {
              hotelId: session.hotelId,
              quartoId: reserva.quartoId,
              id: { not: reserva.id },
              status: {
                in: [
                  StatusReserva.TAXA_RESERVA,
                  StatusReserva.CONFIRMADA_BALCAO,
                  StatusReserva.EM_ANDAMENTO,
                ],
              },
            },
            select: {
              status: true,
              checkInPrevisto: true,
              checkOutPrevisto: true,
            },
          });

          const possuiEmAndamento = outrasAtivasQuarto.some(
            (r) => r.status === StatusReserva.EM_ANDAMENTO
          );
          const possuiChegadaHoje = outrasAtivasQuarto.some((r) => {
            const inKey = r.checkInPrevisto.toISOString().slice(0, 10);
            const outKey = r.checkOutPrevisto.toISOString().slice(0, 10);
            return inKey <= hojeKey && outKey > hojeKey;
          });

          await tx.quarto.update({
            where: { id: reserva.quartoId },
            data: {
              status: possuiEmAndamento
                ? StatusQuarto.OCUPADO
                : possuiChegadaHoje
                  ? StatusQuarto.RESERVADO
                  : StatusQuarto.DISPONIVEL,
            },
          });
        }

        return { ok: true as const };
      }

      if (acao === 'CANCELAR') {
        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.CANCELADA,
            funcionarioId: session.sub,
          },
        });

        if (reserva.status === StatusReserva.EM_ANDAMENTO) {
          await tx.quarto.update({
            where: { id: reserva.quartoId },
            data: { status: StatusQuarto.DISPONIVEL },
          });
        }
      }

      return { ok: true as const };
    });

    if (!resultadoStatus.ok) {
      return NextResponse.json(
        {
          error: resultadoStatus.error,
          code: 'code' in resultadoStatus ? resultadoStatus.code : undefined,
          saldoPendente:
            'saldoPendente' in resultadoStatus
              ? resultadoStatus.saldoPendente
              : undefined,
        },
        { status: resultadoStatus.statusHttp, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/reservas] Erro:', error);
    return NextResponse.json(
      { error: 'Erro ao atualizar reserva.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}