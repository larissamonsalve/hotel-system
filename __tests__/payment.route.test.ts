import { resetRateLimit } from '@/lib/rate-limit';
import { PaymentDomainError } from '@/services/payment.service';
import { POST } from '@/app/api/payments/route';

const mockCriarPagamentoSinal = jest.fn();

jest.mock('@/services/payment.service', () => {
  const actual = jest.requireActual('@/services/payment.service');
  return {
    ...actual,
    PaymentService: class {
      criarPagamentoSinal = (...args: unknown[]) => mockCriarPagamentoSinal(...args);
    },
  };
});

const QUARTO_UUID = '550e8400-e29b-41d4-a716-446655440000';

function criarRequestPagamento(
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
  headers['x-forwarded-for'] = options?.ip ?? '10.0.0.2';

  return new Request('http://localhost:3000/api/payments', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('POST /api/payments — Validação e tentativa sem e-mail verificado', () => {
  beforeEach(() => {
    resetRateLimit();
  });

  it('deve retornar 403 quando tentar pagar sem e-mail verificado', async () => {
    mockCriarPagamentoSinal.mockRejectedValue(
      new PaymentDomainError(
        'É obrigatório verificar seu e-mail antes de prosseguir para o pagamento.',
        403
      )
    );

    const res = await POST(
      criarRequestPagamento({
        email: 'nao-verificado@teste.com',
        quartoId: QUARTO_UUID,
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
        metodo: 'PIX',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/verificar seu e-mail/i);
  });

  it('deve retornar 400 quando os dados do pagamento forem inválidos pelo Zod', async () => {
    const res = await POST(
      criarRequestPagamento({
        email: 'email-invalido',
        quartoId: 'nao-e-uuid',
        checkIn: '10/12/2026',
        checkOut: '12/12/2026',
        metodo: 'PIX',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toBeDefined();
    expect(mockCriarPagamentoSinal).not.toHaveBeenCalled();
  });

  it('deve retornar 400 quando pagamento por cartão informar CPF inválido', async () => {
    const res = await POST(
      criarRequestPagamento({
        email: 'hospede@teste.com',
        quartoId: QUARTO_UUID,
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
        metodo: 'CARTAO_CREDITO',
        cpf: '11111111111',
        token: 'tok_1234567890abcdef',
        paymentMethodId: 'visa',
        installments: 1,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toMatch(/cpf válido/i);
    expect(mockCriarPagamentoSinal).not.toHaveBeenCalled();
  });

  it('deve retornar 201 ao criar pagamento Pix válido', async () => {
    mockCriarPagamentoSinal.mockResolvedValue({
      reservaId: 'res-1',
      codigoLocalizador: 'HS9K2M',
      status: 'PENDENTE',
      metodo: 'PIX',
      valorTaxaReserva: 120,
      pix: {
        qrCode: '000201pix',
        qrCodeBase64: 'base64',
        expiresAt: '2026-12-07T06:00:00.000-03:00',
      },
    });

    const res = await POST(
      criarRequestPagamento({
        email: 'hospede@teste.com',
        quartoId: QUARTO_UUID,
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
        metodo: 'PIX',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.codigoLocalizador).toBe('HS9K2M');
    expect(json.valorTaxaReserva).toBe(120);
  });
});