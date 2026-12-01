import crypto from 'crypto';
import { MercadoPagoConfig, Payment } from 'mercadopago';

export function getMercadoPagoPaymentClient(): Payment {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim().replace(/^["']|["']$/g, '');

  if (!accessToken) {
    throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado nas variáveis de ambiente.');
  }

  const client = new MercadoPagoConfig({
    accessToken,
    options: { timeout: 10000 },
  });

  return new Payment(client);
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  queryDataId?: string;
  bodyDataId?: string;
}): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim().replace(/^["']|["']$/g, '');
  if (!secret) {
    return true;
  }

  if (!params.xSignature || !params.xRequestId) {
    return false;
  }

  const parts = params.xSignature.split(',');
  let ts = '';
  let v1 = '';

  for (const part of parts) {
    const [key, value] = part.split('=').map((item) => item.trim());
    if (key === 'ts') ts = value;
    if (key === 'v1') v1 = value;
  }

  if (!ts || !v1) {
    return false;
  }

  const receivedBuffer = Buffer.from(v1, 'hex');

  const idCandidates = Array.from(
    new Set([params.queryDataId, params.bodyDataId].filter((v): v is string => Boolean(v)))
  );

  const manifests = [
    ...idCandidates.map((id) => `id:${id.toLowerCase()};request-id:${params.xRequestId};ts:${ts};`),
    `request-id:${params.xRequestId};ts:${ts};`,
  ];

  return manifests.some((manifest) => {
    const expectedHash = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
    const expectedBuffer = Buffer.from(expectedHash, 'hex');
    return (
      expectedBuffer.length === receivedBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    );
  });
}