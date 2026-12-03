import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { CargoFuncionario } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import {
  createFuncionarioSchema,
  toggleFuncionarioSchema,
} from '@/schemas/admin.schema';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session || session.cargo !== CargoFuncionario.ADMIN) {
      return NextResponse.json(
        { error: 'Apenas administradores podem gerenciar funcionários.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createFuncionarioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const { nome, usuario, senha, cargo } = parsed.data;
    const senhaHash = await bcrypt.hash(senha, 10);

    await prisma.funcionario.create({
      data: {
        hotelId: session.hotelId,
        nome,
        usuario,
        senhaHash,
        cargo,
        ativo: true,
      },
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/[slug]/funcionarios] Erro:', error);
    return NextResponse.json(
      { error: 'Não foi possível cadastrar. Verifique se o nome de usuário já está em uso neste hotel.' },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);
    if (!session || session.cargo !== CargoFuncionario.ADMIN) {
      return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = toggleFuncionarioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
    }

    if (parsed.data.id === session.sub && !parsed.data.ativo) {
      return NextResponse.json(
        { error: 'Você não pode desativar sua própria conta.' },
        { status: 400 }
      );
    }

    await prisma.funcionario.updateMany({
      where: { id: parsed.data.id, hotelId: session.hotelId },
      data: { ativo: parsed.data.ativo },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/admin/[slug]/funcionarios] Erro:', error);
    return NextResponse.json({ error: 'Erro ao atualizar funcionário.' }, { status: 500 });
  }
}