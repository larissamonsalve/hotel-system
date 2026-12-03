import { NextResponse } from 'next/server';
import { CargoFuncionario } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { updateHotelConfigSchema } from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session || session.cargo !== CargoFuncionario.ADMIN) {
      return NextResponse.json(
        { error: 'Apenas administradores podem alterar parâmetros do hotel.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateHotelConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const dto = parsed.data;
    await prisma.hotel.update({
      where: { id: session.hotelId },
      data: {
        nome: dto.nome,
        telefone: dto.telefone || null,
        endereco: dto.endereco || null,
        logoUrl: dto.logoUrl || null,
        corPrincipal: dto.corPrincipal,
        corSecundaria: dto.corSecundaria,
        politicaCancelamento: dto.politicaCancelamento || null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/configuracoes] Erro:', error);
    return NextResponse.json({ error: 'Erro ao salvar configurações.' }, { status: 500 });
  }
}