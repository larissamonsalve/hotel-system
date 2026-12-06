import { z } from 'zod';

const hexColorRegex = /^#([0-9A-Fa-f]{6})$/;

const nomeCompletoRegex =
  /^[A-Za-zÀ-ÖØ-öø-ÿ'’-]{2,}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ'’-]{2,})+$/;

const emailEstritoRegex =
  /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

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

export function validarWhatsappBrasil(valor: string): boolean {
  const digitos = valor.replace(/\D/g, '');
  if (digitos.length !== 10 && digitos.length !== 11) return false;
  if (/^(\d)\1+$/.test(digitos)) return false;

  const ddd = Number(digitos.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;

  if (digitos.length === 11 && digitos[2] !== '9') return false;
  if (digitos.length === 10 && !['2', '3', '4', '5'].includes(digitos[2])) {
    return false;
  }

  return true;
}

function validarIntervaloDatasISO(
  checkIn: string,
  checkOut: string,
  ctx: z.RefinementCtx
) {
  const inicio = new Date(`${checkIn}T00:00:00.000Z`);
  const fim = new Date(`${checkOut}T00:00:00.000Z`);

  if (Number.isNaN(inicio.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['checkIn'],
      message: 'Data de entrada inválida.',
    });
    return;
  }

  if (Number.isNaN(fim.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['checkOut'],
      message: 'Data de saída inválida.',
    });
    return;
  }

  const qtdDiarias = Math.round(
    (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (qtdDiarias <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['checkOut'],
      message: 'A data de saída deve ser posterior à data de entrada.',
    });
  } else if (qtdDiarias > 60) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['checkOut'],
      message: 'A estadia não pode ultrapassar 60 diárias.',
    });
  }
}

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
    corPrincipal: z.string().trim().regex(hexColorRegex, 'Cor principal inválida (use #RRGGBB).'),
    corSecundaria: z.string().trim().regex(hexColorRegex, 'Cor secundária inválida (use #RRGGBB).'),
    politicaCancelamento: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const createReservaBalcaoSchema = z
  .object({
    nome: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ' '))
      .pipe(
        z
          .string()
          .min(5, 'Informe o nome e sobrenome do hóspede.')
          .max(100, 'O nome deve ter no máximo 100 caracteres.')
          .regex(
            nomeCompletoRegex,
            'Informe nome e sobrenome válidos (apenas letras).'
          )
      ),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(120, 'E-mail muito longo.')
      .regex(emailEstritoRegex, 'Informe um e-mail válido (ex.: nome@dominio.com).'),
    whatsapp: z
      .string()
      .trim()
      .refine(
        validarWhatsappBrasil,
        'Informe um WhatsApp válido com DDD (ex.: (92) 99999-9999).'
      )
      .transform((v) => v.replace(/\D/g, '')),
    quartoId: z.string().uuid('Selecione uma acomodação válida.'),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecione uma data de entrada válida.'),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecione uma data de saída válida.'),
    metodoPagamento: z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO']),
    pagoIntegralNoAto: z.boolean().default(true),
  })
  .strict()
  .superRefine((dados, ctx) => {
    validarIntervaloDatasISO(dados.checkIn, dados.checkOut, ctx);
  });

export const updateReservaStatusSchema = z
  .object({
    reservaId: z.string().uuid('Reserva inválida.'),
    acao: z.enum([
      'CONFIRMAR_BALCAO',
      'INICIAR_CHECKIN',
      'FINALIZAR_ESTADIA',
      'CANCELAR',
      'ALTERAR_DATAS',
    ]),
    metodoSaldo: z
      .enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO'])
      .optional(),
    confirmarQuitacaoSaldo: z.boolean().optional(),
    novoQuartoId: z.string().uuid('Selecione uma acomodação válida.').optional(),
    checkIn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecione uma data de entrada válida.')
      .optional(),
    checkOut: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecione uma data de saída válida.')
      .optional(),
    quitarDiferencaAgora: z.boolean().optional(),
    manterTarifaOriginal: z.boolean().optional(),
  })
  .strict()
  .superRefine((dados, ctx) => {
    if (dados.acao === 'ALTERAR_DATAS') {
      if (!dados.checkIn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkIn'],
          message: 'Informe a nova data de entrada.',
        });
        return;
      }

      if (!dados.checkOut) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkOut'],
          message: 'Informe a nova data de saída.',
        });
        return;
      }

      validarIntervaloDatasISO(dados.checkIn, dados.checkOut, ctx);
    }

    if (
      (dados.acao === 'FINALIZAR_ESTADIA' || dados.acao === 'INICIAR_CHECKIN') &&
      dados.confirmarQuitacaoSaldo &&
      !dados.metodoSaldo
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['metodoSaldo'],
        message: 'Selecione a forma de pagamento recebida na recepção.',
      });
    }
  });