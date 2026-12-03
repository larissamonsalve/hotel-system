import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { adminLoginSchema } from '@/schemas/admin.schema';
import {
  ADMIN_COOKIE_NAME,
  getAdminCookieOptions,
  signAdminToken,
} from '@/lib/admin-auth';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for') ?? '127.0.0.1';
    if (!checkRateLimit(`admin-login:${ip}`, 5, 60000)) {
      return NextResponse.json(
        { error: 'Muitas tentativas de login. Aguarde 1 minuto.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = adminLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Credenciais inválidas.' },
        { status: 400 }
      );
    }

    const { slug, usuario, senha } = parsed.data;

    const hotel = await prisma.hotel.findUnique({
      where: { slug, ativo: true },
      select: { id: true, slug: true },
    });

    if (!hotel) {
      return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 });
    }

    const funcionario = await prisma.funcionario.findUnique({
      where: {
        hotelId_usuario: {
          hotelId: hotel.id,
          usuario,
        },
      },
    });

    if (!funcionario || !funcionario.ativo) {
      return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 });
    }

    const senhaValida = await bcrypt.compare(senha, funcionario.senhaHash);
    if (!senhaValida) {
      return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 });
    }

    const token = await signAdminToken({
      sub: funcionario.id,
      hotelId: hotel.id,
      slug: hotel.slug,
      nome: funcionario.nome,
      usuario: funcionario.usuario,
      cargo: funcionario.cargo,
    });

    const response = NextResponse.json({
      success: true,
      redirectUrl: `/admin/${hotel.slug}`,
    });

    response.cookies.set(ADMIN_COOKIE_NAME, token, getAdminCookieOptions());
    return response;
  } catch (error) {
    console.error('[POST /api/admin/auth/login] Erro interno:', error);
    return NextResponse.json({ error: 'Erro interno ao autenticar.' }, { status: 500 });
  }
}