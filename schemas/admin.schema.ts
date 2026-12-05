import { z } from 'zod';

const hexColorRegex = /^#([0-9A-Fa-f]{6})$/;

const usuarioSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'O nome de usuário deve ter pelo menos 3 caracteres.')
  .max(40, 'O nome de usuário deve ter no máximo 40 caracteres.')
  .regex(
    /^[a-z0-9._-]+$/,
    'Use apenas letras sem acento, números, ponto, traço ou sublinhado.'
  );

export const adminLoginSchema = z
  .object({
    slug: z.string().trim().min(2, 'Identificador do hotel inválido.').max(80),
    usuario: usuarioSchema,
    senha: z
      .string()
      .min(6, 'A senha deve ter no mínimo 6 caracteres.')
      .max(72, 'A senha excede o limite permitido.'),
    lembrarMe: z.boolean().optional(),
  })
  .strict();

export const upsertQuartoSchema = z
  .object({
    id: z.string().uuid().optional(),
    numero: z.string().trim().min(1, 'Informe o número do quarto.').max(20),
    tipo: z.string().trim().min(2, 'Informe o nome/tipo da acomodação.').max(80),
    capacidade: z.coerce.number().int().min(1).max(20),
    valorDiaria: z.coerce.number().positive('O valor da diária deve ser maior que zero.'),
    status: z.enum(['DISPONIVEL', 'RESERVADO', 'OCUPADO', 'MANUTENCAO']),
    descricao: z.string().trim().max(500).optional().nullable(),
    imagemUrl: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const createFuncionarioSchema = z
  .object({
    nome: z.string().trim().min(2, 'Informe o nome do colaborador.').max(100),
    usuario: usuarioSchema,
    senha: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.').max(72),
    cargo: z.enum(['ADMIN', 'RECEPCIONISTA']),
  })
  .strict();

export const toggleFuncionarioSchema = z
  .object({
    id: z.string().uuid('Funcionário inválido.'),
    ativo: z.boolean(),
  })
  .strict();

export const updateHotelConfigSchema = z
  .object({
    nome: z.string().trim().min(2, 'Nome do estabelecimento inválido.').max(120),
    telefone: z.string().trim().max(30).optional().nullable(),
    endereco: z.string().trim().max(200).optional().nullable(),
    logoUrl: z.string().trim().max(500).optional().nullable(),
    corPrincipal: z.string().trim().regex(hexColorRegex, 'Cor principal inválida (use #RRGGBB).'),
    corSecundaria: z.string().trim().regex(hexColorRegex, 'Cor secundária inválida (use #RRGGBB).'),
    politicaCancelamento: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const createReservaBalcaoSchema = z
  .object({
    nome: z.string().trim().min(3, 'Informe o nome do hóspede.'),
    email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
    whatsapp: z.string().trim().min(10, 'Informe um WhatsApp válido.'),
    quartoId: z.string().uuid('Selecione uma acomodação válida.'),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de check-in inválida.'),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de check-out inválida.'),
    metodoPagamento: z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO']),
    pagoIntegralNoAto: z.boolean().default(true),
  })
  .strict();

export const updateReservaStatusSchema = z
  .object({
    reservaId: z.string().uuid('Reserva inválida.'),
    acao: z.enum(['CONFIRMAR_BALCAO', 'INICIAR_CHECKIN', 'FINALIZAR_ESTADIA', 'CANCELAR']),
    metodoSaldo: z
      .enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO'])
      .optional(),
  })
  .strict();