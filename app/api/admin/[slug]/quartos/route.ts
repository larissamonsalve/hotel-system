import { NextResponse } from 'next/server';
import { CargoFuncionario } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { upsertQuartoSchema } from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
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

export async function POST(request: Request, context: RouteContext) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Origem da requisição não permitida.' },
        { status: 403 }
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    if (!checkRateLimit(`admin-quartos-post:${ip}`, 30, 60000)) {
      return NextResponse.json(
        { error: 'Muitas solicitações. Aguarde um instante.' },
        { status: 429 }
      );
    }

    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    if (session.cargo !== CargoFuncionario.ADMIN) {
      return NextResponse.json(
        { error: 'Apenas administradores podem cadastrar acomodações e tarifas.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = upsertQuartoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const dto = parsed.data;
    const quartoExistente = await prisma.quarto.findUnique({
      where: {
        hotelId_numero: {
          hotelId: session.hotelId,
          numero: dto.numero,
        },
      },
      select: { id: true },
    });

    if (quartoExistente) {
      return NextResponse.json(
        { error: `Já existe um quarto de número ${dto.numero} neste estabelecimento.` },
        { status: 409 }
      );
    }

    const quarto = await prisma.quarto.create({
      data: {
        hotelId: session.hotelId,
        numero: dto.numero,
        tipo: dto.tipo,
        capacidade: dto.capacidade,
        valorDiaria: dto.valorDiaria,
        status: dto.status,
        descricao: dto.descricao || null,
        imagemUrl: null,
      },
    });

    return NextResponse.json({ success: true, id: quarto.id }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/[slug]/quartos] Erro:', error);
    return NextResponse.json(
      { error: 'Não foi possível criar o quarto.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Origem da requisição não permitida.' },
        { status: 403 }
      );
    }

    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = upsertQuartoSchema.safeParse(body);
    if (!parsed.success || !parsed.data.id) {
      return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
    }

    const dto = parsed.data;
    const quartoAtual = await prisma.quarto.findFirst({
      where: { id: dto.id, hotelId: session.hotelId },
    });

    if (!quartoAtual) {
      return NextResponse.json({ error: 'Quarto não encontrado.' }, { status: 404 });
    }

    if (session.cargo !== CargoFuncionario.ADMIN) {
      await prisma.quarto.update({
        where: { id: quartoAtual.id },
        data: { status: dto.status },
      });
      return NextResponse.json({ success: true });
    }

    if (dto.numero !== quartoAtual.numero) {
      const duplicado = await prisma.quarto.findUnique({
        where: {
          hotelId_numero: {
            hotelId: session.hotelId,
            numero: dto.numero,
          },
        },
        select: { id: true },
      });

      if (duplicado && duplicado.id !== quartoAtual.id) {
        return NextResponse.json(
          { error: `Já existe outro quarto de número ${dto.numero} neste hotel.` },
          { status: 409 }
        );
      }
    }

    await prisma.quarto.update({
      where: { id: quartoAtual.id },
      data: {
        numero: dto.numero,
        tipo: dto.tipo,
        capacidade: dto.capacidade,
        valorDiaria: dto.valorDiaria,
        status: dto.status,
        descricao: dto.descricao || null,
        imagemUrl: quartoAtual.imagemUrl,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/quartos] Erro:', error);
    return NextResponse.json({ error: 'Erro ao atualizar quarto.' }, { status: 500 });
  }
}