import crypto from 'crypto';
import { verifyMercadoPagoWebhookSignature } from '@/lib/mercadopago';

describe('verifyMercadoPagoWebhookSignature — Segurança do Webhook', () => {
  const ORIGINAL_ENV = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  const SECRET = 'segredo-webhook-teste-123';

  beforeEach(() => {
    process.env.MERCADOPAGO_WEBHOOK_SECRET = SECRET;
  });

  afterAll(() => {
    if (ORIGINAL_ENV === undefined) {
      delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
    } else {
      process.env.MERCADOPAGO_WEBHOOK_SECRET = ORIGINAL_ENV;
    }
  });

  function gerarAssinaturaValida(dataId: string, requestId: string, ts: string): string {
    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const v1 = crypto.createHmac('sha256', SECRET).update(manifest).digest('hex');
    return `ts=${ts},v1=${v1}`;
  }

  it('deve aprovar assinatura HMAC-SHA256 válida', () => {
    const xSignature = gerarAssinaturaValida('MP123456', 'req-abc-1', '1733550000');

    const valido = verifyMercadoPagoWebhookSignature({
      xSignature,
      xRequestId: 'req-abc-1',
      queryDataId: 'MP123456',
    });

    expect(valido).toBe(true);
  });

  it('deve rejeitar assinatura com hash adulterado', () => {
    const hashFalso = 'a'.repeat(64);

    const valido = verifyMercadoPagoWebhookSignature({
      xSignature: `ts=1733550000,v1=${hashFalso}`,
      xRequestId: 'req-abc-1',
      queryDataId: 'MP123456',
    });

    expect(valido).toBe(false);
  });

  it('deve rejeitar quando x-signature ou x-request-id estiverem ausentes', () => {
    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: null,
        xRequestId: 'req-abc-1',
        queryDataId: 'MP123456',
      })
    ).toBe(false);

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: 'ts=1733550000,v1=abcd',
        xRequestId: null,
        queryDataId: 'MP123456',
      })
    ).toBe(false);
  });

  it('deve rejeitar assinatura malformada ou com tamanho de buffer incompatível sem lançar erro', () => {
    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: 'formato-invalido-sem-chaves',
        xRequestId: 'req-abc-1',
        bodyDataId: '999',
      })
    ).toBe(false);

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: 'ts=1733550000,v1=1234',
        xRequestId: 'req-abc-1',
        bodyDataId: '999',
      })
    ).toBe(false);
  });

  it('deve permitir passagem quando MERCADOPAGO_WEBHOOK_SECRET não estiver configurado', () => {
    delete process.env.MERCADOPAGO_WEBHOOK_SECRET;

    const valido = verifyMercadoPagoWebhookSignature({
      xSignature: null,
      xRequestId: null,
      bodyDataId: '999',
    });

    expect(valido).toBe(true);
  });
});