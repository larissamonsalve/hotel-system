import { cookies } from 'next/headers';
import { CargoFuncionario } from '@prisma/client';

export const ADMIN_COOKIE_NAME = 'hs_admin_session';
const SESSION_DURATION_SECONDS = 60 * 60 * 12; // 12 horas

export interface AdminSessionPayload {
  sub: string;
  hotelId: string;
  slug: string;
  nome: string;
  usuario: string;
  cargo: CargoFuncionario;
  exp: number;
}

function getJwtSecret(): string {
  const secret = process.env.ADMIN_JWT_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV !== 'production') {
      return 'dev-only-fallback-secret-hotel-system-32chars';
    }
    throw new Error('ADMIN_JWT_SECRET não configurado em produção.');
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getCryptoKey(): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(getJwtSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signAdminToken(
  payload: Omit<AdminSessionPayload, 'exp'>
): Promise<string> {
  const encoder = new TextEncoder();
  const fullPayload: AdminSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };

  const headerB64 = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(fullPayload)));
  const data = `${headerB64}.${payloadB64}`;

  const key = await getCryptoKey();
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(data));
  const signatureB64 = toBase64Url(new Uint8Array(signature));

  return `${data}.${signatureB64}`;
}

export async function verifyAdminToken(token: string): Promise<AdminSessionPayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signatureB64] = parts;
    const encoder = new TextEncoder();
    const key = await getCryptoKey();

    const sigBytes = fromBase64Url(signatureB64);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;

    const isValid = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBuffer,
      encoder.encode(`${headerB64}.${payloadB64}`)
    );

    if (!isValid) return null;

    const decodedJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(decodedJson) as AdminSessionPayload;

    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    if (!payload.usuario) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export async function getServerAdminSession(
  expectedSlug: string
): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifyAdminToken(token);
  if (!session || session.slug !== expectedSlug) {
    return null;
  }

  return session;
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  };
}