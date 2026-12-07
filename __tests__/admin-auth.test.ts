import { CargoFuncionario } from '@prisma/client';
import { cookies } from 'next/headers';
import {
  ADMIN_COOKIE_NAME,
  getServerAdminSession,
  signAdminToken,
  verifyAdminToken,
} from '@/lib/admin-auth';

jest.mock('next/headers', () => ({
  cookies: jest.fn(),
}));

describe('admin-auth — JWT e isolamento multi-tenant de sessão', () => {
  const basePayload = {
    sub: 'func-1',
    hotelId: 'hotel-serpa',
    slug: 'serpa-hotel',
    nome: 'Carlos Admin',
    usuario: 'admin.serpa',
    cargo: CargoFuncionario.ADMIN,
  };

  it('deve assinar e validar um token administrativo íntegro', async () => {
    const token = await signAdminToken(basePayload);
    const decoded = await verifyAdminToken(token);

    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe('func-1');
    expect(decoded?.hotelId).toBe('hotel-serpa');
    expect(decoded?.slug).toBe('serpa-hotel');
    expect(decoded?.cargo).toBe(CargoFuncionario.ADMIN);
  });

  it('deve rejeitar token com assinatura ou payload adulterado', async () => {
    const token = await signAdminToken(basePayload);
    const [header, , signature] = token.split('.');

    const payloadAdulterado = Buffer.from(
      JSON.stringify({ ...basePayload, slug: 'outro-hotel', exp: 9999999999 })
    ).toString('base64url');

    const resultado = await verifyAdminToken(`${header}.${payloadAdulterado}.${signature}`);
    expect(resultado).toBeNull();
  });

  it('deve rejeitar token expirado', async () => {
    const nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.now() - 24 * 60 * 60 * 1000); // 24h atrás

    const tokenExpirado = await signAdminToken(basePayload);
    nowSpy.mockRestore();

    const decoded = await verifyAdminToken(tokenExpirado);
    expect(decoded).toBeNull();
  });

  it('deve bloquear sessão de um hotel quando acessada em outro slug (multi-tenant)', async () => {
    const tokenHotelA = await signAdminToken(basePayload);

    (cookies as jest.Mock).mockResolvedValue({
      get: (name: string) =>
        name === ADMIN_COOKIE_NAME ? { value: tokenHotelA } : undefined,
    });

    const sessaoValida = await getServerAdminSession('serpa-hotel');
    const sessaoOutroHotel = await getServerAdminSession('hotel-concorrente');

    expect(sessaoValida?.hotelId).toBe('hotel-serpa');
    expect(sessaoOutroHotel).toBeNull();
  });
});