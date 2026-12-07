import {
  MetodoPagamento,
  OrigemReserva,
  StatusReserva,
  TipoPagamento,
} from '@prisma/client';
import prisma from '@/lib/prisma';
import { getMercadoPagoPaymentClient } from '@/lib/mercadopago';
import { generateVoucherPdf } from '@/lib/pdf-voucher';
import { sendReservationConfirmationEmail } from '@/lib/mail';
import { PaymentDomainError, PaymentService } from '@/services/payment.service';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    hotel: {
      findUnique: jest.fn(),
    },
    lead: {
      findFirst: jest.fn(),
    },
    quarto: {
      findFirst: jest.fn(),
    },
    otp: {
      findUnique: jest.fn(),
    },
    reserva: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    pagamento: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

const mockMpCreate = jest.fn();
const mockMpGet = jest.fn();

jest.mock('@/lib/mercadopago', () => ({
  getMercadoPagoPaymentClient: jest.fn(),
}));

jest.mock('@/lib/pdf-voucher', () => ({
  generateVoucherPdf: jest.fn(),
}));

jest.mock('@/lib/mail', () => ({
  sendReservationConfirmationEmail: jest.fn(),
}));

const QUARTO_UUID = '550e8400-e29b-41d4-a716-446655440000';

const HOTEL_MOCK = {
  id: 'hotel-1',
  slug: 'serpa-hotel',
  nome: 'Serpa Hotel',
  endereco: 'Rua Principal, 100',
  telefone: '92999990000',
  corPrincipal: '#1B2A41',
  corSecundaria: '#8B1E32',
};

const QUARTO_MOCK = {
  id: QUARTO_UUID,
  hotelId: HOTEL_MOCK.id,
  numero: '101',
  tipo: 'Quarto Padrão',
  capacidade: 2,
  valorDiaria: 200,
};

function criarPagamentoComReserva(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pag-1',
    hotelId: HOTEL_MOCK.id,
    reservaId: 'res-1',
    valor: 120,
    tipo: TipoPagamento.SINAL_30,
    metodo: MetodoPagamento.PIX,
    status: 'PENDENTE',
    referenciaExt: 'mp-98765',
    reserva: {
      id: 'res-1',
      codigoLocalizador: 'HS9K2M',
      cpfMascarado: '•••.•••.•••-09',
      hospedeNome: 'Carlos Souza',
      hospedeEmail: 'carlos@teste.com',
      checkInPrevisto: new Date('2026-12-10T12:00:00.000Z'),
      checkOutPrevisto: new Date('2026-12-12T12:00:00.000Z'),
      valorTotal: 400,
      hotel: HOTEL_MOCK,
      lead: {
        nome: 'Carlos Souza',
        email: 'carlos@teste.com',
      },
      quarto: {
        tipo: QUARTO_MOCK.tipo,
        capacidade: QUARTO_MOCK.capacidade,
      },
    },
    ...overrides,
  };
}

describe('PaymentService — Regras de negócio de pagamento e webhook', () => {
  let service: PaymentService;

  beforeEach(() => {
    service = new PaymentService();
    (getMercadoPagoPaymentClient as jest.Mock).mockReturnValue({
      create: mockMpCreate,
      get: mockMpGet,
    });
    (generateVoucherPdf as jest.Mock).mockResolvedValue(Buffer.from('pdf-mock'));
    (sendReservationConfirmationEmail as jest.Mock).mockResolvedValue(undefined);
    (prisma.$transaction as jest.Mock).mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          pagamento: prisma.pagamento,
          reserva: prisma.reserva,
        })
    );
  });

  describe('criarPagamentoSinal', () => {
    it('deve bloquear tentativa de pagamento sem e-mail verificado (403)', async () => {
      (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
      (prisma.lead.findFirst as jest.Mock).mockResolvedValue({
        id: 'lead-1',
        nome: 'João Pendente',
        email: 'joao@teste.com',
        whatsapp: '92988887777',
        emailValidado: false,
      });
      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue(QUARTO_MOCK);
      (prisma.otp.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.criarPagamentoSinal('serpa-hotel', {
          email: 'joao@teste.com',
          quartoId: QUARTO_UUID,
          checkIn: '2026-12-10',
          checkOut: '2026-12-12',
          metodo: 'PIX',
          cpf: undefined,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        message: expect.stringMatching(/verificar seu e-mail/i),
      });

      expect(mockMpCreate).not.toHaveBeenCalled();
      expect(prisma.reserva.create).not.toHaveBeenCalled();
    });

    it('deve bloquear tentativa de pagamento quando a sessão OTP não foi concluída ou expirou (403)', async () => {
      (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
      (prisma.lead.findFirst as jest.Mock).mockResolvedValue({
        id: 'lead-1',
        nome: 'Ana Expirada',
        email: 'ana@teste.com',
        whatsapp: '92988887777',
        emailValidado: true,
      });
      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue(QUARTO_MOCK);
      (prisma.otp.findUnique as jest.Mock).mockResolvedValue({
        utilizado: true,
        nomeTemp: 'Ana Expirada',
        whatsappTemp: '92988887777',
        expiraEm: new Date(Date.now() - 3 * 60 * 60 * 1000),
      });
      (prisma.reserva.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.criarPagamentoSinal('serpa-hotel', {
          email: 'ana@teste.com',
          quartoId: QUARTO_UUID,
          checkIn: '2026-12-10',
          checkOut: '2026-12-12',
          metodo: 'PIX',
          cpf: undefined,
        })
      ).rejects.toThrow(PaymentDomainError);

      expect(mockMpCreate).not.toHaveBeenCalled();
    });

    it('deve bloquear pagamento quando houver conflito de datas no quarto (409)', async () => {
      (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
      (prisma.lead.findFirst as jest.Mock).mockResolvedValue({
        id: 'lead-1',
        nome: 'Carlos Souza',
        email: 'carlos@teste.com',
        whatsapp: '92988887777',
        emailValidado: true,
      });
      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue(QUARTO_MOCK);
      (prisma.otp.findUnique as jest.Mock).mockResolvedValue({
        utilizado: true,
        nomeTemp: 'Carlos Souza',
        whatsappTemp: '92988887777',
        expiraEm: new Date(Date.now() + 5 * 60 * 1000),
      });
      (prisma.reserva.findFirst as jest.Mock).mockResolvedValueOnce({
        id: 'reserva-conflitante',
      });

      await expect(
        service.criarPagamentoSinal('serpa-hotel', {
          email: 'carlos@teste.com',
          quartoId: QUARTO_UUID,
          checkIn: '2026-12-10',
          checkOut: '2026-12-12',
          metodo: 'PIX',
          cpf: undefined,
        })
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mockMpCreate).not.toHaveBeenCalled();
    });

    it('deve criar reserva pendente e gerar Pix de 30% quando o e-mail e OTP estão válidos', async () => {
      (prisma.hotel.findUnique as jest.Mock).mockResolvedValue(HOTEL_MOCK);
      (prisma.lead.findFirst as jest.Mock).mockResolvedValue({
        id: 'lead-1',
        nome: 'Carlos Souza',
        email: 'carlos@teste.com',
        whatsapp: '92988887777',
        emailValidado: true,
      });
      (prisma.quarto.findFirst as jest.Mock).mockResolvedValue(QUARTO_MOCK);
      (prisma.otp.findUnique as jest.Mock).mockResolvedValue({
        utilizado: true,
        nomeTemp: 'Carlos Souza',
        whatsappTemp: '92988887777',
        expiraEm: new Date(Date.now() + 5 * 60 * 1000),
      });
      (prisma.reserva.findFirst as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      (prisma.reserva.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.reserva.create as jest.Mock).mockResolvedValue({
        id: 'res-nova',
        codigoLocalizador: 'HS1234',
      });
      mockMpCreate.mockResolvedValue({
        id: 987654321,
        date_of_expiration: '2026-12-07T06:00:00.000-03:00',
        point_of_interaction: {
          transaction_data: {
            qr_code: '000201pix-copia-e-cola',
            qr_code_base64: 'base64-qr',
          },
        },
      });
      (prisma.pagamento.create as jest.Mock).mockResolvedValue({ id: 'pag-novo' });

      const resultado = await service.criarPagamentoSinal('serpa-hotel', {
        email: 'carlos@teste.com',
        quartoId: QUARTO_UUID,
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
        metodo: 'PIX',
        cpf: undefined,
      });

      expect(resultado).toMatchObject({
        status: 'PENDENTE',
        metodo: 'PIX',
        valorTaxaReserva: 120,
        pix: {
          qrCode: '000201pix-copia-e-cola',
        },
      });
      expect(prisma.reserva.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            origem: OrigemReserva.ONLINE,
            status: StatusReserva.PENDENTE,
            valorTotal: 400,
            valorPago: 0,
          }),
        })
      );
      expect(prisma.pagamento.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            valor: 120,
            tipo: TipoPagamento.SINAL_30,
            metodo: MetodoPagamento.PIX,
            status: 'PENDENTE',
            referenciaExt: '987654321',
          }),
        })
      );
    });
  });

  describe('sincronizarPagamentoComMercadoPago — Status e Idempotência de Webhook', () => {
    it('deve atualizar pagamento para APROVADO, reserva para TAXA_RESERVA e enviar e-mail com voucher', async () => {
      mockMpGet.mockResolvedValue({
        status: 'approved',
        external_reference: 'res-1',
      });
      (prisma.pagamento.findUnique as jest.Mock).mockResolvedValue(
        criarPagamentoComReserva()
      );
      (prisma.pagamento.updateMany as jest.Mock)
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      (prisma.reserva.update as jest.Mock).mockResolvedValue({
        id: 'res-1',
        status: StatusReserva.TAXA_RESERVA,
      });

      const res = await service.sincronizarPagamentoComMercadoPago('mp-98765');

      expect(res).toEqual({
        found: true,
        status: 'APROVADO',
        codigoLocalizador: 'HS9K2M',
      });
      expect(prisma.reserva.update).toHaveBeenCalledWith({
        where: { id: 'res-1' },
        data: {
          status: StatusReserva.TAXA_RESERVA,
          valorPago: 120,
        },
      });
      expect(generateVoucherPdf).toHaveBeenCalledTimes(1);
      expect(sendReservationConfirmationEmail).toHaveBeenCalledTimes(1);
    });

    it('deve ser idempotente no processamento repetido de webhook (não atualizar reserva nem enviar e-mail duas vezes)', async () => {
      mockMpGet.mockResolvedValue({
        status: 'approved',
        external_reference: 'res-1',
      });
      (prisma.pagamento.findUnique as jest.Mock).mockResolvedValue(
        criarPagamentoComReserva({ status: 'APROVADO' })
      );

      (prisma.pagamento.updateMany as jest.Mock)
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 0 });

      const primeiraChamada = await service.sincronizarPagamentoComMercadoPago('mp-98765');
      const segundaChamada = await service.sincronizarPagamentoComMercadoPago('mp-98765');

      expect(primeiraChamada).toEqual({
        found: true,
        status: 'APROVADO',
        codigoLocalizador: 'HS9K2M',
      });
      expect(segundaChamada).toEqual({
        found: true,
        status: 'APROVADO',
        codigoLocalizador: 'HS9K2M',
      });

      expect(prisma.reserva.update).toHaveBeenCalledTimes(1);
      expect(generateVoucherPdf).toHaveBeenCalledTimes(1);
      expect(sendReservationConfirmationEmail).toHaveBeenCalledTimes(1);
    });

    it('deve atualizar pagamento para REJEITADO sem cancelar a reserva em rascunho', async () => {
      mockMpGet.mockResolvedValue({
        status: 'rejected',
        external_reference: 'res-1',
      });
      (prisma.pagamento.findUnique as jest.Mock).mockResolvedValue(
        criarPagamentoComReserva()
      );
      (prisma.pagamento.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const res = await service.sincronizarPagamentoComMercadoPago('mp-98765');

      expect(res).toEqual({
        found: true,
        status: 'REJEITADO',
        codigoLocalizador: 'HS9K2M',
      });
      expect(prisma.pagamento.updateMany).toHaveBeenCalledWith({
        where: { id: 'pag-1', status: 'PENDENTE' },
        data: { status: 'REJEITADO' },
      });
      expect(prisma.reserva.updateMany).not.toHaveBeenCalled();
      expect(sendReservationConfirmationEmail).not.toHaveBeenCalled();
    });

    it('deve cancelar a reserva quando o webhook informar estorno (refunded)', async () => {
      mockMpGet.mockResolvedValue({
        status: 'refunded',
        external_reference: 'res-1',
      });
      (prisma.pagamento.findUnique as jest.Mock).mockResolvedValue(
        criarPagamentoComReserva()
      );
      (prisma.pagamento.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.reserva.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const res = await service.sincronizarPagamentoComMercadoPago('mp-98765');

      expect(res).toEqual({
        found: true,
        status: 'CANCELADO',
        codigoLocalizador: 'HS9K2M',
      });
      expect(prisma.reserva.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'res-1',
          status: StatusReserva.TAXA_RESERVA,
        },
        data: { status: StatusReserva.CANCELADA },
      });
    });
  });
});