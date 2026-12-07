import { z } from 'zod';

function validarDigitosCpf(cpf: string): boolean {
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += Number(cpf[i]) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== Number(cpf[9])) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += Number(cpf[i]) * (11 - i);
  }
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  return resto === Number(cpf[10]);
}

const cpfObrigatorioSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/\D/g, ''))
  .refine(validarDigitosCpf, {
    message: 'Informe um CPF válido com 11 dígitos.',
  });

const cpfOpcionalPixSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => {
    if (!val) return undefined;
    const limpo = val.replace(/\D/g, '');
    return limpo.length > 0 ? limpo : undefined;
  })
  .refine((val) => !val || validarDigitosCpf(val), {
    message: 'Informe um CPF válido com 11 dígitos.',
  });

const basePaymentFields = {
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(120),
  quartoId: z.string().uuid('Acomodação inválida.'),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de check-in inválida.'),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de check-out inválida.'),
};

export const createPixPaymentSchema = z
  .object({
    ...basePaymentFields,
    metodo: z.literal('PIX'),
    cpf: cpfOpcionalPixSchema,
  })
  .strict();

export const createCardPaymentSchema = z
  .object({
    ...basePaymentFields,
    metodo: z.literal('CARTAO_CREDITO'),
    cpf: cpfObrigatorioSchema,
    token: z.string().trim().min(10, 'Token do cartão inválido.'),
    paymentMethodId: z.string().trim().min(2, 'Bandeira do cartão inválida.'),
    issuerId: z.string().trim().optional(),
    installments: z.coerce.number().int().min(1).max(12).default(1),
  })
  .strict();

export const createPaymentSchema = z.discriminatedUnion('metodo', [
  createPixPaymentSchema,
  createCardPaymentSchema,
]);

export type CreatePaymentDTO = z.infer<typeof createPaymentSchema>;