import { PrismaClient, CargoFuncionario, StatusQuarto } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Mude para false após concluir os testes reais para restaurar as diárias oficiais
const MODO_TESTE_PRODUCAO = true;
// 0.10 => diária R$ 0,10 (sinal Pix R$ 0,03) | 0.01 => diária R$ 0,01 (sinal Pix R$ 0,01) | 3.50 => sinal R$ 1,05 (aceita Cartão e Pix)
const VALOR_DIARIA_TESTE = 0.1;

async function main() {
  console.log('Iniciando o Seed do Banco de Dados...');

  const usuarioAdmin = 'larissa';
  const senhaTextoAdmin = 'admin123';

  const usuarioRecepcao = 'recepcao';
  const senhaTextoRecepcao = 'recepcao123';

  const [senhaAdminHash, senhaRecepcaoHash] = await Promise.all([
    bcrypt.hash(senhaTextoAdmin, 12),
    bcrypt.hash(senhaTextoRecepcao, 12),
  ]);

  const hotel = await prisma.hotel.upsert({
    where: { slug: 'hotel-serpa' },
    update: {
      nome: 'Serpa Hotel',
      telefone: '+55 (92) 99473-7897',
      endereco: 'R. Floriano Peixoto, 80 (ou 223), Colônia, Itacoatiara - AM, CEP 69100-000',
      logoUrl: '/logo-serpa.jpg',
      corPrincipal: '#1B2A41',
      corSecundaria: '#8B1E32',
      politicaCancelamento: 'Cancelamento gratuito até 7 dias antes do check-in.',
    },
    create: {
      nome: 'Serpa Hotel',
      slug: 'hotel-serpa',
      cnpj: '26.649.508/0001-09',
      telefone: '+55 (92) 99473-7897',
      endereco: 'R. Floriano Peixoto, 80 (ou 223), Colônia, Itacoatiara - AM, CEP 69100-000',
      logoUrl: '/logo-serpa.jpg',
      corPrincipal: '#1B2A41',
      corSecundaria: '#8B1E32',
      politicaCancelamento: 'Cancelamento gratuito até 7 dias antes do check-in.',
    },
  });

  console.log(`Hotel [${hotel.nome}] verificado/atualizado com sucesso!`);

  const admin = await prisma.funcionario.upsert({
    where: {
      hotelId_usuario: {
        hotelId: hotel.id,
        usuario: usuarioAdmin,
      },
    },
    update: {
      nome: 'Larissa',
      senhaHash: senhaAdminHash,
      cargo: CargoFuncionario.ADMIN,
      ativo: true,
    },
    create: {
      hotelId: hotel.id,
      nome: 'Larissa',
      usuario: usuarioAdmin,
      email: 'admin@hotelserpa.com.br',
      senhaHash: senhaAdminHash,
      cargo: CargoFuncionario.ADMIN,
      ativo: true,
    },
  });

  const recepcao = await prisma.funcionario.upsert({
    where: {
      hotelId_usuario: {
        hotelId: hotel.id,
        usuario: usuarioRecepcao,
      },
    },
    update: {
      nome: 'Recepção Serpa',
      senhaHash: senhaRecepcaoHash,
      cargo: CargoFuncionario.RECEPCIONISTA,
      ativo: true,
    },
    create: {
      hotelId: hotel.id,
      nome: 'Recepção Serpa',
      usuario: usuarioRecepcao,
      email: 'recepcao@hotelserpa.com.br',
      senhaHash: senhaRecepcaoHash,
      cargo: CargoFuncionario.RECEPCIONISTA,
      ativo: true,
    },
  });

  await prisma.funcionario.deleteMany({
    where: {
      hotelId: hotel.id,
      usuario: { notIn: [usuarioAdmin, usuarioRecepcao] },
      reservasGerenciadas: { none: {} },
      pagamentosRecebidos: { none: {} },
      consumosRegistrados: { none: {} },
    },
  });

  console.log(`Equipe verificada para /admin/${hotel.slug}/login:`);
  console.log(`   - Admin (${admin.nome}): usuário "${admin.usuario}" | senha "${senhaTextoAdmin}"`);
  console.log(`   - Recepção: usuário "${recepcao.usuario}" | senha "${senhaTextoRecepcao}"`);

  const tiposDeQuartos = [
    {
      tipo: 'Quarto Padrão',
      capacidade: 1,
      valorDiaria: MODO_TESTE_PRODUCAO ? VALOR_DIARIA_TESTE : 189.0,
      andar: 100,
      offset: 0,
      imagemUrl: '/quarto-padrao.jpg',
      descricao: 'Possui 1 cama de solteiro. Acomoda 1 pessoa.',
    }, // 101 a 105
    {
      tipo: 'Quarto Duplo',
      capacidade: 2,
      valorDiaria: MODO_TESTE_PRODUCAO ? VALOR_DIARIA_TESTE : 249.0,
      andar: 100,
      offset: 5,
      imagemUrl: '/quarto-casal.jpg',
      descricao: 'Possui 2 camas de solteiro separadas no mesmo ambiente. Acomoda 2 hóspedes.',
    }, // 106 a 110
    {
      tipo: 'Quarto Casal',
      capacidade: 2,
      valorDiaria: MODO_TESTE_PRODUCAO ? VALOR_DIARIA_TESTE : 289.0,
      andar: 200,
      offset: 0,
      imagemUrl: '/quarto-casal.jpg',
      descricao: 'Possui 1 cama de casal (king-size), acomoda 2 hóspedes.',
    }, // 201 a 205
    {
      tipo: 'Quarto Triplo',
      capacidade: 3,
      valorDiaria: MODO_TESTE_PRODUCAO ? VALOR_DIARIA_TESTE : 359.0,
      andar: 300,
      offset: 0,
      imagemUrl: '/quarto-triplo.jpg',
      descricao:
        'Acomoda até 3 hóspedes, configurado com uma cama de casal e uma cama de solteiro.',
    }, // 301 a 305
  ];

  const numerosOficiais: string[] = [];

  for (const config of tiposDeQuartos) {
    for (let i = 1; i <= 5; i++) {
      const numSequencial = config.offset + i;
      const numero = `${config.andar + numSequencial}`;
      numerosOficiais.push(numero);

      await prisma.quarto.upsert({
        where: {
          hotelId_numero: {
            hotelId: hotel.id,
            numero,
          },
        },
        update: {
          tipo: config.tipo,
          capacidade: config.capacidade,
          valorDiaria: config.valorDiaria,
          imagemUrl: config.imagemUrl,
          descricao: config.descricao,
        },
        create: {
          hotelId: hotel.id,
          numero,
          tipo: config.tipo,
          capacidade: config.capacidade,
          valorDiaria: config.valorDiaria,
          imagemUrl: config.imagemUrl,
          descricao: config.descricao,
          status: StatusQuarto.DISPONIVEL,
        },
      });
    }
  }

  const quartosExcedentes = await prisma.quarto.findMany({
    where: {
      hotelId: hotel.id,
      numero: { notIn: numerosOficiais },
    },
    select: { id: true },
  });

  if (quartosExcedentes.length > 0) {
    const idsExcedentes = quartosExcedentes.map((q) => q.id);
    const quartoReferencia = await prisma.quarto.findUnique({
      where: {
        hotelId_numero: {
          hotelId: hotel.id,
          numero: '101',
        },
      },
      select: { id: true },
    });

    if (quartoReferencia) {
      await prisma.reserva.updateMany({
        where: {
          hotelId: hotel.id,
          quartoId: { in: idsExcedentes },
        },
        data: { quartoId: quartoReferencia.id },
      });
    }

    await prisma.quarto.deleteMany({
      where: { id: { in: idsExcedentes } },
    });

    console.log(`🧹 ${quartosExcedentes.length} quarto(s) excedente(s) removido(s).`);
  }

  console.log(
    `✅ Total exato de ${numerosOficiais.length} quartos ativos no ${hotel.nome} (Modo teste centavos: ${MODO_TESTE_PRODUCAO ? 'ATIVO' : 'DESATIVADO'})!`
  );
}

main()
  .catch((e) => {
    console.error(e);
    throw e;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });