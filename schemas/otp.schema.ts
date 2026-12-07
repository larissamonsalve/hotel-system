import { z } from 'zod';

export const sendOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Informe um endereço de e-mail válido.')
    .max(120, 'E-mail muito longo.'),
  nome: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .max(20)
    .optional()
    .transform((val) => (val ? val.replace(/\D/g, '') : undefined)),
});

export const verifyOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Informe um endereço de e-mail válido.')
    .max(120, 'E-mail muito longo.'),
  codigo: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'O código deve conter exatamente 6 dígitos numéricos.'),
});

export type SendOtpDTO = z.infer<typeof sendOtpSchema>;
export type VerifyOtpDTO = z.infer<typeof verifyOtpSchema>;