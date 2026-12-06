import { z } from 'zod';

const hexColorRegex = /^#([0-9A-Fa-f]{6})$/;

const nomeCompletoRegex =
  /^[A-Za-zÀ-ÖØ-öø-ÿ'’-]{2,}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ'’-]{2,})+$/;

const emailEstritoRegex =
  /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const passaporteRegex = /^[A-Z0-9]{5,20}$/;
const docCivilRegex = /^[A-Za-z0-9./-]{4,25}$/;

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

export function validarTelefoneGeral(valor: string): boolean {
  const digitos = valor.replace(/\D/g, '');
  if (digitos.length < 8 || digitos.length > 15) return false;
  if (/^(\d)\1+$/.test(digitos)) return false;
  return true;
}

export function validarCpfBrasil(valor: string): boolean {
  const cpf = valor.replace(/\D/g, '');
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

function dataCalendarioValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function calcularIdadeAnos(dataNascISO: string): number {
  if (!dataCalendarioValida(dataNascISO)) return -1;
  const [anoNasc, mesNasc, diaNasc] = dataNascISO.split('-').map(Number);

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Manaus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const anoRef = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const mesRef = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const diaRef = Number(parts.find((p) => p.type === 'day')?.value ?? '1');

  let idade = anoRef - anoNasc;
  if (mesRef < mesNasc || (mesRef === mesNasc && diaRef < diaNasc)) {
    idade--;
  }
  return idade;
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

const hospedeFnrhBaseSchema = z
  .object({
    nomeCompleto: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ' '))
      .pipe(
        z
          .string()
          .min(4, 'Informe nome e sobrenome completos.')
          .max(120, 'Nome muito longo.')
          .regex(
            nomeCompletoRegex,
            'Informe nome e sobrenome válidos (apenas letras).'
          )
      ),
    tipoDocumento: z.enum(['CPF', 'RG', 'PASSAPORTE', 'CERTIDAO_NASCIMENTO']),
    documento: z.string().trim().min(4, 'Informe o documento.').max(25),
    dataNascimento: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data de nascimento válida.'),
    nacionalidade: z
      .string()
      .trim()
      .min(2, 'Informe a nacionalidade.')
      .max(60, 'Nacionalidade muito longa.'),
    vinculoResponsavel: z
      .enum([
        'ADULTO_SEM_VINCULO',
        'PAI_MAE',
        'RESPONSAVEL_LEGAL',
        'AUTORIZACAO_PAIS',
        'AUTORIZACAO_JUDICIAL',
      ])
      .default('ADULTO_SEM_VINCULO'),
    autorizacaoConferida: z.boolean().default(false),
    telefone: z.string().trim().max(25),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(120, 'E-mail muito longo.')
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    cep: z
      .string()
      .trim()
      .max(15, 'CEP inválido.')
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v.replace(/[^0-9A-Za-z-]/g, '') : null)),
    endereco: z
      .string()
      .trim()
      .min(5, 'Informe o endereço completo (rua, número e bairro).')
      .max(180, 'Endereço muito longo.'),
    cidade: z
      .string()
      .trim()
      .min(2, 'Informe a cidade.')
      .max(80, 'Cidade muito longa.'),
    estado: z
      .string()
      .trim()
      .min(2, 'Informe o estado / UF.')
      .max(50, 'Estado muito longo.'),
    pais: z
      .string()
      .trim()
      .min(2, 'Informe o país.')
      .max(60, 'País muito longo.'),
  })
  .strict();

export const titularFnrhSchema = hospedeFnrhBaseSchema.transform(
  (dados, ctx) => {
    const idade = calcularIdadeAnos(dados.dataNascimento);
    if (idade < 0 || idade > 120) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dataNascimento'],
        message: 'Data de nascimento inválida.',
      });
      return z.NEVER;
    }

    if (idade < 18) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dataNascimento'],
        message: 'O titular da reserva deve ser maior de 18 anos.',
      });
      return z.NEVER;
    }

    if (dados.tipoDocumento === 'CPF') {
      if (!validarCpfBrasil(dados.documento)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message: 'CPF do titular inválido. Verifique os dígitos informados.',
        });
        return z.NEVER;
      }
    } else if (dados.tipoDocumento === 'PASSAPORTE') {
      const passLimpo = dados.documento
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase();
      if (!passaporteRegex.test(passLimpo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message:
            'Passaporte inválido (use letras e números, 5 a 20 caracteres).',
        });
        return z.NEVER;
      }
    } else {
      if (!docCivilRegex.test(dados.documento)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message: 'Informe um número de documento válido.',
        });
        return z.NEVER;
      }
    }

    if (!validarTelefoneGeral(dados.telefone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['telefone'],
        message: 'Informe um telefone válido com DDD ou DDI.',
      });
      return z.NEVER;
    }

    if (!dados.email || !emailEstritoRegex.test(dados.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Informe um e-mail válido para o titular.',
      });
      return z.NEVER;
    }

    return {
      ...dados,
      telefone: dados.telefone.replace(/\D/g, ''),
      vinculoResponsavel: 'ADULTO_SEM_VINCULO' as const,
      autorizacaoConferida: false,
    };
  }
);

