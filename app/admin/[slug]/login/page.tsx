import { notFound } from 'next/navigation';
import prisma from '@/lib/prisma';
import AdminLoginClient from '@/components/admin/AdminLoginClient';

interface AdminLoginPageProps {
  params: Promise<{ slug: string }>;
}

export default async function AdminLoginPage({ params }: AdminLoginPageProps) {
  const { slug } = await params;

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