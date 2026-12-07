import prisma from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { StatusQuarto, StatusReserva } from '@prisma/client';

import TenantNavbar from '@/components/layout/TenantNavbar';
import TenantFooter from '@/components/layout/TenantFooter';
import HeroSection from '@/components/hotel/HeroSection';
import AcomodacoesSection from '@/components/hotel/AcomodacoesSection';
import DetalhesSection from '@/components/hotel/DetalhesSection';
import GaleriaSection from '@/components/hotel/GaleriaSection';
import WhatsappButton from '@/components/layout/WhatsappButton';
import ScrollReveal from '@/components/ui/ScrollReveal';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    checkin?: string;
    checkout?: string;
    checkIn?: string;
    checkOut?: string;
    hospedes?: string;
  }>;
}

const HOTEL_TIMEZONE = 'America/Manaus';
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_RESERVAS_ATIVAS: StatusReserva[] = [
  StatusReserva.TAXA_RESERVA,
  StatusReserva.CONFIRMADA_BALCAO,
  StatusReserva.EM_ANDAMENTO,
];

function getTodayHotelKey(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function normalizarTipoChave(tipo: string): string {
  return tipo.trim().toLowerCase();
}

function obterPesoCategoria(tipo: string): number {
  const normalizado = tipo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (
    normalizado.includes('padrao') ||
    normalizado.includes('standard') ||
    normalizado.includes('econom')
  ) {
    return 1;
  }
  if (normalizado.includes('solteiro') || normalizado.includes('single')) {
    return 2;
  }
  if (
    normalizado.includes('duplo') ||
    normalizado.includes('casal') ||
    normalizado.includes('twin')
  ) {
    return 3;
  }
  if (normalizado.includes('triplo')) {
    return 4;
  }
  if (normalizado.includes('quadruplo') || normalizado.includes('familia')) {
    return 5;
  }
  if (normalizado.includes('executivo') || normalizado.includes('luxo')) {
    return 6;
  }
  if (normalizado.includes('suite') || normalizado.includes('master')) {
    return 7;
  }
  return 10;
}

async function carregarDadosLanding(
  slug: string,
  checkInParam: string,
  checkOutParam: string,
  quantidadeHospedes: number
) {
  const hotel = await prisma.hotel.findUnique({
    where: { slug },
    include: {
      quartos: {
        orderBy: [{ valorDiaria: 'asc' }, { capacidade: 'asc' }, { numero: 'asc' }],
      },
    },
  });

  if (!hotel || !hotel.ativo) {
    return null;
  }

  const reservasAtivas = await prisma.reserva.findMany({
    where: {
      hotelId: hotel.id,
      status: { in: STATUS_RESERVAS_ATIVAS },
    },
    select: {
      quartoId: true,
      status: true,
      checkInPrevisto: true,
      checkOutPrevisto: true,
    },
  });

  const hojeKey = getTodayHotelKey();
  const amanhaKey = addDaysToKey(hojeKey, 1);

  const possuiPeriodoValido =
    ISO_DATE_REGEX.test(checkInParam) &&
    ISO_DATE_REGEX.test(checkOutParam) &&
    checkOutParam > checkInParam;

  const reservasPorQuarto = new Map<
    string,
    Array<{ status: StatusReserva; inKey: string; outKey: string }>
  >();

  for (const r of reservasAtivas) {
    const lista = reservasPorQuarto.get(r.quartoId) ?? [];
    lista.push({
      status: r.status,
      inKey: r.checkInPrevisto.toISOString().slice(0, 10),
      outKey: r.checkOutPrevisto.toISOString().slice(0, 10),
    });
    reservasPorQuarto.set(r.quartoId, lista);
  }

  const quartoTemConflitoNoPeriodo = (
    quartoId: string,
    inicioBusca: string,
    fimBusca: string
  ): boolean => {
    const lista = reservasPorQuarto.get(quartoId) ?? [];
    return lista.some((r) => {
      if (r.status === StatusReserva.EM_ANDAMENTO) {
        const inicioEfetivo = r.inKey < hojeKey ? r.inKey : hojeKey;
        const fimEfetivo = r.outKey > hojeKey ? r.outKey : amanhaKey;
        return inicioEfetivo < fimBusca && fimEfetivo > inicioBusca;
      }
      return r.inKey < fimBusca && r.outKey > inicioBusca;
    });
  };

  // Agrupa todos os quartos físicos por categoria (tipo)
  const gruposPorTipo = new Map<string, typeof hotel.quartos>();

  for (const q of hotel.quartos) {
    const chave = normalizarTipoChave(q.tipo);
    const grupo = gruposPorTipo.get(chave) ?? [];
    grupo.push(q);
    gruposPorTipo.set(chave, grupo);
  }

  const tiposUnicos = Array.from(gruposPorTipo.values())
    .map((quartosDaCategoria) => {
      const quartosOperacionais = quartosDaCategoria.filter(
        (q) => q.status !== StatusQuarto.MANUTENCAO
      );

      const quartosComCapacidade = quartosOperacionais.filter(
        (q) => quantidadeHospedes <= 0 || q.capacidade >= quantidadeHospedes
      );

      let quartosDisponiveis: typeof hotel.quartos;

      if (possuiPeriodoValido) {
        // Com datas escolhidas: verifica conflito real apenas com reservas ativas (ignora FINALIZADA/CANCELADA/PENDENTE)
        quartosDisponiveis = quartosComCapacidade.filter((q) => {
          if (q.status === StatusQuarto.OCUPADO && checkInParam <= hojeKey) {
            return false;
          }
          return !quartoTemConflitoNoPeriodo(q.id, checkInParam, checkOutParam);
        });
      } else {
        // Sem datas escolhidas: categoria só esgota se TODOS os quartos estiverem em manutenção ou não comportarem os hóspedes
        quartosDisponiveis = quartosComCapacidade;
      }

      const esgotado = quartosDisponiveis.length === 0;

      // Escolhe o melhor quarto representante da categoria (prioriza um livre hoje)
      const quartoLivreHoje = quartosDisponiveis.find(
        (q) =>
          q.status === StatusQuarto.DISPONIVEL &&
          !quartoTemConflitoNoPeriodo(q.id, hojeKey, amanhaKey)
      );

      const representante =
        quartoLivreHoje ??
        quartosDisponiveis[0] ??
        quartosOperacionais[0] ??
        quartosDaCategoria[0];

      const menorDiariaCategoria = Math.min(
        ...quartosDaCategoria.map((q) => Number(q.valorDiaria))
      );

      const maiorCapacidadeCategoria = Math.max(
        ...quartosDaCategoria.map((q) => q.capacidade)
      );

      const descricaoCategoria =
        quartosDaCategoria.find((q) => q.descricao?.trim())?.descricao ??
        representante.descricao;

      const imagemCategoria =
        quartosDaCategoria.find((q) => q.imagemUrl?.trim())?.imagemUrl ??
        representante.imagemUrl;

      return {
        id: representante.id,
        tipo: representante.tipo,
        capacidade: esgotado ? maiorCapacidadeCategoria : representante.capacidade,
        valorDiaria: esgotado ? menorDiariaCategoria : Number(representante.valorDiaria),
        esgotado,
        descricao: descricaoCategoria,
        imagemUrl: imagemCategoria,
      };
    })
    .sort((a, b) => {
      if (a.valorDiaria !== b.valorDiaria) return a.valorDiaria - b.valorDiaria;
      const pesoDiff = obterPesoCategoria(a.tipo) - obterPesoCategoria(b.tipo);
      if (pesoDiff !== 0) return pesoDiff;
      if (a.capacidade !== b.capacidade) return a.capacidade - b.capacidade;
      return a.tipo.localeCompare(b.tipo, 'pt-BR', { sensitivity: 'base' });
    });

  return {
    hotel,
    tiposUnicos,
  };
}

export default async function TenantLandingPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const search = await searchParams;

  const quantidadeHospedes = search.hospedes ? parseInt(search.hospedes, 10) || 0 : 0;
  const checkInParam = (search.checkIn || search.checkin || '').trim();
  const checkOutParam = (search.checkOut || search.checkout || '').trim();

  const [cookieStore, dadosLanding] = await Promise.all([
    cookies(),
    carregarDadosLanding(slug, checkInParam, checkOutParam, quantidadeHospedes),
  ]);

  if (!dadosLanding) notFound();

  const isLoggedIn = cookieStore.has('auth_token');
  const { hotel, tiposUnicos } = dadosLanding;

  const hotelConfig = {
    nome: hotel.nome,
    logoUrl: hotel.logoUrl,
    corPrincipal: hotel.corPrincipal,
    corSecundaria: hotel.corSecundaria,
    telefone: hotel.telefone,
    endereco: hotel.endereco,
    politicaCancelamento: hotel.politicaCancelamento,
  };

  return (
    <main className="bg-white font-sans text-gray-800 pb-20 md:pb-0 scroll-smooth overflow-x-hidden">
      <TenantNavbar hotelNome={hotel.nome} isLoggedIn={isLoggedIn} hotelConfig={hotelConfig} />

      <HeroSection hotelConfig={hotelConfig} />

      <ScrollReveal delay={100}>
        <AcomodacoesSection quartos={tiposUnicos} hotelConfig={hotelConfig} />
      </ScrollReveal>

      <ScrollReveal delay={200}>
        <DetalhesSection hotelConfig={hotelConfig} />
      </ScrollReveal>

      <ScrollReveal delay={300}>
        <GaleriaSection hotelConfig={hotelConfig} />
      </ScrollReveal>

      <TenantFooter hotelNome={hotel.nome} hotelConfig={hotelConfig} />
      <WhatsappButton hotelConfig={hotelConfig} />
    </main>
  );
}