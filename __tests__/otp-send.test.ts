import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { sendOtpEmail } from '@/lib/mail';
import { resetRateLimit } from '@/lib/rate-limit';
import { POST } from '@/app/api/email/send-code/route';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    hotel: {
      findUnique: jest.fn(),
    },
    lead: {
      findFirst: jest.fn(),
    },
    otp: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
  },
}));

jest.mock('@/lib/mail', () => ({
  sendOtpEmail: jest.fn(),
}));

const HOTEL_MOCK = {
  id: 'hotel-1',
  nome: 'Serpa Hotel',
  corPrincipal: '#1B2A41',
  corSecundaria: '#8B1E32',
};

function criarRequestEnvio(
  body: Record<string, unknown>,
  options?: { slug?: string | null; ip?: string }
): Request {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': options?.ip ?? '10.0.0.50',
  };

  if (options?.slug !== null) {
    headers['x-tenant-slug'] = options?.slug ?? 'serpa-hotel';
  }

  return new Request('http://localhost:3000/api/email/send-code', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('POST /api/email/send-code — Envio, hash e rate limit de OTP', () => {
  beforeEach(() => {
    resetRateLimit();
    (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
    (prisma.lead.findFirst as jest.Mock).mockResolvedValue({
      id: 'lead-1',
      nome: 'Maria Silva',
      whatsapp: '92999998888',
    });
    (prisma.otp.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.otp.upsert as jest.Mock).mockResolvedValue({ id: 'otp-1' });
    (sendOtpEmail as jest.Mock).mockResolvedValue(undefined);
  });

  it('deve salvar apenas o hash bcrypt do código, zerar tentativas e enviar e-mail com 6 dígitos', async () => {
    const res = await POST(
      criarRequestEnvio({
        email: 'maria@teste.com',
        nome: 'Maria Silva',
        whatsapp: '92999998888',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.message).toMatch(/sucesso/i);

    expect(sendOtpEmail).toHaveBeenCalledTimes(1);
    const emailArgs = (sendOtpEmail as jest.Mock).mock.calls[0][0] as {
      to: string;
      codigo: string;
    };
    expect(emailArgs.to).toBe('maria@teste.com');
    expect(emailArgs.codigo).toMatch(/^\d{6}$/);

    const upsertArgs = (prisma.otp.upsert as jest.Mock).mock.calls[0][0];
    expect(upsertArgs.update.tentativas).toBe(0);
    expect(upsertArgs.update.utilizado).toBe(false);
    // Garante que o código nunca é gravado em texto puro no banco
    expect(upsertArgs.create.codigoHash).not.toBe(emailArgs.codigo);
    await expect(
      bcrypt.compare(emailArgs.codigo, upsertArgs.create.codigoHash)
    ).resolves.toBe(true);
  });

  it('deve retornar 404 quando não existir cadastro prévio (Lead) para o e-mail no hotel', async () => {
    (prisma.lead.findFirst as jest.Mock).mockResolvedValue(null);

    const res = await POST(criarRequestEnvio({ email: 'desconhecido@teste.com' }));
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json.error).toMatch(/cadastro não encontrado/i);
    expect(prisma.otp.upsert).not.toHaveBeenCalled();
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });

  it('deve bloquear com 429 ao exceder 5 solicitações por minuto do mesmo IP', async () => {
    for (let i = 0; i < 5; i++) {
      const okRes = await POST(
        criarRequestEnvio({ email: 'maria@teste.com' }, { ip: '192.168.1.99' })
      );
      expect(okRes.status).toBe(200);
    }

    const bloqueada = await POST(
      criarRequestEnvio({ email: 'maria@teste.com' }, { ip: '192.168.1.99' })
    );
    const json = await bloqueada.json();

    expect(bloqueada.status).toBe(429);
    expect(json.error).toMatch(/muitas solicitações/i);
  });
});