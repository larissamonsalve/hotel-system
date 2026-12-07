export function getOpenApiSpec(baseUrl = 'http://localhost:3000') {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Hotel System SaaS Multi-Tenant — API',
      version: '1.0.0',
      description:
        'Documentação oficial da API do sistema hoteleiro SaaS Multi-Tenant White-Label. ' +
        'As rotas públicas utilizam isolamento por estabelecimento via cabeçalho `x-tenant-slug`. ' +
        'As rotas administrativas exigem sessão JWT (`hs_admin_session` em cookie HttpOnly) vinculada ao `slug` do hotel e controle de acesso por cargo (`ADMIN` e `RECEPCIONISTA`).',
    },
    servers: [
      {
        url: baseUrl,
        description: 'Servidor ativo da aplicação',
      },
    ],
    tags: [
      {
        name: '1. Leads (Funil Público)',
        description: 'Captação inicial de hóspedes no funil de reserva por hotel.',
      },
      {
        name: '2. Verificação de E-mail (OTP)',
        description: 'Envio e validação de código numérico de 6 dígitos (hash bcrypt, expiração e limite de tentativas).',
      },
      {
        name: '3. Pagamentos & Voucher',
        description: 'Cobrança da taxa de reserva (30%) via Pix ou Cartão de Crédito, consulta de status e emissão de voucher PDF.',
      },
      {
        name: '4. Webhooks',
        description: 'Recebimento autenticado (HMAC-SHA256) e idempotente de notificações do Mercado Pago.',
      },
      {
        name: '5. Autenticação Admin',
        description: 'Login e encerramento de sessão administrativa por estabelecimento.',
      },
      {
        name: '6. Admin — Painel & Recepção',
        description: 'Visão consolidada do painel, reservas de balcão (walk-in), check-in com Ficha FNRH, reagendamento e check-out.',
      },
      {
        name: '7. Admin — Gestão do Hotel (RBAC)',
        description: 'Gerenciamento de acomodações, tarifas, funcionários e identidade White-Label.',
      },
    ],
    components: {
      securitySchemes: {
        AdminCookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'hs_admin_session',
          description:
            'Token JWT (HMAC-SHA256) armazenado em cookie HttpOnly após login em `POST /api/admin/auth/login`.',
        },
      },
      parameters: {
        TenantSlugHeader: {
          name: 'x-tenant-slug',
          in: 'header',
          required: true,
          description: 'Identificador único (slug) do hotel para isolamento Multi-Tenant.',
          schema: {
            type: 'string',
            example: 'serpa-hotel',
          },
        },
        TenantSlugPath: {
          name: 'slug',
          in: 'path',
          required: true,
          description: 'Identificador único (slug) do hotel no painel administrativo.',
          schema: {
            type: 'string',
            example: 'serpa-hotel',
          },
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string', example: 'Mensagem descritiva do erro.' },
            field: { type: 'string', example: 'checkIn' },
            code: { type: 'string', example: 'SALDO_PENDENTE_CHECKOUT' },
          },
          required: ['error'],
        },
        CreateLeadInput: {
          type: 'object',
          required: ['nome', 'email', 'whatsapp'],
          properties: {
            nome: { type: 'string', example: 'Maria Silva' },
            email: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            whatsapp: { type: 'string', example: '92999998888' },
          },
        },
        SendOtpInput: {
          type: 'object',
          required: ['email'],
          properties: {
            email: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            nome: { type: 'string', example: 'Maria Silva' },
            whatsapp: { type: 'string', example: '92999998888' },
          },
        },
        VerifyOtpInput: {
          type: 'object',
          required: ['email', 'codigo'],
          properties: {
            email: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            codigo: {
              type: 'string',
              pattern: '^\\d{6}$',
              description: 'Código OTP numérico de 6 dígitos enviado por e-mail.',
              example: '123456',
            },
          },
        },
        CreatePixPaymentInput: {
          type: 'object',
          required: ['email', 'quartoId', 'checkIn', 'checkOut', 'metodo'],
          properties: {
            email: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            quartoId: {
              type: 'string',
              format: 'uuid',
              example: '550e8400-e29b-41d4-a716-446655440000',
            },
            checkIn: { type: 'string', format: 'date', example: '2026-12-15' },
            checkOut: { type: 'string', format: 'date', example: '2026-12-18' },
            metodo: { type: 'string', enum: ['PIX'], example: 'PIX' },
            cpf: {
              type: 'string',
              description: 'CPF opcional no Pix (validado caso informado).',
              example: '52998224725',
            },
          },
        },
        CreateCardPaymentInput: {
          type: 'object',
          required: [
            'email',
            'quartoId',
            'checkIn',
            'checkOut',
            'metodo',
            'cpf',
            'token',
            'paymentMethodId',
          ],
          properties: {
            email: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            quartoId: {
              type: 'string',
              format: 'uuid',
              example: '550e8400-e29b-41d4-a716-446655440000',
            },
            checkIn: { type: 'string', format: 'date', example: '2026-12-15' },
            checkOut: { type: 'string', format: 'date', example: '2026-12-18' },
            metodo: {
              type: 'string',
              enum: ['CARTAO_CREDITO'],
              example: 'CARTAO_CREDITO',
            },
            cpf: { type: 'string', example: '52998224725' },
            token: {
              type: 'string',
              description: 'Token seguro gerado pelo SDK do Mercado Pago.',
              example: 'ff8080814c11e237014c1ff593b57b4d',
            },
            paymentMethodId: { type: 'string', example: 'visa' },
            issuerId: { type: 'string', example: '310' },
            installments: { type: 'integer', minimum: 1, maximum: 12, example: 1 },
          },
        },
        PaymentCreatedResponse: {
          type: 'object',
          properties: {
            reservaId: {
              type: 'string',
              format: 'uuid',
              example: '660e8400-e29b-41d4-a716-446655440000',
            },
            codigoLocalizador: { type: 'string', example: 'HS9K2M' },
            status: {
              type: 'string',
              enum: ['PENDENTE', 'APROVADO'],
              example: 'PENDENTE',
            },
            metodo: {
              type: 'string',
              enum: ['PIX', 'CARTAO_CREDITO'],
              example: 'PIX',
            },
            valorTaxaReserva: {
              type: 'number',
              description: 'Valor correspondente a 30% do total das diárias.',
              example: 180.0,
            },
            pix: {
              type: 'object',
              nullable: true,
              properties: {
                qrCode: { type: 'string', example: '00020126580014br.gov.bcb.pix...' },
                qrCodeBase64: { type: 'string', example: 'iVBORw0KGgoAAAANSUhEUgAA...' },
                expiresAt: {
                  type: 'string',
                  nullable: true,
                  example: '2026-12-15T14:30:00.000-03:00',
                },
              },
            },
          },
        },
        AdminLoginInput: {
          type: 'object',
          required: ['slug', 'usuario', 'senha'],
          properties: {
            slug: { type: 'string', example: 'serpa-hotel' },
            usuario: { type: 'string', example: 'admin' },
            senha: { type: 'string', format: 'password', example: 'SenhaSegura123' },
            lembrarMe: { type: 'boolean', default: true },
          },
        },
        CreateReservaBalcaoInput: {
          type: 'object',
          required: [
            'quartoId',
            'nome',
            'email',
            'whatsapp',
            'checkIn',
            'checkOut',
            'pagoIntegralNoAto',
            'metodoPagamento',
          ],
          properties: {
            quartoId: {
              type: 'string',
              format: 'uuid',
              example: '550e8400-e29b-41d4-a716-446655440000',
            },
            nome: { type: 'string', example: 'Roberto Lima' },
            email: { type: 'string', format: 'email', example: 'roberto@exemplo.com' },
            whatsapp: { type: 'string', example: '92991234567' },
            checkIn: { type: 'string', format: 'date', example: '2026-12-15' },
            checkOut: { type: 'string', format: 'date', example: '2026-12-17' },
            pagoIntegralNoAto: { type: 'boolean', example: true },
            metodoPagamento: {
              type: 'string',
              enum: ['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO'],
              example: 'PIX',
            },
          },
        },
        UpdateReservaStatusInput: {
          type: 'object',
          required: ['reservaId', 'acao'],
          properties: {
            reservaId: {
              type: 'string',
              format: 'uuid',
              example: '660e8400-e29b-41d4-a716-446655440000',
            },
            acao: {
              type: 'string',
              enum: [
                'CONFIRMAR_BALCAO',
                'INICIAR_CHECKIN',
                'FINALIZAR_ESTADIA',
                'ALTERAR_DATAS',
                'CANCELAR',
              ],
              example: 'FINALIZAR_ESTADIA',
            },
            confirmarQuitacaoSaldo: { type: 'boolean', example: true },
            metodoSaldo: {
              type: 'string',
              enum: ['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO'],
              example: 'CARTAO_DEBITO',
            },
            novoQuartoId: { type: 'string', format: 'uuid' },
            checkIn: { type: 'string', format: 'date' },
            checkOut: { type: 'string', format: 'date' },
            quitarDiferencaAgora: { type: 'boolean' },
            manterTarifaOriginal: { type: 'boolean' },
            fnrh: {
              type: 'object',
              description: 'Obrigatório quando `acao` for `INICIAR_CHECKIN`.',
              properties: {
                motivoViagem: { type: 'string', example: 'LAZER' },
                meioTransporte: { type: 'string', example: 'AEREO' },
                titular: { type: 'object' },
                acompanhantes: { type: 'array', items: { type: 'object' } },
              },
            },
          },
        },
        UpsertQuartoInput: {
          type: 'object',
          required: ['numero', 'tipo', 'capacidade', 'valorDiaria', 'status'],
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
              description: 'Obrigatório apenas na atualização (`PATCH`).',
            },
            numero: { type: 'string', example: '101' },
            tipo: { type: 'string', example: 'Suíte Casal' },
            capacidade: { type: 'integer', minimum: 1, example: 2 },
            valorDiaria: { type: 'number', example: 250.0 },
            status: {
              type: 'string',
              enum: ['DISPONIVEL', 'RESERVADO', 'OCUPADO', 'MANUTENCAO'],
              example: 'DISPONIVEL',
            },
            descricao: { type: 'string', nullable: true, example: 'Ar-condicionado, Wi-Fi e frigobar.' },
          },
        },
      },
    },
    paths: {
      '/api/leads': {
        post: {
          tags: ['1. Leads (Funil Público)'],
          summary: 'Registra ou recupera um Lead no funil de reserva',
          description:
            'Cria o pré-cadastro do hóspede isolado pelo `x-tenant-slug`. Caso o e-mail já pertença a um titular verificado neste hotel, preserva os dados originais.',
          parameters: [{ $ref: '#/components/parameters/TenantSlugHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateLeadInput' },
              },
            },
          },
          responses: {
            '201': { description: 'Lead registrado com sucesso.' },
            '200': { description: 'Lead já validado retornado sem sobrescrever histórico.' },
            '400': {
              description: 'Tenant ausente ou payload inválido (Zod).',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
            '404': { description: 'Estabelecimento inativo ou não encontrado.' },
            '429': { description: 'Limite de requisições por IP excedido (10 req/min).' },
          },
        },
      },
      '/api/email/send-code': {
        post: {
          tags: ['2. Verificação de E-mail (OTP)'],
          summary: 'Gera e envia código OTP de 6 dígitos por e-mail',
          description:
            'Gera código criptograficamente seguro (`crypto.randomInt`), persiste exclusivamente o hash `bcrypt` com validade de 5 minutos, zera tentativas anteriores e envia o e-mail personalizado do hotel.',
          parameters: [{ $ref: '#/components/parameters/TenantSlugHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SendOtpInput' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Código enviado com sucesso.',
              content: {
                'application/json': {
                  example: { message: 'Código de verificação enviado com sucesso.' },
                },
              },
            },
            '400': { description: 'Cabeçalho ausente ou e-mail inválido.' },
            '404': { description: 'Hotel ou cadastro prévio (Lead) não encontrado.' },
            '429': { description: 'Rate limit atingido (máximo de 5 envios/min por IP).' },
          },
        },
      },
      '/api/email/verify': {
        post: {
          tags: ['2. Verificação de E-mail (OTP)'],
          summary: 'Valida o código OTP e confirma a identidade do hóspede',
          description:
            'Compara o código informado com o hash `bcrypt`, valida expiração (5 min), uso único e bloqueia automaticamente ao atingir 5 tentativas incorretas.',
          parameters: [{ $ref: '#/components/parameters/TenantSlugHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/VerifyOtpInput' },
              },
            },
          },
          responses: {
            '200': {
              description: 'E-mail verificado com sucesso.',
              content: {
                'application/json': {
                  example: { verified: true, message: 'E-mail verificado com sucesso!' },
                },
              },
            },
            '400': {
              description: 'Código incorreto, expirado, inexistente ou já utilizado.',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
            '404': { description: 'Estabelecimento não encontrado.' },
            '429': { description: 'Limite de 5 tentativas incorretas atingido ou rate limit por IP.' },
          },
        },
      },
      '/api/payments': {
        post: {
          tags: ['3. Pagamentos & Voucher'],
          summary: 'Inicia pagamento da taxa de reserva (30%) via Pix ou Cartão',
          description:
            'Exige e-mail previamente verificado via OTP (`403` caso não verificado ou expirado), verifica conflito de datas no quarto (`409`), cria/reaproveita rascunho de reserva e gera cobrança de 30% no Mercado Pago.',
          parameters: [{ $ref: '#/components/parameters/TenantSlugHeader' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  oneOf: [
                    { $ref: '#/components/schemas/CreatePixPaymentInput' },
                    { $ref: '#/components/schemas/CreateCardPaymentInput' },
                  ],
                  discriminator: { propertyName: 'metodo' },
                },
              },
            },
          },
          responses: {
            '201': {
              description: 'Cobrança criada com sucesso.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/PaymentCreatedResponse' },
                },
              },
            },
            '400': { description: 'Dados inválidos (CPF, datas ou restrição da operadora).' },
            '402': { description: 'Pagamento com cartão recusado pela operadora.' },
            '403': { description: 'Tentativa de pagamento sem e-mail verificado ou sessão OTP expirada.' },
            '404': { description: 'Estabelecimento, hóspede ou quarto não encontrado.' },
            '409': { description: 'Acomodação indisponível para o período selecionado (overbooking prevenido).' },
            '429': { description: 'Muitas tentativas de pagamento (8 req/min por IP).' },
          },
        },
      },
      '/api/payments/{reservaId}/status': {
        get: {
          tags: ['3. Pagamentos & Voucher'],
          summary: 'Consulta e sincroniza o status do pagamento de uma reserva',
          parameters: [
            { $ref: '#/components/parameters/TenantSlugHeader' },
            {
              name: 'reservaId',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
            {
              name: 'email',
              in: 'query',
              required: true,
              description: 'E-mail do titular da reserva.',
              schema: { type: 'string', format: 'email' },
            },
          ],
          responses: {
            '200': {
              description: 'Status atual da reserva/pagamento.',
              content: {
                'application/json': {
                  example: { status: 'APROVADO', codigoLocalizador: 'HS9K2M' },
                },
              },
            },
            '400': { description: 'Parâmetros obrigatórios ausentes.' },
            '404': { description: 'Reserva não encontrada para este hotel e e-mail.' },
          },
        },
      },
      '/api/reservas/{codigo}/voucher': {
        get: {
          tags: ['3. Pagamentos & Voucher'],
          summary: 'Gera e baixa o comprovante oficial da reserva (Voucher em PDF)',
          parameters: [
            {
              name: 'codigo',
              in: 'path',
              required: true,
              description: 'Código localizador da reserva (ex.: HS9K2M).',
              schema: { type: 'string', example: 'HS9K2M' },
            },
            {
              name: 'email',
              in: 'query',
              required: true,
              description: 'E-mail do titular vinculado à reserva.',
              schema: { type: 'string', format: 'email', example: 'maria@exemplo.com' },
            },
          ],
          responses: {
            '200': {
              description: 'Arquivo PDF do voucher gerado com identidade White-Label do hotel.',
              content: {
                'application/pdf': {
                  schema: { type: 'string', format: 'binary' },
                },
              },
            },
            '400': { description: 'Código localizador ou e-mail inválido.' },
            '404': { description: 'Reserva não encontrada ou pagamento ainda pendente.' },
            '429': { description: 'Limite de downloads por minuto excedido.' },
          },
        },
      },
      '/api/webhooks/mercadopago': {
        post: {
          tags: ['4. Webhooks'],
          summary: 'Recebe notificações de pagamento do Mercado Pago (Idempotente)',
          description:
            'Valida a assinatura criptográfica `HMAC-SHA256` (`x-signature` e `x-request-id`), consulta a transação oficial no Mercado Pago, atualiza o status da reserva (`TAXA_RESERVA`, `REJEITADO` ou `CANCELADA`) em transação atômica e envia o voucher em PDF apenas na primeira aprovação (idempotência garantida).',
          parameters: [
            {
              name: 'x-signature',
              in: 'header',
              required: false,
              description: 'Assinatura HMAC-SHA256 enviada pelo Mercado Pago (`ts=...,v1=...`).',
              schema: { type: 'string' },
            },
            {
              name: 'x-request-id',
              in: 'header',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'data.id',
              in: 'query',
              required: false,
              description: 'ID do pagamento no Mercado Pago.',
              schema: { type: 'string' },
            },
          ],
          requestBody: {
            required: false,
            content: {
              'application/json': {
                example: {
                  type: 'payment',
                  action: 'payment.updated',
                  live_mode: true,
                  data: { id: '987654321' },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Notificação processada ou ignorada com segurança (idempotente).',
              content: {
                'application/json': {
                  example: { received: true, status: 'APROVADO' },
                },
              },
            },
            '401': { description: 'Assinatura HMAC inválida.' },
          },
        },
      },
      '/api/admin/auth/login': {
        post: {
          tags: ['5. Autenticação Admin'],
          summary: 'Autentica colaborador no painel do hotel',
          description:
            'Valida credenciais com proteção contra enumeração de usuários (comparação constante bcrypt), aplica rate limit por IP e por conta e emite cookie `hs_admin_session` (`HttpOnly`, `SameSite=Lax`).',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/AdminLoginInput' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Autenticado com sucesso.',
              content: {
                'application/json': {
                  example: { success: true, redirectUrl: '/admin/serpa-hotel' },
                },
              },
            },
            '401': { description: 'Usuário ou senha incorretos.' },
            '429': { description: 'Bloqueio temporário por excesso de tentativas.' },
          },
        },
      },
      '/api/admin/auth/logout': {
        post: {
          tags: ['5. Autenticação Admin'],
          summary: 'Encerra a sessão administrativa e invalida o cookie JWT',
          responses: {
            '200': {
              description: 'Sessão encerrada.',
              content: {
                'application/json': { example: { success: true } },
              },
            },
          },
        },
      },
      '/api/admin/{slug}/overview': {
        get: {
          tags: ['6. Admin — Painel & Recepção'],
          summary: 'Retorna dados consolidados do painel administrativo',
          description:
            'Retorna quartos, reservas, hóspedes e indicadores operacionais do hotel. Métricas financeiras estratégicas e quadro de funcionários são filtrados conforme o cargo (`ADMIN` vs. `RECEPCIONISTA`).',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          responses: {
            '200': { description: 'Dados do painel retornados com sucesso.' },
            '401': { description: 'Sessão ausente, expirada, de outro hotel ou colaborador inativo.' },
            '404': { description: 'Hotel não encontrado.' },
          },
        },
      },
      '/api/admin/{slug}/reservas': {
        get: {
          tags: ['6. Admin — Painel & Recepção'],
          summary: 'Consulta a Ficha de Cadastro (FNRH) de uma reserva',
          security: [{ AdminCookieAuth: [] }],
          parameters: [
            { $ref: '#/components/parameters/TenantSlugPath' },
            {
              name: 'reservaId',
              in: 'query',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            '200': { description: 'Dados do titular, acompanhantes e horários reais de check-in/out.' },
            '401': { description: 'Não autorizado.' },
            '404': { description: 'Reserva não encontrada neste estabelecimento.' },
          },
        },
        post: {
          tags: ['6. Admin — Painel & Recepção'],
          summary: 'Cria reserva presencial de balcão (Walk-in)',
          description:
            'Utiliza `pg_advisory_xact_lock` por quarto para prevenir overbooking concorrente e registra o pagamento integral caso quitado no ato.',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateReservaBalcaoInput' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Reserva presencial confirmada.',
              content: {
                'application/json': {
                  example: { success: true, codigoLocalizador: 'HB4K9P' },
                },
              },
            },
            '401': { description: 'Não autorizado.' },
            '409': { description: 'Quarto em manutenção, ocupado ou com conflito de datas.' },
          },
        },
        patch: {
          tags: ['6. Admin — Painel & Recepção'],
          summary: 'Executa check-in (com Ficha), check-out, reagendamento ou cancelamento',
          description:
            'Gerencia transições de estado da reserva: bloqueia check-in sem Ficha ou acima da capacidade do quarto; bloqueia check-out com saldo pendente (`409 SALDO_PENDENTE_CHECKOUT`) e libera o quarto automaticamente após quitação.',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UpdateReservaStatusInput' },
              },
            },
          },
          responses: {
            '200': { description: 'Reserva atualizada com sucesso.' },
            '400': { description: 'Dados inválidos, Ficha ausente ou capacidade excedida.' },
            '401': { description: 'Não autorizado.' },
            '404': { description: 'Reserva não pertence a este hotel.' },
            '409': { description: 'Saldo pendente, conflito de datas ou transição de status inválida.' },
          },
        },
      },
      '/api/admin/{slug}/quartos': {
        post: {
          tags: ['7. Admin — Gestão do Hotel (RBAC)'],
          summary: 'Cadastra nova acomodação e tarifa (Exclusivo ADMIN)',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UpsertQuartoInput' },
              },
            },
          },
          responses: {
            '201': { description: 'Quarto cadastrado com sucesso.' },
            '401': { description: 'Não autorizado.' },
            '403': { description: 'Acesso negado para perfil RECEPCIONISTA.' },
            '409': { description: 'Número de quarto já existente neste hotel.' },
          },
        },
        patch: {
          tags: ['7. Admin — Gestão do Hotel (RBAC)'],
          summary: 'Atualiza acomodação (ADMIN completo / RECEPCIONISTA apenas status)',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UpsertQuartoInput' },
              },
            },
          },
          responses: {
            '200': { description: 'Quarto atualizado com sucesso.' },
            '401': { description: 'Não autorizado.' },
            '404': { description: 'Quarto não encontrado neste hotel.' },
            '409': { description: 'Conflito de numeração.' },
          },
        },
      },
      '/api/admin/{slug}/funcionarios': {
        post: {
          tags: ['7. Admin — Gestão do Hotel (RBAC)'],
          summary: 'Cadastra novo funcionário no hotel (Exclusivo ADMIN)',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['nome', 'usuario', 'senha', 'cargo'],
                  properties: {
                    nome: { type: 'string', example: 'Ana Recepção' },
                    usuario: { type: 'string', example: 'ana.rec' },
                    senha: { type: 'string', example: 'SenhaForte123' },
                    cargo: {
                      type: 'string',
                      enum: ['ADMIN', 'RECEPCIONISTA'],
                      example: 'RECEPCIONISTA',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Funcionário cadastrado com senha em hash bcrypt.' },
            '400': { description: 'Dados inválidos ou usuário já em uso no hotel.' },
            '403': { description: 'Apenas administradores podem gerenciar funcionários.' },
          },
        },
        patch: {
          tags: ['7. Admin — Gestão do Hotel (RBAC)'],
          summary: 'Ativa ou desativa conta de funcionário (Exclusivo ADMIN)',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['id', 'ativo'],
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    ativo: { type: 'boolean', example: false },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Status do colaborador atualizado.' },
            '400': { description: 'Tentativa de desativar a própria conta ou dados inválidos.' },
            '403': { description: 'Sem permissão.' },
          },
        },
      },
      '/api/admin/{slug}/configuracoes': {
        patch: {
          tags: ['7. Admin — Gestão do Hotel (RBAC)'],
          summary: 'Atualiza identidade White-Label e política de cancelamento (Exclusivo ADMIN)',
          security: [{ AdminCookieAuth: [] }],
          parameters: [{ $ref: '#/components/parameters/TenantSlugPath' }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['nome', 'corPrincipal', 'corSecundaria'],
                  properties: {
                    nome: { type: 'string', example: 'Serpa Hotel' },
                    telefone: { type: 'string', nullable: true, example: '92999990000' },
                    endereco: { type: 'string', nullable: true, example: 'Centro, Itacoatiara - AM' },
                    corPrincipal: { type: 'string', example: '#1B2A41' },
                    corSecundaria: { type: 'string', example: '#8B1E32' },
                    politicaCancelamento: {
                      type: 'string',
                      nullable: true,
                      example: 'Cancelamento gratuito em até 7 dias conforme CDC.',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Configurações salvas com sucesso.' },
            '400': { description: 'Dados inválidos.' },
            '403': { description: 'Apenas administradores podem alterar configurações.' },
          },
        },
      },
    },
  };
}