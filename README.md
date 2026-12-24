# Hotel System — Plataforma de Gestão Hoteleira Multi-Tenant

Aplicação web full-stack desenvolvida em arquitetura **SaaS (Software as a Service) Multi-Tenant** com suporte **White-Label**. O sistema permite que múltiplos hotéis operem de forma independente — cada um com sua própria identidade visual, catálogo de acomodações e gestão interna — compartilhando a mesma infraestrutura, reduzindo custos operacionais e centralizando a manutenção.

A plataforma cobre todo o ciclo da hospedagem: captação de hóspedes, verificação de identidade via **código OTP por e-mail**, reservas online com pagamento da **taxa de reserva (30%) via Pix ou Cartão de Crédito** (Mercado Pago) e emissão automática de **voucher em PDF**, até a operação completa da recepção — reservas presenciais (*walk-in*), **Ficha de Cadastro do Hóspede** no check-in, quitação de saldo no check-out, gestão de quartos, política de cancelamento (CDC) e relatórios financeiros de caixa e desempenho por estabelecimento.

Projetado com foco em segurança em camadas, isolamento lógico de dados, controle de acesso por perfil (RBAC), prevenção de *overbooking*, **testes automatizados** das regras de negócio e deploy contínuo.

> **Nota:** Projeto desenvolvido exclusivamente para **fins acadêmicos e de estudo**. Os dados, tarifas e estabelecimentos exibidos no ambiente de demonstração são simulados e não possuem finalidade comercial.

---

## Índice

