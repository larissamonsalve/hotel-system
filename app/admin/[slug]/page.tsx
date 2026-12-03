import { notFound, redirect } from 'next/navigation';
import { getServerAdminSession } from '@/lib/admin-auth';
import { AdminDashboardService } from '@/services/admin-dashboard.service';
import AdminDashboardClient from '@/components/admin/AdminDashboardClient';

export const dynamic = 'force-dynamic';

const dashboardService = new AdminDashboardService();

interface AdminDashboardPageProps {
  params: Promise<{ slug: string }>;
}

export default async function AdminDashboardPage({ params }: AdminDashboardPageProps) {
  const { slug } = await params;
  const session = await getServerAdminSession(slug);

  if (!session) {
    redirect(`/admin/${slug}/login`);
  }

  const overviewData = await dashboardService.obterDadosCompletos(slug, session.cargo);

  if (!overviewData) {
    return notFound();
  }

  return (
    <AdminDashboardClient
      usuario={{
        nome: session.nome,
        usuario: session.usuario,
        cargo: session.cargo,
      }}
      data={overviewData}
    />
  );
}