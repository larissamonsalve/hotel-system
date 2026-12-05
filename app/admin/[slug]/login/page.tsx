import { notFound, redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import AdminLoginClient from '@/components/admin/AdminLoginClient';

export const dynamic = 'force-dynamic';

interface AdminLoginPageProps {
  params: Promise<{ slug: string }>;
}

export default async function AdminLoginPage({ params }: AdminLoginPageProps) {
  const { slug } = await params;

  const existingSession = await getServerAdminSession(slug);
  if (existingSession) {
    redirect(`/admin/${slug}`);
  }

  const hotel = await prisma.hotel.findUnique({
    where: { slug, ativo: true },
    select: {
      nome: true,
      logoUrl: true,
      corPrincipal: true,
      corSecundaria: true,
    },
  });

  if (!hotel) {
    return notFound();
  }

  return (
    <AdminLoginClient
      slug={slug}
      hotelNome={hotel.nome}
      hotelLogoUrl={hotel.logoUrl}
      corPrincipal={hotel.corPrincipal}
      corSecundaria={hotel.corSecundaria}
    />
  );
}