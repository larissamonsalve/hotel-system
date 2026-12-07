import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { resetRateLimit } from '@/lib/rate-limit';
import { POST } from '@/app/api/email/verify/route';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    hotel: {
      findUnique: jest.fn(),
    },
    otp: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    lead: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

const HOTEL_MOCK = { id: 'hotel-1' };
const CODIGO_CORRETO = '123456';
const CODIGO_HASH = bcrypt.hashSync(CODIGO_CORRETO, 4);

function criarRequestOtp(
  body: Record<string, unknown>,
  options?: { slug?: string | null; contentType?: string | null; ip?: string }
): Request {
  const headers: Record<string, string> = {};

  if (options?.slug !== null) {
    headers['x-tenant-slug'] = options?.slug ?? 'serpa-hotel';
  }
  if (options?.contentType !== null) {
    headers['content-type'] = options?.contentType ?? 'application/json';
  }
  headers['x-forwarded-for'] = options?.ip ?? '10.0.0.1';

  return new Request('http://localhost:3000/api/email/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function criarRegistroOtp(overrides: Record<string, unknown> = {}) {
  return {
    id: 'otp-1',
    hotelId: HOTEL_MOCK.id,
    email: 'hospede@teste.com',
    nomeTemp: 'Maria Silva',
    whatsappTemp: '92999998888',
    codigoHash: CODIGO_HASH,
    expiraEm: new Date(Date.now() + 5 * 60 * 1000), // válido por +5 min
    tentativas: 0,
    utilizado: false,
    criadoEm: new Date(),
    ...overrides,
  };
}

describe('POST /api/email/verify — Regras de negócio de OTP', () => {
  beforeEach(() => {
    resetRateLimit();
    (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
    (prisma.$transaction as jest.Mock).mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          otp: prisma.otp,
          lead: prisma.lead,
        })
    );
  });

  it('deve validar OTP válido, marcar como utilizado e criar/validar o Lead', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(criarRegistroOtp());
    (prisma.lead.findUnique as jest.Mock).mockResolvedValue(null);

    const res = await POST(
      criarRequestOtp({ email: 'HOSPEDE@TESTE.COM', codigo: CODIGO_CORRETO })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.verified).toBe(true);
    expect(prisma.otp.update).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: { utilizado: true },
    });
    expect(prisma.lead.create).toHaveBeenCalledWith({
      data: {
        hotelId: HOTEL_MOCK.id,
        nome: 'Maria Silva',
        email: 'hospede@teste.com',
        whatsapp: '92999998888',
        emailValidado: true,
      },
    });
  });

  it('deve rejeitar OTP incorreto e incrementar o contador de tentativas', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(
      criarRegistroOtp({ tentativas: 1 })
    );

    const res = await POST(
      criarRequestOtp({ email: 'hospede@teste.com', codigo: '999999' })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain('3 tentativa(s)');
    expect(prisma.otp.update).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: {
        tentativas: 2,
        utilizado: false,
      },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('deve rejeitar OTP expirado sem validar o e-mail', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(
      criarRegistroOtp({
        expiraEm: new Date(Date.now() - 60 * 1000), // expirou há 1 min
      })
    );

    const res = await POST(
      criarRequestOtp({ email: 'hospede@teste.com', codigo: CODIGO_CORRETO })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/expirou/i);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('deve rejeitar OTP já utilizado', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(
      criarRegistroOtp({ utilizado: true })
    );

    const res = await POST(
      criarRequestOtp({ email: 'hospede@teste.com', codigo: CODIGO_CORRETO })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/já foi utilizado/i);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('deve bloquear com 429 ao atingir o limite de 5 tentativas incorretas', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(
      criarRegistroOtp({ tentativas: 4 })
    );

    const res = await POST(
      criarRequestOtp({ email: 'hospede@teste.com', codigo: '000000' })
    );
    const json = await res.json();

    expect(res.status).toBe(429);
    expect(json.error).toMatch(/limite de tentativas/i);
    expect(prisma.otp.update).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: {
        tentativas: 5,
        utilizado: true,
      },
    });
  });

  it('deve bloquear imediatamente com 429 quando o OTP já atingiu o limite de tentativas', async () => {
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(
      criarRegistroOtp({ tentativas: 5 })
    );

    const res = await POST(
      criarRequestOtp({ email: 'hospede@teste.com', codigo: CODIGO_CORRETO })
    );
    const json = await res.json();

    expect(res.status).toBe(429);
    expect(json.error).toMatch(/limite de tentativas/i);
    expect(prisma.otp.update).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('deve rejeitar requisição sem cabeçalho x-tenant-slug (isolamento multi-tenant)', async () => {
    const res = await POST(
      criarRequestOtp(
        { email: 'hospede@teste.com', codigo: CODIGO_CORRETO },
        { slug: null }
      )
    );

    expect(res.status).toBe(400);
    expect(prisma.hotel.findUnique).not.toHaveBeenCalled();
  });
});