1. [Acesso ao Sistema em Produção](#1-acesso-ao-sistema-em-produção-live-demo)
2. [Arquitetura e Padrões de Projeto](#2-arquitetura-e-padrões-de-projeto)
3. [Segurança e Proteção de Dados](#3-segurança-e-proteção-de-dados)
4. [Perfis de Acesso e Regras de Negócio](#4-perfis-de-acesso-e-regras-de-negócio)
5. [Tecnologias Utilizadas](#5-tecnologias-utilizadas)
6. [Pré-requisitos e Instalação](#6-pré-requisitos-e-instalação)
7. [Documentação da API (OpenAPI 3.0 / Swagger)](#7-documentação-da-api-openapi-30--swagger)
8. [Monitoramento de Eventos e Funil (Google Analytics 4)](#8-monitoramento-de-eventos-e-funil-google-analytics-4)
9. [Testes e Qualidade de Código](#9-testes-e-qualidade-de-código)
10. [Integração e Entrega Contínua (CI/CD)](#10-integração-e-entrega-contínua-cicd)

---

## 1. Acesso ao Sistema em Produção

A aplicação está publicada na **Vercel** integrada ao **Supabase (PostgreSQL)**. Todas as informações de login abaixo são apenas para demonstração:

- **Demonstração (Serpa Hotel):** [https://hotel-system-eosin-nine.vercel.app/h/hotel-serpa](https://hotel-system-eosin-nine.vercel.app/h/hotel-serpa)
- **Área do Admin:** [https://hotel-system-eosin-nine.vercel.app/admin/hotel-serpa/login](https://hotel-system-eosin-nine.vercel.app/admin/hotel-serpa/login)

- Login: larissa
- Senha: admin123

- **Área do Recepcionista:** [https://hotel-system-eosin-nine.vercel.app/admin/hotel-serpa/login](https://hotel-system-eosin-nine.vercel.app/admin/hotel-serpa/login)

- Login: recepcao
- Senha: recepcao123

## 1.1. Capturas de Tela

### Vitrine de Acomodações
![Seção de Acomodações](docs/images/acomodacoes.png)

### Confirmação de Reserva
![Confirmação de Reserva](docs/images/confirmacao-reserva.png)

### Dashboard Administrativo
![Dashboard do Admin](docs/images/dashboard-admin.png)

### Mapa de Quartos - Administrativo
![Mapa de Quartos](docs/images/mapa-quartos.png)

---

## 2. Arquitetura e Padrões de Projeto

O ecossistema foi construído visando escalabilidade, previsibilidade financeira e manutenção facilitada, adotando padrões consolidados de engenharia de software:

- **Isolamento Multi-Tenant Lógico (Shared Database):** Todos os hotéis compartilham o mesmo cluster PostgreSQL, com isolamento rigoroso em todas as consultas e sessões pela chave estrangeira `hotelId` e pelo identificador único `slug`.
- **Motor White-Label Dinâmico:** Cada estabelecimento possui identidade visual própria carregada sob demanda via Server Components (`corPrincipal`, `corSecundaria`, `logoUrl`, `politicaCancelamento` e canais de atendimento), sem valores fixos (*hardcoded*) na interface.
- **Camada de Serviços (Service Layer):** Regras de negócio complexas — como cálculo de taxas, integração com gateway, geração de voucher PDF e consolidação de métricas do painel — são isoladas em serviços dedicados (`PaymentService`, `AdminDashboardService`), mantendo as rotas de API enxutas.
- **Funil de Reserva sem Estado (Stateless Funnel):** O fluxo público (`Escolha do Quarto → Captação do Lead → Validação OTP → Pagamento da Taxa de 30%`) trafega as seleções via `URLSearchParams` até a verificação de identidade, evitando o acúmulo de reservas fantasmas em caso de abandono.
- **Prevenção de Overbooking e Concorrência:** Operações críticas de criação, reagendamento e check-in utilizam transações atômicas (`$transaction`) combinadas com travas transacionais do PostgreSQL (`pg_advisory_xact_lock`) por quarto, impedindo reservas simultâneas para o mesmo período.
- **Processamento Idempotente de Webhooks:** Notificações repetidas do Mercado Pago são tratadas de forma idempotente em transação atômica, garantindo que uma reserva confirmada nunca seja atualizada nem tenha e-mail/voucher disparado em duplicidade.
- **Component Composition (SRP) & Singleton ORM:** O frontend separa a orquestração de estado da camada visual (*UI Components*), enquanto o backend utiliza uma instância única do Prisma Client para evitar exaustão de conexões em ambiente *serverless*.
- **Middleware de Roteamento (Edge):** Interceptação de sub-rotas dinâmicas (ex.: `/h/hotel-serpa`), validando o contexto do estabelecimento e injetando o cabeçalho `x-tenant-slug` para consumo pelas APIs.

---

## 3. Segurança e Proteção de Dados

A plataforma implementa controles de segurança em camadas para proteger dados de hóspedes, transações financeiras e operações administrativas:

- **Verificação de Identidade (OTP Seguro):** Códigos de 6 dígitos são gerados criptograficamente (`crypto.randomInt`), armazenados exclusivamente como hash `bcrypt`, possuem expiração de 5 minutos, uso único e bloqueio automático após 5 tentativas incorretas.
- **Autenticação Administrativa (JWT) e RBAC:** Sessões do painel utilizam JWT assinado com HMAC-SHA256 armazenado em cookie `HttpOnly` e `SameSite=Lax`, vinculado ao `slug` do hotel. As rotas validam o status ativo do colaborador no banco e aplicam controle de acesso por cargo (`ADMIN` vs. `RECEPCIONISTA`).
- **Verificação Criptográfica de Webhooks:** Todas as notificações de pagamento do Mercado Pago têm sua assinatura **HMAC-SHA256** validada com comparação em tempo constante (`crypto.timingSafeEqual`), mitigando falsificação de eventos e *timing attacks*.
- **Prevenção contra Mass Assignment, SQLi e XSS:** Payloads são validados via **Zod** (incluindo modo `.strict()` nos DTOs de pagamento) para barrar campos inesperados; o Prisma ORM utiliza *parameterized queries* nativas contra SQL Injection.
- **Rate Limiting e Proteção de Origem:** Controle de requisições por IP nas rotas públicas e administrativas críticas (OTP, pagamentos e operações de reserva), além de validação de mesma origem (`Origin`/`Host`) em produção e cabeçalhos `Cache-Control: no-store` em dados sensíveis.
- **Next.js Security Headers & Privacidade (LGPD):** Aplicação de cabeçalhos restritivos (HSTS, `X-Content-Type-Options`, `X-Frame-Options`), mascaramento de documentos sensíveis (`cpfMascarado`) nas exibições e tratamento centralizado de exceções para impedir o vazamento de *stack traces* em erros HTTP `500`.

---

## 4. Perfis de Acesso e Regras de Negócio

O sistema é dividido em três camadas de atuação encapsuladas por Tenant (`hotelId` e `slug`):

### 4.1. Hóspede (Camada Pública)
Focado em um funil de conversão autônomo e responsivo (`Landing Page → Cadastro → Validação OTP → Pagamento → Voucher`):
- **Simulação Transparente:** Cálculo em tempo real das diárias, destacando a **taxa de reserva obrigatória de 30%** para confirmação online e os 70% restantes a serem quitados na recepção.
- **Atendimento Contextual (WhatsApp Multi-Tenant):** Canal direto com a recepção do hotel ativo tanto na vitrine quanto no checkout, com mensagens pré-preenchidas de acordo com a acomodação selecionada (ocultado automaticamente caso o estabelecimento não utilize o canal).
- **Validação de Identidade (OTP):** Verificação via código numérico de 6 dígitos enviado por e-mail, armazenado exclusivamente como hash `bcrypt`, com expiração de 5 minutos, uso único e bloqueio após 5 tentativas incorretas. Tentativas de pagamento sem e-mail verificado são bloqueadas no servidor (`403`).
- **Pagamento e Voucher:** Cobrança da taxa de reserva (30%) via **Pix ou Cartão de Crédito** (Mercado Pago), com confirmação idempotente via Webhook autenticado (HMAC-SHA256) e emissão automática do comprovante de reserva em PDF enviado por e-mail.

### 4.2. Recepcionista (Camada Restrita — Operacional)
- **Rastreabilidade Contínua:** Toda criação, edição de reserva ou lançamento financeiro vincula o `funcionarioId` responsável pela operação.
- **Check-in com Ficha Obrigatória:** Transição da reserva para `EM_ANDAMENTO` mediante preenchimento da **Ficha de Cadastro do Hóspede** (titular e acompanhantes, respeitando a capacidade máxima do quarto) e quitação do saldo restante na recepção.
- **Walk-in (Balcão) e Reagendamento:** Criação de reservas presenciais, alteração de datas e transferência de quartos com travas transacionais contra *overbooking*.
- **Gestão de Hóspedes e Quartos:** Consulta ao histórico de hóspedes, visualização das fichas preenchidas e atualização do status operacional das acomodações (`DISPONIVEL`, `OCUPADO`, `MANUTENCAO`), sem permissão para alterar tarifas ou cadastrar novos quartos.
- **Check-out com Bloqueio Financeiro:** Impede a finalização da estadia enquanto houver saldo pendente (`409`); após a quitação, registra o pagamento restante e libera automaticamente o quarto conforme a agenda do dia.

### 4.3. Administrador (Camada Restrita — Estratégica)
- **Gestão do Estabelecimento:** Acesso exclusivo para cadastro e edição de acomodações e tarifas, gestão do quadro de funcionários (`ADMIN` e `RECEPCIONISTA`), política de cancelamento e personalização White-Label (logo, cores e dados do hotel).
- **Relatórios & Caixa:** Visão financeira completa separando **Recebimentos Online** (Taxas de Reserva de 30%) e **Recebimentos na Recepção** (diárias de balcão, saldos de 70% e consumos extras), previsão de saldo a receber nos próximos check-ins, conferência por **Forma de Pagamento** (Pix, Cartão de Crédito, Cartão de Débito e Dinheiro) e extrato filtrável por origem.
- **Indicadores e Desempenho de Reservas:** Acompanhamento da taxa de ocupação (semana, mês e trimestre), **diária média vendida**, **permanência média** e evolução de ponta a ponta das solicitações até as reservas confirmadas.

---

## 5. Tecnologias Utilizadas

- **Core & Frontend:** React 19, Next.js 15 (App Router, Server Components), TypeScript, Tailwind CSS, Lucide React.
- **Backend & Persistência:** Node.js (Next.js Route Handlers), PostgreSQL (Supabase), Prisma ORM (v6).
- **Segurança & Validação:** Zod, Bcrypt (Hashes), Rate Limiting.
- **Testes & Qualidade:** Jest, ESLint, TypeScript (`strict: true`).
- **Infraestrutura & DevOps:** Docker & Docker Compose, Vercel, GitHub Actions.

---

## 6. Pré-requisitos e Instalação

- [Node.js](https://nodejs.org/) (v20 ou superior)
- [Git](https://git-scm.com/)
- [Docker](https://www.docker.com/) com Docker Compose *(opcional, caso utilize PostgreSQL local em vez do Supabase)*
- Conta no **Mercado Pago** (credenciais de Sandbox ou Produção)
- Servidor **SMTP** (ex.: Gmail com Senha de App ou Resend/Brevo) para envio de códigos OTP e vouchers em PDF

### 6.1. Variáveis de Ambiente (`.env`)

Crie um arquivo `.env` na raiz do projeto.

```env
# URL Base da Aplicação
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Banco de Dados (PostgreSQL / Supabase)
# Local (Docker): utilize a porta 5432 em ambas as variáveis
# Produção (Supabase): utilize a porta 6543 na DATABASE_URL e a porta 5432 na DIRECT_URL
DATABASE_URL=
DIRECT_URL=

# Segurança e Sessões (JWT)
ADMIN_JWT_SECRET=

# Integração Mercado Pago (Pix, Cartão de Crédito e Webhook HMAC)
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=""
MERCADOPAGO_ACCESS_TOKEN=
MERCADOPAGO_WEBHOOK_SECRET=

# Serviço de E-mail
SMTP_USER=
SMTP_PASS=

# Google Analytics 4 
NEXT_PUBLIC_GA_MEASUREMENT_ID=
```

### 6.2. Executando Localmente

1. Clone o repositório e instale as dependências:
   ```bash
   git clone https://github.com/larissamonsalve/hotel-system.git
   cd hotel-system
   npm install
   ```
2. Inicie o container do PostgreSQL:
   ```bash
   docker compose up -d
   ```
3. Gere o cliente do Prisma, aplique as migrações e popule os dados iniciais (Seed):
   ```bash
   npx prisma generate
   npx prisma migrate dev
   npx prisma db seed
   ```
4. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
5. Acesse a vitrine do tenant inicial no navegador:
   ```text
   http://localhost:3000/h/hotel-serpa
   ```

---

## 7. Documentação da API (OpenAPI 3.0 / Swagger)

Os endpoints públicos, webhooks e rotas administrativas estão documentados na especificação **OpenAPI 3.0.3** (`lib/openapi.ts`), detalhando contratos de entrada e saída, códigos de status HTTP, cabeçalho de isolamento Multi-Tenant (`x-tenant-slug`) e autenticação administrativa via cookie JWT (`hs_admin_session`).

- **Interface Interativa (Swagger UI):** `http://localhost:3000/docs` *(ou `https://hotel-system-eosin-nine.vercel.app/docs` em produção)*
- **Especificação JSON (Postman / Insomnia):** `http://localhost:3000/api/docs`

### Grupos de Endpoints Documentados
- **Leads:** `POST /api/leads`
- **Verificação de E-mail (OTP):** `POST /api/email/send-code`, `POST /api/email/verify`
- **Pagamentos & Voucher:** `POST /api/payments`, `GET /api/payments/{reservaId}/status`, `GET /api/reservas/{codigo}/voucher`
- **Webhooks:** `POST /api/webhooks/mercadopago` *(validação de assinatura HMAC-SHA256 e atualização idempotente)*
- **Autenticação Admin:** `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`
- **Admin — Painel & Recepção:** `GET /api/admin/{slug}/overview`, `GET | POST | PATCH /api/admin/{slug}/reservas`
- **Admin — Gestão do Hotel (RBAC):** `POST | PATCH /api/admin/{slug}/quartos`, `POST | PATCH /api/admin/{slug}/funcionarios`, `PATCH /api/admin/{slug}/configuracoes`

---

## 8. Monitoramento de Eventos e Funil (Google Analytics 4)

A camada pública integra o **Google Analytics 4 (GA4)** via `next/script` (`strategy="afterInteractive"`) e um utilitário tipado (`lib/analytics.ts`) para acompanhar a conversão e identificar pontos de abandono em cada etapa da reserva. Os eventos incluem o parâmetro `hotel_slug`, permitindo segmentar o desempenho por estabelecimento.

| Evento no Sistema | Equivalência (RF21) | Momento do Disparo | Parâmetros Enviados |
| :--- | :--- | :--- | :--- |
| `visualizou_acomodacao` | `visualizou_produto` | Abertura dos detalhes de um quarto ou início da reserva na vitrine | `hotel_slug`, `quarto_id`, `quarto_tipo`, `valor_diaria` |
| `clicou_whatsapp` | `clicou_whatsapp` | Clique no botão flutuante de atendimento contextual | `hotel_slug`, `local` (`vitrine`, `checkout`, `confirmacao`) |
| `cadastrou_lead` | `enviou_formulario` | Registro dos dados iniciais do hóspede e envio do OTP | `hotel_slug`, `quarto_id`, `check_in`, `check_out` |
| `email_verificado` | `email_verificado` | Confirmação válida do código OTP de 6 dígitos | `hotel_slug` |
| `iniciou_pagamento_reserva` | `iniciou_checkout` | Geração de cobrança da taxa de reserva (30%) via Pix ou Cartão | `hotel_slug`, `quarto_id`, `metodo`, `valor_taxa_reserva` |
| `reserva_confirmada` | `compra_concluida` | Exibição da reserva aprovada na tela de confirmação | `hotel_slug`, `codigo_localizador`, `valor_pago`, `metodo`, `currency` |
| `baixou_voucher_pdf` | *(Complementar)* | Download do comprovante oficial da reserva em PDF | `hotel_slug`, `codigo_localizador` |

- **Prevenção de Duplicidade:** O evento `reserva_confirmada` utiliza controle por `sessionStorage` vinculado ao código localizador para evitar contagens repetidas caso o hóspede recarregue a página do voucher.
- **Modo de Desenvolvimento:** Quando `NEXT_PUBLIC_GA_MEASUREMENT_ID` não está definido no ambiente local, os eventos são exibidos no console do navegador (`[Analytics Hotel]`) para inspeção sem poluir as métricas de produção.

---

## 9. Testes e Qualidade de Código

O projeto utiliza **Jest** (`next/jest`) em ambiente Node para testes automatizados focados em regras de negócio, segurança, validação de schemas **Zod** e isolamento **Multi-Tenant**, com *mocks* da camada de persistência (Prisma) e de integrações externas (Mercado Pago e envio de e-mails).

> **Status atual da suíte:** `10` suítes de teste e `46` casos de teste passando (`npm test`).

### 9.1 Cobertura das Regras de Negócio

| Domínio | Cenários Validados |
| :--- | :--- |
| **Verificação de E-mail (OTP)** | Envio de código com armazenamento exclusivo em hash `bcrypt` e reset de tentativas; validação de OTP válido, incorreto, expirado, já utilizado, bloqueio ao atingir o limite de 5 tentativas e *rate limit* por IP. |
| **Pagamentos & Checkout** | Bloqueio de tentativa de pagamento sem e-mail verificado (`403`) ou com sessão OTP expirada; validação de CPF/payload via Zod; bloqueio de conflito de datas (overbooking); cálculo seguro da taxa de reserva (30%). |
| **Webhooks Mercado Pago** | Verificação de assinatura **HMAC-SHA256** (válida, adulterada, ausente e malformada); rejeição de notificações inválidas (`401`); atualização de status do pagamento e da reserva (`TAXA_RESERVA`, `REJEITADO`, `CANCELADA` em estorno); **idempotência** no processamento repetido sem duplicar atualizações nem e-mails/vouchers. |
| **Operação Hoteleira (Recepção)** | Prevenção de overbooking em reservas de balcão; bloqueio de check-in sem Ficha de Cadastro preenchida; bloqueio de check-out com saldo pendente (`409`); quitação do saldo restante (70%) com liberação automática do quarto. |
| **Autenticação, RBAC & Multi-Tenant** | Assinatura e validação de token JWT administrativo (rejeição de token expirado ou adulterado); isolamento de sessão por `slug` do hotel; controle de acesso por cargo (`ADMIN` vs. `RECEPCIONISTA`) e bloqueio de acesso a reservas ou quartos de outros estabelecimentos. |

### 9.2 Comandos de Verificação

- **Executar toda a suíte de testes:**
  ```bash
  npm test
  ```

---

## 10. Integração e Entrega Contínua (CI/CD)

O repositório adota fluxo baseado em *Feature Branches* com validação automatizada antes de qualquer integração na branch `main`:

- **GitHub Actions (CI):** Cada *Pull Request* dispara a checagem de lint (`npm run lint`), verificação de tipagem estrita do TypeScript, execução da suíte de testes automatizados (`npm test`) e validação do build Next.js/Prisma. Falhas em qualquer etapa impedem o merge.
- **Vercel Preview Deployments:** Cada *Pull Request* gera automaticamente uma URL isolada de homologação conectada às variáveis de ambiente de *Preview*.
- **Deploy Automatizado e Migrações (CD):** Após o merge na `main`, a Vercel executa o script de build (`prisma generate && prisma migrate deploy && next build`), aplicando migrações pendentes de forma não destrutiva no banco PostgreSQL (Supabase) antes de publicar a nova versão em produção.