import { verifyMercadoPagoWebhookSignature } from '@/lib/mercadopago';
import { POST } from '@/app/api/webhooks/mercadopago/route';

const mockSincronizarPagamento = jest.fn();

jest.mock('@/lib/mercadopago', () => ({
  verifyMercadoPagoWebhookSignature: jest.fn(),
}));

jest.mock('@/services/payment.service', () => ({
  PaymentService: class {
    sincronizarPagamentoComMercadoPago = (...args: unknown[]) =>
      mockSincronizarPagamento(...args);
  },
}));

function criarRequestWebhook(
  body: Record<string, unknown>,
  query = '',
  headers: Record<string, string> = {}
): Request {
  return new Request(
    `http://localhost:3000/api/webhooks/mercadopago${query}`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    }
  );
}

describe('POST /api/webhooks/mercadopago — Validação e processamento de webhook', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('deve rejeitar com 401 quando a assinatura for inválida em produção', async () => {
    (verifyMercadoPagoWebhookSignature as jest.Mock).mockReturnValue(false);

    const res = await POST(
      criarRequestWebhook({
        type: 'payment',
        live_mode: true,
        data: { id: 'mp-pay-123' },
      })
    );
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toMatch(/assinatura inválida/i);
    expect(mockSincronizarPagamento).not.toHaveBeenCalled();
  });

  it('deve ignorar notificações de tópicos diferentes de payment', async () => {
    const res = await POST(
      criarRequestWebhook({
        type: 'merchant_order',
        data: { id: 'order-999' },
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ received: true, ignored: true });
    expect(mockSincronizarPagamento).not.toHaveBeenCalled();
  });

  it('deve processar webhook válido e retornar o status atualizado do pagamento', async () => {
    (verifyMercadoPagoWebhookSignature as jest.Mock).mockReturnValue(true);
    mockSincronizarPagamento.mockResolvedValue({ status: 'APROVADO' });

    const res = await POST(
      criarRequestWebhook(
        {
          type: 'payment',
          live_mode: true,
          data: { id: 'mp-pay-456' },
        },
        '?data.id=mp-pay-456',
        {
          'x-signature': 'ts=123,v1=hashvalido',
          'x-request-id': 'req-1',
        }
      )
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ received: true, status: 'APROVADO' });
    expect(mockSincronizarPagamento).toHaveBeenCalledWith('mp-pay-456');
  });

  it('deve aceitar processamento repetido de webhook retornando 200 sem erro', async () => {
    (verifyMercadoPagoWebhookSignature as jest.Mock).mockReturnValue(true);
    mockSincronizarPagamento.mockResolvedValue({ status: 'APROVADO' });

    const payload = {
      type: 'payment',
      live_mode: true,
      data: { id: 'mp-pay-repetido' },
    };

    const res1 = await POST(criarRequestWebhook(payload));
    const res2 = await POST(criarRequestWebhook(payload));

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(await res1.json()).toEqual({ received: true, status: 'APROVADO' });
    expect(await res2.json()).toEqual({ received: true, status: 'APROVADO' });
  });
});