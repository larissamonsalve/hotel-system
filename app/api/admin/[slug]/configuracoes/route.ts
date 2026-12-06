import { NextResponse } from 'next/server';
import { CargoFuncionario } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { updateHotelConfigSchema } from '@/schemas/admin.schema';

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
    if (!session || session.cargo !== CargoFuncionario.ADMIN) {
      return NextResponse.json(
        { error: 'Apenas administradores podem alterar configurações do hotel.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateHotelConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const hotelAtual = await prisma.hotel.findUnique({
      where: { id: session.hotelId },
      select: { logoUrl: true },
    });

    const dto = parsed.data;
    await prisma.hotel.update({
      where: { id: session.hotelId },
      data: {
        nome: dto.nome,
        telefone: dto.telefone || null,
        endereco: dto.endereco || null,
        logoUrl: hotelAtual?.logoUrl ?? null,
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