export const acompanhanteFnrhSchema = hospedeFnrhBaseSchema.transform(
  (dados, ctx) => {
    const idade = calcularIdadeAnos(dados.dataNascimento);
    if (idade < 0 || idade > 120) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dataNascimento'],
        message: 'Data de nascimento inválida.',
      });
      return z.NEVER;
    }

    const ehMenor = idade < 18;

    if (dados.tipoDocumento === 'CPF') {
      if (!validarCpfBrasil(dados.documento)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message: 'CPF inválido. Verifique os dígitos informados.',
        });
        return z.NEVER;
      }
    } else if (dados.tipoDocumento === 'PASSAPORTE') {
      const passLimpo = dados.documento
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase();
      if (!passaporteRegex.test(passLimpo)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message:
            'Passaporte inválido (use letras e números, 5 a 20 caracteres).',
        });
        return z.NEVER;
      }
    } else {
      if (!docCivilRegex.test(dados.documento)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documento'],
          message: 'Informe o número da certidão de nascimento ou RG.',
        });
        return z.NEVER;
      }
    }

    if (ehMenor) {
      if (dados.vinculoResponsavel === 'ADULTO_SEM_VINCULO') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['vinculoResponsavel'],
          message:
            'Selecione o vínculo ou autorização legal para o acompanhante menor de 18 anos (ECA Art. 82).',
        });
        return z.NEVER;
      }

      if (!dados.autorizacaoConferida) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['autorizacaoConferida'],
          message:
            'Confirme a conferência do documento de identificação e vínculo/autorização do menor.',
        });
        return z.NEVER;
      }
    }

    if (dados.telefone.trim().length > 0 && !validarTelefoneGeral(dados.telefone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['telefone'],
        message: 'Telefone inválido.',
      });
      return z.NEVER;
    }

    if (dados.email && !emailEstritoRegex.test(dados.email)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'E-mail inválido.',
      });
      return z.NEVER;
    }

    return {
      ...dados,
      telefone: dados.telefone.replace(/\D/g, ''),
      vinculoResponsavel: ehMenor
        ? dados.vinculoResponsavel
        : ('ADULTO_SEM_VINCULO' as const),
      autorizacaoConferida: ehMenor ? dados.autorizacaoConferida : false,
    };
  }
);

export const fnrhCheckinSchema = z
  .object({
    motivoViagem: z.enum([
      'LAZER',
      'NEGOCIOS',
      'EVENTOS',
      'SAUDE',
      'ESTUDOS',
      'RELIGIAO',
      'OUTROS',
    ]),
    meioTransporte: z.enum([
      'AVIAO',
      'AUTOMOVEL',
      'ONIBUS',
      'EMBARCACAO',
      'MOTO',
      'OUTROS',
    ]),
    titular: titularFnrhSchema,
    acompanhantes: z.array(acompanhanteFnrhSchema).max(19).default([]),
  })
  .strict()
  .superRefine((dados, ctx) => {
    const docNormalizado = (
      tipo: 'CPF' | 'RG' | 'PASSAPORTE' | 'CERTIDAO_NASCIMENTO',
      doc: string
    ) => {
      if (tipo === 'CPF') return `CPF:${doc.replace(/\D/g, '')}`;
      if (tipo === 'PASSAPORTE') {
        return `PASS:${doc.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
      }
      return `${tipo}:${doc.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
    };

    const vistos = new Set<string>([
      docNormalizado(dados.titular.tipoDocumento, dados.titular.documento),
    ]);

    dados.acompanhantes.forEach((acomp, index) => {
      const chave = docNormalizado(acomp.tipoDocumento, acomp.documento);
      if (vistos.has(chave)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['acompanhantes', index, 'documento'],
          message: 'Documento duplicado nesta mesma reserva.',
        });
      } else {
        vistos.add(chave);
      }
    });
  });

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
    fnrh: fnrhCheckinSchema.optional(),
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
    if (dados.acao === 'INICIAR_CHECKIN' && !dados.fnrh) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fnrh'],
        message:
          'O preenchimento da Ficha de cadastro do hóspede é obrigatório no check-in.',
      });
    }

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