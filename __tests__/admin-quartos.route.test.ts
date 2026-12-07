import { CargoFuncionario, StatusQuarto } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { resetRateLimit } from '@/lib/rate-limit';
import { PATCH, POST } from '@/app/api/admin/[slug]/quartos/route';

jest.mock('@/lib/admin-auth', () => ({
  getServerAdminSession: jest.fn(),
}));

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    quarto: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  },
}));

const QUARTO_UUID = '550e8400-e29b-41d4-a716-446655440000';
const routeContext = { params: Promise.resolve({ slug: 'serpa-hotel' }) };

function criarRequest(
  method: 'POST' | 'PATCH',
  body: Record<string, unknown>
): Request {
  return new Request('http://localhost:3000/api/admin/serpa-hotel/quartos', {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '10.0.0.80',
    },
    body: JSON.stringify(body),
  });
}

describe('/api/admin/[slug]/quartos — Controle de acesso (RBAC) e Multi-tenant', () => {
  beforeEach(() => {
    resetRateLimit();
  });

  it('deve bloquear RECEPCIONISTA com 403 ao tentar cadastrar um novo quarto', async () => {
    (getServerAdminSession as jest.Mock).mockResolvedValue({
      sub: 'func-rec',
      hotelId: 'hotel-1',
      slug: 'serpa-hotel',
      nome: 'Recepcionista',
      usuario: 'rec1',
      cargo: CargoFuncionario.RECEPCIONISTA,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const res = await POST(
      criarRequest('POST', {
        numero: '205',
        tipo: 'Quarto Duplo',
        capacidade: 2,
        valorDiaria: 250,
        status: StatusQuarto.DISPONIVEL,
      }),
      routeContext
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/apenas administradores/i);
    expect(prisma.quarto.create).not.toHaveBeenCalled();
  });

  it('deve permitir ADMIN cadastrar novo quarto e rejeitar número duplicado com 409', async () => {
    (getServerAdminSession as jest.Mock).mockResolvedValue({
      sub: 'func-adm',
      hotelId: 'hotel-1',
      slug: 'serpa-hotel',
      nome: 'Administrador',
      usuario: 'admin',
      cargo: CargoFuncionario.ADMIN,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    // Primeiro teste: criação com sucesso
    (prisma.quarto.findUnique as jest.Mock).mockResolvedValueOnce(null);
    (prisma.quarto.create as jest.Mock).mockResolvedValueOnce({ id: 'q-novo' });

    const resOk = await POST(
      criarRequest('POST', {
        numero: '205',
        tipo: 'Quarto Duplo',
        capacidade: 2,
        valorDiaria: 250,
        status: StatusQuarto.DISPONIVEL,
      }),
      routeContext
    );
    expect(resOk.status).toBe(201);

    // Segundo teste: número já existente no mesmo hotel
    (prisma.quarto.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'q-existente' });

    const resDup = await POST(
      criarRequest('POST', {
        numero: '205',
        tipo: 'Quarto Duplo',
        capacidade: 2,
        valorDiaria: 250,
        status: StatusQuarto.DISPONIVEL,
      }),
      routeContext
    );
    expect(resDup.status).toBe(409);
  });

  it('deve restringir PATCH de RECEPCIONISTA apenas à alteração de status (sem alterar diária ou tipo)', async () => {
    (getServerAdminSession as jest.Mock).mockResolvedValue({
      sub: 'func-rec',
      hotelId: 'hotel-1',
      slug: 'serpa-hotel',
      nome: 'Recepcionista',
      usuario: 'rec1',
      cargo: CargoFuncionario.RECEPCIONISTA,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    (prisma.quarto.findFirst as jest.Mock).mockResolvedValue({
      id: QUARTO_UUID,
      hotelId: 'hotel-1',
      numero: '101',
      tipo: 'Quarto Padrão',
      capacidade: 2,
      valorDiaria: 200,
      status: StatusQuarto.DISPONIVEL,
      imagemUrl: null,
    });

    const res = await PATCH(
      criarRequest('PATCH', {
        id: QUARTO_UUID,
        numero: '999',
        tipo: 'Suíte Alterada',
        capacidade: 4,
        valorDiaria: 10, // tentativa de alterar tarifa
        status: StatusQuarto.MANUTENCAO,
      }),
      routeContext
    );

    expect(res.status).toBe(200);
    // Verifica que apenas o status foi atualizado no banco
    expect(prisma.quarto.update).toHaveBeenCalledWith({
      where: { id: QUARTO_UUID },
      data: { status: StatusQuarto.MANUTENCAO },
    });
  });

  it('deve retornar 404 ao tentar alterar quarto de outro hotel (isolamento multi-tenant)', async () => {
    (getServerAdminSession as jest.Mock).mockResolvedValue({
      sub: 'func-adm',
      hotelId: 'hotel-1',
      slug: 'serpa-hotel',
      nome: 'Administrador',
      usuario: 'admin',
      cargo: CargoFuncionario.ADMIN,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    (prisma.quarto.findFirst as jest.Mock).mockResolvedValue(null);

    const res = await PATCH(
      criarRequest('PATCH', {
        id: QUARTO_UUID,
        numero: '101',
        tipo: 'Quarto Padrão',
        capacidade: 2,
        valorDiaria: 200,
        status: StatusQuarto.DISPONIVEL,
      }),
      routeContext
    );

    expect(res.status).toBe(404);
    expect(prisma.quarto.findFirst).toHaveBeenCalledWith({
      where: { id: QUARTO_UUID, hotelId: 'hotel-1' },
    });
  });
});