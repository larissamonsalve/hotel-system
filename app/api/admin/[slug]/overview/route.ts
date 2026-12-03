import { NextResponse } from 'next/server';
import { getServerAdminSession } from '@/lib/admin-auth';
import { AdminDashboardService } from '@/services/admin-dashboard.service';

const dashboardService = new AdminDashboardService();

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const session = await getServerAdminSession(slug);

    if (!session) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const data = await dashboardService.obterDadosCompletos(slug, session.cargo);
    if (!data) {
      return NextResponse.json({ error: 'Hotel não encontrado.' }, { status: 404 });
    }

    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error('[GET /api/admin/[slug]/overview] Erro:', error);
    return NextResponse.json({ error: 'Erro ao carregar dados do painel.' }, { status: 500 });
  }
}