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
import {
  createReservaBalcaoSchema,
  updateReservaStatusSchema,
} from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

function generateLocalizer(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'HB';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createReservaBalcaoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const dto = parsed.data;
    const checkInDate = new Date(`${dto.checkIn}T12:00:00.000Z`);
    const checkOutDate = new Date(`${dto.checkOut}T12:00:00.000Z`);
    const qtdDiarias = Math.ceil(
      (checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (qtdDiarias <= 0 || qtdDiarias > 60) {
      return NextResponse.json({ error: 'Período de estadia inválido.' }, { status: 400 });
    }

    const quarto = await prisma.quarto.findFirst({
      where: { id: dto.quartoId, hotelId: session.hotelId },
    });

    if (!quarto) {
      return NextResponse.json({ error: 'Acomodação não encontrada.' }, { status: 404 });
    }

    const conflito = await prisma.reserva.findFirst({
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
        checkInPrevisto: { lt: checkOutDate },
        checkOutPrevisto: { gt: checkInDate },
      },
      select: { id: true },
    });

    if (conflito) {
      return NextResponse.json(
        { error: 'Este quarto já possui reserva ativa para as datas escolhidas.' },
        { status: 409 }
      );
    }

    const valorTotal = Math.round(Number(quarto.valorDiaria) * qtdDiarias * 100) / 100;
    const valorPago = dto.pagoIntegralNoAto ? valorTotal : 0;
    const codigoLocalizador = generateLocalizer();

    await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.upsert({
        where: {
          hotelId_email: {
            hotelId: session.hotelId,
            email: dto.email,
          },
        },
        update: {
          nome: dto.nome,
          whatsapp: dto.whatsapp.replace(/\D/g, ''),
          emailValidado: true,
        },
        create: {
          hotelId: session.hotelId,
          nome: dto.nome,
          email: dto.email,
          whatsapp: dto.whatsapp.replace(/\D/g, ''),
          emailValidado: true,
        },
      });

      const reserva = await tx.reserva.create({
        data: {
          hotelId: session.hotelId,
          codigoLocalizador,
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
    });

    return NextResponse.json({ success: true, codigoLocalizador }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/[slug]/reservas] Erro:', error);
    return NextResponse.json({ error: 'Erro ao criar reserva de balcão.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateReservaStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const { reservaId, acao, metodoSaldo } = parsed.data;

    const reserva = await prisma.reserva.findFirst({
      where: { id: reservaId, hotelId: session.hotelId },
    });

    if (!reserva) {
      return NextResponse.json({ error: 'Reserva não encontrada.' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (acao === 'CONFIRMAR_BALCAO') {
        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.CONFIRMADA_BALCAO,
            funcionarioId: session.sub,
          },
        });
      } else if (acao === 'INICIAR_CHECKIN') {
        const saldo = Math.max(
          0,
          Math.round((Number(reserva.valorTotal) - Number(reserva.valorPago)) * 100) / 100
        );

        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.EM_ANDAMENTO,
            checkInReal: new Date(),
            valorPago: reserva.valorTotal,
            funcionarioId: session.sub,
          },
        });

        await tx.quarto.update({
          where: { id: reserva.quartoId },
          data: { status: StatusQuarto.OCUPADO },
        });

        if (saldo > 0) {
          await tx.pagamento.create({
            data: {
              hotelId: session.hotelId,
              reservaId: reserva.id,
              funcionarioId: session.sub,
              valor: saldo,
              tipo:
                Number(reserva.valorPago) > 0
                  ? TipoPagamento.SALDO_70
                  : TipoPagamento.INTEGRAL,
              metodo: metodoSaldo || 'PIX',
              status: 'APROVADO',
            },
          });
        }
      } else if (acao === 'FINALIZAR_ESTADIA') {
        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.FINALIZADA,
            checkOutReal: new Date(),
            funcionarioId: session.sub,
          },
        });

        await tx.quarto.update({
          where: { id: reserva.quartoId },
          data: { status: StatusQuarto.DISPONIVEL },
        });
      } else if (acao === 'CANCELAR') {
        await tx.reserva.update({
          where: { id: reserva.id },
          data: {
            status: StatusReserva.CANCELADA,
            funcionarioId: session.sub,
          },
        });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/reservas] Erro:', error);
    return NextResponse.json({ error: 'Erro ao atualizar reserva.' }, { status: 500 });
  }
}