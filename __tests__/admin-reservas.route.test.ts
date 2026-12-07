import {
  CargoFuncionario,
  StatusQuarto,
  StatusReserva,
  TipoPagamento,
} from '@prisma/client';
import prisma from '@/lib/prisma';
import { getServerAdminSession } from '@/lib/admin-auth';
import { resetRateLimit } from '@/lib/rate-limit';
import { PATCH, POST } from '@/app/api/admin/[slug]/reservas/route';

jest.mock('@/lib/admin-auth', () => ({
  getServerAdminSession: jest.fn(),
}));

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    funcionario: {
      findFirst: jest.fn(),
    },
    quarto: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    lead: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    reserva: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    pagamento: {
      create: jest.fn(),
    },
    hospedeFnrh: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  },
}));

const QUARTO_UUID = '550e8400-e29b-41d4-a716-446655440000';
const RESERVA_UUID = '660e8400-e29b-41d4-a716-446655440000';

const SESSION_MOCK = {
  sub: 'func-1',
  hotelId: 'hotel-1',
  slug: 'serpa-hotel',
  nome: 'Recepção Teste',
  usuario: 'recepcao',
  cargo: CargoFuncionario.RECEPCIONISTA,
  exp: Math.floor(Date.now() / 1000) + 3600,
};

function dataFuturaISO(diasAFrente: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + diasAFrente);
  return dt.toISOString().slice(0, 10);
}

function criarRequest(
  method: 'POST' | 'PATCH',
  body: Record<string, unknown>
): Request {
  return new Request('http://localhost:3000/api/admin/serpa-hotel/reservas', {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '10.0.0.70',
    },
    body: JSON.stringify(body),
  });
}

const routeContext = { params: Promise.resolve({ slug: 'serpa-hotel' }) };

