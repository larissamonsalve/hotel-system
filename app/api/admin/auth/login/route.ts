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

const DUMMY_BCRYPT_HASH =
  '$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
};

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

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSameOrigin(request)) {
      return NextResponse.json(
        { error: 'Origem da requisição não permitida.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { error: 'Formato de requisição inválido.' },
        { status: 415, headers: NO_STORE_HEADERS }
      );
    }

    const forwardedFor = request.headers.get('x-forwarded-for');
    const ip = forwardedFor ? forwardedFor.split(',')[0].trim() : '127.0.0.1';

    if (!checkRateLimit(`admin-login:ip:${ip}`, 8, 60000)) {
      return NextResponse.json(
        { error: 'Muitas tentativas de login. Aguarde 1 minuto.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = adminLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Credenciais inválidas.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { slug, usuario, senha, lembrarMe = true } = parsed.data;

    if (!checkRateLimit(`admin-login:acct:${slug}:${usuario}`, 5, 60000)) {
      return NextResponse.json(
        { error: 'Muitas tentativas para este usuário. Aguarde 1 minuto.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const hotel = await prisma.hotel.findUnique({
      where: { slug, ativo: true },
      select: { id: true, slug: true },
    });

    if (!hotel) {
      await bcrypt.compare(senha, DUMMY_BCRYPT_HASH);
      return NextResponse.json(
        { error: 'Usuário ou senha incorretos.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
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
      await bcrypt.compare(senha, DUMMY_BCRYPT_HASH);
      return NextResponse.json(
        { error: 'Usuário ou senha incorretos.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const senhaValida = await bcrypt.compare(senha, funcionario.senhaHash);
    if (!senhaValida) {
      return NextResponse.json(
        { error: 'Usuário ou senha incorretos.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const token = await signAdminToken({
      sub: funcionario.id,
      hotelId: hotel.id,
      slug: hotel.slug,
      nome: funcionario.nome,
      usuario: funcionario.usuario,
      cargo: funcionario.cargo,
    });

    const response = NextResponse.json(
      {
        success: true,
        redirectUrl: `/admin/${hotel.slug}`,
      },
      { headers: NO_STORE_HEADERS }
    );

    const baseCookieOptions = getAdminCookieOptions();
    if (lembrarMe) {
      response.cookies.set(ADMIN_COOKIE_NAME, token, baseCookieOptions);
    } else {
      const { maxAge: _unusedMaxAge, ...sessionOnlyOptions } = baseCookieOptions;
      void _unusedMaxAge;
      response.cookies.set(ADMIN_COOKIE_NAME, token, sessionOnlyOptions);
    }

    return response;
  } catch (error) {
    console.error('[POST /api/admin/auth/login] Erro interno:', error);
    return NextResponse.json(
      { error: 'Erro interno ao autenticar.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}