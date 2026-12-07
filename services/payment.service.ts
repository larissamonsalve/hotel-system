import crypto from 'crypto';
import { MetodoPagamento, OrigemReserva, StatusReserva, TipoPagamento } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getMercadoPagoPaymentClient } from '@/lib/mercadopago';
import { generateVoucherPdf } from '@/lib/pdf-voucher';
import { sendReservationConfirmationEmail } from '@/lib/mail';
import { CreatePaymentDTO } from '@/schemas/payment.schema';

export class PaymentDomainError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

interface MercadoPagoCauseItem {
  code?: number | string;
  description?: string;
}

const JANELA_REUSO_RASCUNHO_MS = 2 * 60 * 60 * 1000; // 2 horas

function generateLocalizerCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'HS';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function maskCpf(cpfDigits: string): string {
  const lastTwo = cpfDigits.slice(-2);
  return `•••.•••.•••-${lastTwo}`;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function calcularTaxaReservaSegura(valorTotal: number): number {
  if (valorTotal <= 0) return 0;
  return Math.min(valorTotal, Math.max(0.01, roundCurrency(valorTotal * 0.3)));
}

function parseIsoDateNoonUTC(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00.000Z`);
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatDateBR(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatMercadoPagoExpiration(minutesAhead = 30): string {
  const targetMs = Date.now() + minutesAhead * 60 * 1000;
  const brtDate = new Date(targetMs - 3 * 60 * 60 * 1000);
  return `${brtDate.toISOString().slice(0, 23)}-03:00`;
}

function extractMercadoPagoErrorInfo(error: unknown): {
  status: number;
  message: string;
  causes: MercadoPagoCauseItem[];
} {
  if (typeof error !== 'object' || error === null) {
    return { status: 500, message: '', causes: [] };
  }

  const errObj = error as {
    status?: unknown;
    message?: unknown;
    cause?: unknown;
    causes?: unknown;
  };

  const status = typeof errObj.status === 'number' ? errObj.status : 500;
  const message = typeof errObj.message === 'string' ? errObj.message : '';
  const rawCauses = Array.isArray(errObj.causes)
    ? errObj.causes
    : Array.isArray(errObj.cause)
      ? errObj.cause
      : [];

  const causes: MercadoPagoCauseItem[] = rawCauses
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      code:
        typeof item.code === 'number' || typeof item.code === 'string'
          ? item.code
          : undefined,
      description: typeof item.description === 'string' ? item.description : undefined,
    }));

  return { status, message, causes };
}

export class PaymentService {
  async criarPagamentoSinal(slug: string, dto: CreatePaymentDTO) {
    const hotel = await prisma.hotel.findUnique({
      where: { slug, ativo: true },
      select: { id: true, slug: true, nome: true },
    });

    if (!hotel) {
      throw new PaymentDomainError('Estabelecimento não encontrado.', 404);
    }

    const emailNormalizado = dto.email.trim().toLowerCase();

    const [lead, quarto, otpSessao] = await Promise.all([
      prisma.lead.findFirst({
        where: {
          hotelId: hotel.id,
          email: { equals: emailNormalizado, mode: 'insensitive' },
        },
      }),
      prisma.quarto.findFirst({
        where: { id: dto.quartoId, hotelId: hotel.id },
      }),
      prisma.otp.findUnique({
        where: {
          hotelId_email: {
            hotelId: hotel.id,
            email: emailNormalizado,
          },
        },
        select: {
          utilizado: true,
          nomeTemp: true,
          whatsappTemp: true,
          expiraEm: true,
        },
      }),
    ]);

    if (!lead) {
      throw new PaymentDomainError('Cadastro do hóspede não encontrado.', 404);
    }

    if (!lead.emailValidado) {
      throw new PaymentDomainError(
        'É obrigatório verificar seu e-mail antes de prosseguir para o pagamento.',
        403
      );
    }

    if (!quarto) {
      throw new PaymentDomainError('Acomodação não encontrada para este hotel.', 404);
    }

    const checkInDate = parseIsoDateNoonUTC(dto.checkIn);
    const checkOutDate = parseIsoDateNoonUTC(dto.checkOut);
    const diffMs = checkOutDate.getTime() - checkInDate.getTime();
    const qtdDiarias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (qtdDiarias <= 0 || qtdDiarias > 60) {
      throw new PaymentDomainError('Período de hospedagem inválido.', 400);
    }

    const conflito = await prisma.reserva.findFirst({
      where: {
        hotelId: hotel.id,
        quartoId: quarto.id,
        status: {
          in: [
            StatusReserva.TAXA_RESERVA,
            StatusReserva.CONFIRMADA_BALCAO,
            StatusReserva.EM_ANDAMENTO,
          ],
        },
        checkInPrevisto: { lt: checkOutDate },
        checkOutPrevisto: { gt: checkInDate },
      },
      select: { id: true },
    });

    if (conflito) {
      throw new PaymentDomainError(
        'Esta acomodação não está mais disponível para as datas selecionadas.',
        409
      );
    }

    const valorDiaria = Number(quarto.valorDiaria);
    const valorTotal = roundCurrency(valorDiaria * qtdDiarias);
    const valorTaxaReserva = calcularTaxaReservaSegura(valorTotal);

    const cpfLimpo = (dto.cpf || '').replace(/\D/g, '');
    const cpfMascarado = cpfLimpo.length === 11 ? maskCpf(cpfLimpo) : null;

    const otpRecenteValidado =
      Boolean(otpSessao?.utilizado) &&
      otpSessao !== null &&
      Date.now() - otpSessao.expiraEm.getTime() <= JANELA_REUSO_RASCUNHO_MS;
    
    if (!otpRecenteValidado) {
      throw new PaymentDomainError(
        'Sua verificação de e-mail expirou ou ainda não foi concluída. Confirme o código enviado ao seu e-mail.',
        403
      );
    }

    const hospedeNomeSnapshot =
      (otpRecenteValidado && otpSessao?.nomeTemp ? otpSessao.nomeTemp : lead.nome).trim();
    const hospedeEmailSnapshot = lead.email;
    const hospedeWhatsappSnapshot =
      otpRecenteValidado && otpSessao?.whatsappTemp
        ? otpSessao.whatsappTemp
        : lead.whatsapp;

    // Reaproveita rascunho PENDENTE recente para não poluir o painel com duplicatas/canceladas
    const limiteReuso = new Date(Date.now() - JANELA_REUSO_RASCUNHO_MS);
    const rascunhoExistente = await prisma.reserva.findFirst({
      where: {
        hotelId: hotel.id,
        leadId: lead.id,
        quartoId: quarto.id,
        origem: OrigemReserva.ONLINE,
        status: StatusReserva.PENDENTE,
        criadoEm: { gte: limiteReuso },
        pagamentos: {
          none: { status: 'APROVADO' },
        },
      },
      orderBy: { criadoEm: 'desc' },
    });

    let reserva;
    let codigoLocalizador: string;

    if (rascunhoExistente && rascunhoExistente.codigoLocalizador) {
      codigoLocalizador = rascunhoExistente.codigoLocalizador;
      reserva = await prisma.reserva.update({
        where: { id: rascunhoExistente.id },
        data: {
          ...(cpfMascarado ? { cpfMascarado } : {}),
          hospedeNome: hospedeNomeSnapshot,
          hospedeEmail: hospedeEmailSnapshot,
          hospedeWhatsapp: hospedeWhatsappSnapshot,
          checkInPrevisto: checkInDate,
          checkOutPrevisto: checkOutDate,
          valorTotal,
        },
      });
    } else {
      codigoLocalizador = generateLocalizerCode();
      const existente = await prisma.reserva.findUnique({
        where: { codigoLocalizador },
        select: { id: true },
      });
      if (existente) {
        codigoLocalizador = `${generateLocalizerCode()}${crypto.randomInt(10, 99)}`;
      }

      reserva = await prisma.reserva.create({
        data: {
          hotelId: hotel.id,
          codigoLocalizador,
          cpfMascarado,
          hospedeNome: hospedeNomeSnapshot,
          hospedeEmail: hospedeEmailSnapshot,
          hospedeWhatsapp: hospedeWhatsappSnapshot,
          origem: OrigemReserva.ONLINE,
          status: StatusReserva.PENDENTE,
          leadId: lead.id,
          quartoId: quarto.id,
          checkInPrevisto: checkInDate,
          checkOutPrevisto: checkOutDate,
          valorTotal,
          valorPago: 0,
        },
      });
    }

    const paymentClient = getMercadoPagoPaymentClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/^["']|["']$/g, '');
    const notificationUrl =
      appUrl && appUrl.startsWith('https://') && !appUrl.includes('localhost')
        ? `${appUrl.replace(/\/$/, '')}/api/webhooks/mercadopago`
        : undefined;

    const nomePartes = hospedeNomeSnapshot.split(/\s+/);
    const firstName = nomePartes[0] || 'Hospede';
    const lastName = nomePartes.slice(1).join(' ') || 'Reserva';

    const rawAccessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '')
      .trim()
      .replace(/^["']|["']$/g, '');
    const isSandbox = rawAccessToken.startsWith('TEST-');
    const configuredTestEmail = process.env.MERCADOPAGO_TEST_PAYER_EMAIL?.trim().replace(
      /^["']|["']$/g,
      ''
    );

    const payerEmail = isSandbox
      ? configuredTestEmail || hospedeEmailSnapshot
      : hospedeEmailSnapshot;

    const mpBaseBody = {
      transaction_amount: valorTaxaReserva,
      description: `Taxa de reserva 30% - ${quarto.tipo} (${hotel.nome}) #${codigoLocalizador}`,
      external_reference: reserva.id,
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
      payer: {
        email: payerEmail,
        first_name: firstName,
        last_name: lastName,
        ...(cpfLimpo.length === 11
          ? {
              identification: {
                type: 'CPF',
                number: cpfLimpo,
              },
            }
          : {}),
      },
    };

    try {
      const pixExpiration = formatMercadoPagoExpiration(30);

      const mpBody =
        dto.metodo === 'PIX'
          ? {
              ...mpBaseBody,
              payment_method_id: 'pix',
              date_of_expiration: pixExpiration,
            }
          : {
              ...mpBaseBody,
              token: dto.token,
              payment_method_id: dto.paymentMethodId?.trim().toLowerCase(),
              installments: Number(dto.installments) || 1,
              ...(dto.issuerId &&
              Number.isInteger(Number(dto.issuerId)) &&
              Number(dto.issuerId) > 0
                ? { issuer_id: Number(dto.issuerId) }
                : {}),
            };

      const mpResponse = await paymentClient.create({
        body: mpBody,
        requestOptions: {
          idempotencyKey: `pay-${reserva.id}-${dto.metodo}-${crypto.randomUUID()}`,
        },
      });

      const mpId = mpResponse.id ? String(mpResponse.id) : null;
      if (!mpId) {
        throw new Error('Resposta do gateway sem identificador da transação.');
      }

      await prisma.pagamento.create({
        data: {
          hotelId: hotel.id,
          reservaId: reserva.id,
          valor: valorTaxaReserva,
          tipo: TipoPagamento.SINAL_30,
          metodo:
            dto.metodo === 'PIX' ? MetodoPagamento.PIX : MetodoPagamento.CARTAO_CREDITO,
          status: 'PENDENTE',
          referenciaExt: mpId,
        },
      });

      if (dto.metodo === 'PIX') {
        const txData = mpResponse.point_of_interaction?.transaction_data;

        return {
          reservaId: reserva.id,
          codigoLocalizador,
          status: 'PENDENTE' as const,
          metodo: 'PIX' as const,
          valorTaxaReserva,
          pix: {
            qrCode: txData?.qr_code || '',
            qrCodeBase64: txData?.qr_code_base64 || '',
            expiresAt: mpResponse.date_of_expiration || null,
          },
        };
      }

      const resultado = await this.sincronizarPagamentoComMercadoPago(mpId);

      if (resultado.status === 'REJEITADO' || resultado.status === 'CANCELADO') {
        throw new PaymentDomainError(
          'Pagamento recusado pela operadora do cartão. Verifique os dados ou tente pagar via Pix.',
          402
        );
      }

      return {
        reservaId: reserva.id,
        codigoLocalizador,
        status: resultado.status,
        metodo: 'CARTAO_CREDITO' as const,
        valorTaxaReserva,
      };
    } catch (error) {
      if (error instanceof PaymentDomainError) {
        throw error;
      }

      console.error('[PaymentService.criarPagamentoSinal] Erro no gateway de pagamento:', error);

      const mpErr = extractMercadoPagoErrorInfo(error);
      const causeCodes = mpErr.causes.map((c) => String(c.code ?? ''));
      const combinedText = `${mpErr.message} ${mpErr.causes
        .map((c) => c.description ?? '')
        .join(' ')}`.toLowerCase();

      if (
        causeCodes.includes('2060') ||
        causeCodes.includes('4390') ||
        combinedText.includes('same user') ||
        combinedText.includes('collector') ||
        combinedText.includes('payer email forbidden')
      ) {
        throw new PaymentDomainError(
          'O Mercado Pago não permite pagamento usando o mesmo CPF, e-mail ou conta do titular recebedor. Teste com os dados de outra pessoa.',
          400
        );
      }

      if (
        causeCodes.includes('13253') ||
        combinedText.includes('financial identity') ||
        combinedText.includes('pix key')
      ) {
        throw new PaymentDomainError(
          'A conta recebedora do Mercado Pago precisa ter uma chave Pix ativa cadastrada no aplicativo.',
          400
        );
      }

      if (
        combinedText.includes('transaction_amount') ||
        combinedText.includes('cannot pay an amount lower') ||
        combinedText.includes('minimum')
      ) {
        throw new PaymentDomainError(
          'Valor abaixo do mínimo permitido pela operadora para cartão de crédito (mínimo de ~R$ 1,00). Para centavos, utilize o Pix.',
          400
        );
      }

      if (mpErr.status === 400 || mpErr.status === 403) {
        throw new PaymentDomainError(
          'Dados de pagamento inválidos ou recusados. Verifique os dados informados.',
          400
        );
      }

      throw new PaymentDomainError(
        'Não foi possível processar o pagamento no momento. Tente novamente em instantes.',
        502
      );
    }
  }

  async sincronizarPagamentoComMercadoPago(mpPaymentId: string) {
    const paymentClient = getMercadoPagoPaymentClient();

    let mpPayment;
    try {
      mpPayment = await paymentClient.get({ id: mpPaymentId });
    } catch (error) {
      const mpErrorStatus =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: number }).status)
          : 500;

      if (mpErrorStatus === 404) {
        return { found: false, status: 'NAO_ENCONTRADO' as const };
      }
      throw error;
    }

    const mpStatus = mpPayment.status;
    const externalRef = mpPayment.external_reference;

    // Prioriza busca exata pelo ID da transação no Mercado Pago para evitar colisão entre tentativas
    const includeReservaCompleta = {
      reserva: {
        include: {
          hotel: true,
          lead: true,
          quarto: true,
        },
      },
    } as const;

    let pagamento = await prisma.pagamento.findUnique({
      where: { referenciaExt: String(mpPaymentId) },
      include: includeReservaCompleta,
    });

    if (!pagamento && externalRef) {
      pagamento = await prisma.pagamento.findFirst({
        where: { reservaId: externalRef },
        orderBy: { criadoEm: 'desc' },
        include: includeReservaCompleta,
      });
    }

    if (!pagamento) {
      return { found: false, status: 'NAO_ENCONTRADO' as const };
    }

    if (mpStatus === 'approved') {
      const shouldSendEmail = await prisma.$transaction(async (tx) => {
        const updated = await tx.pagamento.updateMany({
          where: {
            id: pagamento.id,
            status: { not: 'APROVADO' },
          },
          data: {
            status: 'APROVADO',
            referenciaExt: String(mpPaymentId),
          },
        });

        if (updated.count === 0) {
          return false;
        }

        // Invalida eventuais outras tentativas pendentes da mesma reserva
        await tx.pagamento.updateMany({
          where: {
            reservaId: pagamento.reservaId,
            id: { not: pagamento.id },
            status: 'PENDENTE',
          },
          data: { status: 'CANCELADO' },
        });

        await tx.reserva.update({
          where: { id: pagamento.reservaId },
          data: {
            status: StatusReserva.TAXA_RESERVA,
            valorPago: pagamento.valor,
          },
        });

        return true;
      });

      if (shouldSendEmail) {
        await this.enviarEmailConfirmacaoComVoucher(pagamento);
      }

      return {
        found: true,
        status: 'APROVADO' as const,
        codigoLocalizador: pagamento.reserva.codigoLocalizador,
      };
    }

    if (mpStatus === 'rejected' || mpStatus === 'cancelled' || mpStatus === 'refunded') {
      const novoStatusPagamento = mpStatus === 'rejected' ? 'REJEITADO' : 'CANCELADO';

      await prisma.$transaction(async (tx) => {
        await tx.pagamento.updateMany({
          where: {
            id: pagamento.id,
            status: 'PENDENTE',
          },
          data: { status: novoStatusPagamento },
        });

        // Só marca a reserva como CANCELADA se for estorno de uma reserva já aprovada anteriormente
        if (mpStatus === 'refunded') {
          await tx.reserva.updateMany({
            where: {
              id: pagamento.reservaId,
              status: StatusReserva.TAXA_RESERVA,
            },
            data: { status: StatusReserva.CANCELADA },
          });
        }
      });

      return {
        found: true,
        status: novoStatusPagamento as 'REJEITADO' | 'CANCELADO',
        codigoLocalizador: pagamento.reserva.codigoLocalizador,
      };
    }

    return {
      found: true,
      status: 'PENDENTE' as const,
      codigoLocalizador: pagamento.reserva.codigoLocalizador,
    };
  }

  private async enviarEmailConfirmacaoComVoucher(pagamento: {
    valor: unknown;
    metodo: MetodoPagamento;
    reserva: {
      codigoLocalizador: string | null;
      cpfMascarado: string | null;
      hospedeNome: string | null;
      hospedeEmail: string | null;
      checkInPrevisto: Date;
      checkOutPrevisto: Date;
      valorTotal: unknown;
      hotel: {
        slug: string;
        nome: string;
        endereco: string | null;
        telefone: string | null;
        corPrincipal: string;
        corSecundaria: string;
      };
      lead: {
        nome: string;
        email: string;
      };
      quarto: {
        tipo: string;
        capacidade: number;
      };
    };
  }) {
    try {
      const { reserva } = pagamento;
      const codigoLocalizador = reserva.codigoLocalizador || 'RESERVA';
      const hospedeNome = reserva.hospedeNome || reserva.lead.nome;
      const hospedeEmail = reserva.hospedeEmail || reserva.lead.email;
      const valorTotal = Number(reserva.valorTotal);
      const valorPago = Number(pagamento.valor);
      const saldoRestante = Math.max(0, roundCurrency(valorTotal - valorPago));

      const diffMs =
        reserva.checkOutPrevisto.getTime() - reserva.checkInPrevisto.getTime();
      const qtdDiarias = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      const metodoLabel =
        pagamento.metodo === MetodoPagamento.PIX ? 'Pix' : 'Cartão de Crédito';

      const pdfBuffer = await generateVoucherPdf({
        codigoLocalizador,
        hotelNome: reserva.hotel.nome,
        hotelEndereco: reserva.hotel.endereco,
        hotelTelefone: reserva.hotel.telefone,
        corPrincipal: reserva.hotel.corPrincipal,
        corSecundaria: reserva.hotel.corSecundaria,
        hospedeNome,
        hospedeEmail,
        cpfMascarado: reserva.cpfMascarado,
        quartoTipo: reserva.quarto.tipo,
        capacidade: reserva.quarto.capacidade,
        checkIn: reserva.checkInPrevisto,
        checkOut: reserva.checkOutPrevisto,
        qtdDiarias,
        valorTotal,
        valorPago,
        saldoRestante,
        metodoPagamento: metodoLabel,
        dataConfirmacao: new Date(),
      });

      const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000')
        .trim()
        .replace(/^["']|["']$/g, '')
        .replace(/\/$/, '');
      const voucherUrl = `${baseUrl}/h/${reserva.hotel.slug}/confirmacao?codigo=${encodeURIComponent(codigoLocalizador)}&email=${encodeURIComponent(hospedeEmail)}`;

      await sendReservationConfirmationEmail({
        to: hospedeEmail,
        hospedeNome,
        codigoLocalizador,
        hotelNome: reserva.hotel.nome,
        hotelEndereco: reserva.hotel.endereco,
        corPrincipal: reserva.hotel.corPrincipal,
        corSecundaria: reserva.hotel.corSecundaria,
        quartoTipo: reserva.quarto.tipo,
        checkInLabel: formatDateBR(reserva.checkInPrevisto),
        checkOutLabel: formatDateBR(reserva.checkOutPrevisto),
        valorPagoLabel: formatBRL(valorPago),
        saldoRestanteLabel: formatBRL(saldoRestante),
        metodoLabel,
        voucherUrl,
        pdfBuffer,
      });
    } catch (emailError) {
      console.error('[PaymentService] Falha ao enviar e-mail de confirmação:', emailError);
    }
  }
}