describe('/api/admin/[slug]/reservas — Overbooking, Check-in, Check-out e Multi-tenant', () => {
  beforeEach(() => {
    resetRateLimit();
    (getServerAdminSession as jest.Mock).mockReset().mockResolvedValue(SESSION_MOCK);
    (prisma.funcionario.findFirst as jest.Mock)
      .mockReset()
      .mockResolvedValue({ id: 'func-1' });
    (prisma.quarto.findFirst as jest.Mock).mockReset();
    (prisma.quarto.update as jest.Mock).mockReset();
    (prisma.reserva.findFirst as jest.Mock).mockReset();
    (prisma.reserva.findUnique as jest.Mock).mockReset();
    (prisma.reserva.findMany as jest.Mock).mockReset();
    (prisma.reserva.create as jest.Mock).mockReset();
    (prisma.reserva.update as jest.Mock).mockReset();
    (prisma.pagamento.create as jest.Mock).mockReset();
    (prisma.$executeRaw as jest.Mock).mockReset().mockResolvedValue(1);
    (prisma.$transaction as jest.Mock)
      .mockReset()
      .mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          $executeRaw: prisma.$executeRaw,
          quarto: prisma.quarto,
          lead: prisma.lead,
          reserva: prisma.reserva,
          pagamento: prisma.pagamento,
          hospedeFnrh: prisma.hospedeFnrh,
        })
      );
  });

  describe('POST — Reserva presencial (Balcão) e prevenção de overbooking', () => {
    it('deve bloquear reserva de balcão com 409 quando houver conflito de datas no mesmo quarto', async () => {
      const checkIn = dataFuturaISO(5);
      const checkOut = dataFuturaISO(8);

      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue({
        id: QUARTO_UUID,
        hotelId: 'hotel-1',
        numero: '101',
        valorDiaria: 200,
        status: StatusQuarto.DISPONIVEL,
      });
      (prisma.reserva.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.reserva.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'res-ativa',
          checkInPrevisto: new Date(`${dataFuturaISO(6)}T00:00:00.000Z`),
          checkOutPrevisto: new Date(`${dataFuturaISO(9)}T00:00:00.000Z`),
        },
      ]);

      const res = await POST(
        criarRequest('POST', {
          quartoId: QUARTO_UUID,
          nome: 'Roberto Lima',
          email: 'roberto@teste.com',
          whatsapp: '92991234567',
          checkIn,
          checkOut,
          pagoIntegralNoAto: true,
          metodoPagamento: 'PIX',
        }),
        routeContext
      );
      const json = await res.json();

      expect(res.status).toBe(409);
      expect(json.error).toMatch(/já está reservado/i);
      expect(prisma.reserva.create).not.toHaveBeenCalled();
    });

    it('deve criar reserva de balcão quitada no ato quando não houver conflito', async () => {
      const checkIn = dataFuturaISO(10);
      const checkOut = dataFuturaISO(12); // 2 diárias x 250 = 500

      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue({
        id: QUARTO_UUID,
        hotelId: 'hotel-1',
        numero: '102',
        valorDiaria: 250,
        status: StatusQuarto.DISPONIVEL,
      });
      (prisma.reserva.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.reserva.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.lead.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.lead.create as jest.Mock).mockResolvedValue({ id: 'lead-novo' });
      (prisma.reserva.create as jest.Mock).mockResolvedValue({ id: 'res-nova' });
      (prisma.pagamento.create as jest.Mock).mockResolvedValue({ id: 'pag-novo' });

      const res = await POST(
        criarRequest('POST', {
          quartoId: QUARTO_UUID,
          nome: 'Fernanda Costa',
          email: 'fernanda@teste.com',
          whatsapp: '92992223333',
          checkIn,
          checkOut,
          pagoIntegralNoAto: true,
          metodoPagamento: 'PIX',
        }),
        routeContext
      );
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.codigoLocalizador).toMatch(/^HB/);
      expect(prisma.pagamento.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            valor: 500,
            tipo: TipoPagamento.INTEGRAL,
            metodo: 'PIX',
            status: 'APROVADO',
          }),
        })
      );
    });
  });

  describe('PATCH — Check-out com saldo pendente, Check-in e Multi-tenant', () => {
    it('deve bloquear check-out com 409 e SALDO_PENDENTE_CHECKOUT quando houver valor a receber', async () => {
      (prisma.reserva.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: RESERVA_UUID, quartoId: QUARTO_UUID })
        .mockResolvedValueOnce({
          id: RESERVA_UUID,
          quartoId: QUARTO_UUID,
          status: StatusReserva.EM_ANDAMENTO,
          valorTotal: 400,
          valorPago: 120,
          quarto: { id: QUARTO_UUID, numero: '101', status: StatusQuarto.OCUPADO },
        });

      const res = await PATCH(
        criarRequest('PATCH', {
          reservaId: RESERVA_UUID,
          acao: 'FINALIZAR_ESTADIA',
        }),
        routeContext
      );
      const json = await res.json();

      expect(res.status).toBe(409);
      expect(json.code).toBe('SALDO_PENDENTE_CHECKOUT');
      expect(json.saldoPendente).toBe(280);
      expect(prisma.reserva.update).not.toHaveBeenCalled();
    });

    it('deve concluir check-out, registrar saldo 70% e liberar o quarto quando quitar o saldo', async () => {
      (prisma.reserva.findFirst as jest.Mock)
        .mockResolvedValueOnce({ id: RESERVA_UUID, quartoId: QUARTO_UUID })
        .mockResolvedValueOnce({
          id: RESERVA_UUID,
          quartoId: QUARTO_UUID,
          status: StatusReserva.EM_ANDAMENTO,
          valorTotal: 400,
          valorPago: 120,
          quarto: { id: QUARTO_UUID, numero: '101', status: StatusQuarto.OCUPADO },
        });
      (prisma.reserva.findMany as jest.Mock).mockResolvedValue([]);

      const res = await PATCH(
        criarRequest('PATCH', {
          reservaId: RESERVA_UUID,
          acao: 'FINALIZAR_ESTADIA',
          confirmarQuitacaoSaldo: true,
          metodoSaldo: 'CARTAO_DEBITO',
        }),
        routeContext
      );
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(prisma.reserva.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: RESERVA_UUID },
          data: expect.objectContaining({
            status: StatusReserva.FINALIZADA,
            valorPago: 400,
          }),
        })
      );
      expect(prisma.pagamento.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            valor: 280,
            tipo: TipoPagamento.SALDO_70,
            metodo: 'CARTAO_DEBITO',
            status: 'APROVADO',
          }),
        })
      );
      expect(prisma.quarto.update).toHaveBeenCalledWith({
        where: { id: QUARTO_UUID },
        data: { status: StatusQuarto.DISPONIVEL },
      });
    });

    it('deve bloquear check-in com 400 quando a Ficha do hóspede não for enviada', async () => {
      const res = await PATCH(
        criarRequest('PATCH', {
          reservaId: RESERVA_UUID,
          acao: 'INICIAR_CHECKIN',
        }),
        routeContext
      );
      const json = await res.json();

      expect(res.status).toBe(400);
      expect(json.error).toBeTruthy();
      expect(prisma.reserva.findFirst).not.toHaveBeenCalled();
      expect(prisma.reserva.update).not.toHaveBeenCalled();
    });

    it('deve retornar 401 sem sessão válida e 404 para reserva de outro hotel (isolamento multi-tenant)', async () => {
      (getServerAdminSession as jest.Mock).mockResolvedValueOnce(null);

      const resSemSessao = await PATCH(
        criarRequest('PATCH', {
          reservaId: RESERVA_UUID,
          acao: 'CANCELAR',
        }),
        routeContext
      );
      expect(resSemSessao.status).toBe(401);

      // Com sessão do hotel-1, busca uma reserva que não pertence a ele (findFirst retorna null)
      (prisma.reserva.findFirst as jest.Mock).mockResolvedValueOnce(null);

      const resOutroHotel = await PATCH(
        criarRequest('PATCH', {
          reservaId: RESERVA_UUID,
          acao: 'CANCELAR',
        }),
        routeContext
      );
      expect(resOutroHotel.status).toBe(404);
      expect(prisma.reserva.findFirst).toHaveBeenCalledWith({
        where: { id: RESERVA_UUID, hotelId: 'hotel-1' },
        select: { id: true, quartoId: true },
      });
    });
  });
});