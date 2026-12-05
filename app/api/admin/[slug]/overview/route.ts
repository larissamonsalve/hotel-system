import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { AdminDashboardService } from '@/services/admin-dashboard.service';

export const dynamic = 'force-dynamic';

const dashboardService = new AdminDashboardService();
const SLUG_REGEX = /^[a-z0-9-]+$/;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const forwardedFor = request.headers.get('x-forwarded-for');
    const ip = forwardedFor ? forwardedFor.split(',')[0].trim() : '127.0.0.1';

    if (!checkRateLimit(`admin-overview:${ip}`, 60, 60000)) {
      return NextResponse.json(
        { error: 'Muitas requisições. Aguarde instantes.' },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const { slug } = await context.params;
    if (!slug || slug.length > 80 || !SLUG_REGEX.test(slug)) {
      return NextResponse.json(
        { error: 'Identificador inválido.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const session = await getServerAdminSession(slug);
    if (!session) {
      return NextResponse.json(
        { error: 'Não autorizado.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const funcionarioAtivo = await prisma.funcionario.findFirst({
      where: {
        id: session.sub,
        hotelId: session.hotelId,
        ativo: true,
      },
      select: { cargo: true },
    });

    if (!funcionarioAtivo) {
      return NextResponse.json(
        { error: 'Sessão revogada ou colaborador inativo.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const data = await dashboardService.obterDadosCompletos(slug, funcionarioAtivo.cargo);
    if (!data) {
      return NextResponse.json(
        { error: 'Hotel não encontrado.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(data, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[GET /api/admin/[slug]/overview] Erro:', error);
    return NextResponse.json(
      { error: 'Erro ao carregar dados do painel.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}