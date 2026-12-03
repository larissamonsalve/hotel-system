import { NextResponse } from 'next/server';
import { CargoFuncionario } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { upsertQuartoSchema } from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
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

    const body = await request.json();
    const parsed = upsertQuartoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const dto = parsed.data;
    const quarto = await prisma.quarto.create({
      data: {
        hotelId: session.hotelId,
        numero: dto.numero,
        tipo: dto.tipo,
        capacidade: dto.capacidade,
        valorDiaria: dto.valorDiaria,
        status: dto.status,
        descricao: dto.descricao || null,
        imagemUrl: dto.imagemUrl || null,
      },
    });

    return NextResponse.json({ success: true, id: quarto.id }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/[slug]/quartos] Erro:', error);
    return NextResponse.json(
      { error: 'Não foi possível criar o quarto. Verifique se o número já existe.' },
      { status: 400 }
    );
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

    // Recepcionista só pode alterar status físico; tarifas exigem ADMIN
    if (session.cargo !== CargoFuncionario.ADMIN) {
      await prisma.quarto.update({
        where: { id: quartoAtual.id },
        data: { status: dto.status },
      });
      return NextResponse.json({ success: true });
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
        imagemUrl: dto.imagemUrl || null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/quartos] Erro:', error);
    return NextResponse.json({ error: 'Erro ao atualizar quarto.' }, { status: 500 });
  }
}