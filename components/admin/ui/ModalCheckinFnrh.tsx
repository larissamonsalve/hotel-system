'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Baby,
  Banknote,
  Briefcase,
  CheckCheck,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  Loader2,
  LogIn,
  Plane,
  Plus,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardOverviewData } from '@/services/admin-dashboard.service';
import { calcularIdadeAnos, fnrhCheckinSchema } from '@/schemas/admin.schema';

type ReservaItem = DashboardOverviewData['reservas'][number];
type MetodoRecebimento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';
type TipoDoc = 'CPF' | 'RG' | 'PASSAPORTE' | 'CERTIDAO_NASCIMENTO';
type VinculoMenor =
  | 'ADULTO_SEM_VINCULO'
  | 'PAI_MAE'
  | 'RESPONSAVEL_LEGAL'
  | 'AUTORIZACAO_PAIS'
  | 'AUTORIZACAO_JUDICIAL';
type MotivoViagem =
  | 'LAZER'
  | 'NEGOCIOS'
  | 'EVENTOS'
  | 'SAUDE'
  | 'ESTUDOS'
  | 'RELIGIAO'
  | 'OUTROS';
type MeioTransporte =
  | 'AVIAO'
  | 'AUTOMOVEL'
  | 'ONIBUS'
  | 'EMBARCACAO'
  | 'MOTO'
  | 'OUTROS';

interface HospedeFormState {
  modoMenor: boolean;
  nomeCompleto: string;
  tipoDocumento: TipoDoc;
  documento: string;
  dataNascimento: string;
  nacionalidade: string;
  vinculoResponsavel: VinculoMenor;
  autorizacaoConferida: boolean;
  telefone: string;
  email: string;
  cep: string;
  endereco: string;
  cidade: string;
  estado: string;
  pais: string;
}

interface FichaConsultaResponse {
  motivoViagem: MotivoViagem | null;
  meioTransporte: MeioTransporte | null;
  checkInRealISO: string | null;
  checkOutRealISO: string | null;
  hospedes: Array<
    Omit<HospedeFormState, 'modoMenor'> & {
      id: string;
      isTitular: boolean;
      email: string | null;
      cep: string | null;
    }
  >;
}

interface DadosCepNormalizados {
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
}

interface ModalCheckinFnrhProps {
  slug: string;
  modo?: 'CHECKIN' | 'LEITURA';
  corPrincipal: string;
  corSecundaria: string;
  reserva: ReservaItem;
  capacidadeQuarto: number;
  onClose: () => void;
  onSuccess: () => void;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;

const MOTIVOS_VIAGEM: Array<{ id: MotivoViagem; label: string }> = [
  { id: 'LAZER', label: 'Lazer / Férias' },
  { id: 'NEGOCIOS', label: 'Negócios / Trabalho' },
  { id: 'EVENTOS', label: 'Eventos / Congresso' },
  { id: 'SAUDE', label: 'Saúde' },
  { id: 'ESTUDOS', label: 'Estudos / Curso' },
  { id: 'RELIGIAO', label: 'Religião' },
  { id: 'OUTROS', label: 'Outros motivos' },
];

const MEIOS_TRANSPORTE: Array<{ id: MeioTransporte; label: string }> = [
  { id: 'AUTOMOVEL', label: 'Automóvel' },
  { id: 'AVIAO', label: 'Avião' },
  { id: 'EMBARCACAO', label: 'Embarcação / Fluvial' },
  { id: 'ONIBUS', label: 'Ônibus' },
  { id: 'MOTO', label: 'Motocicleta' },
  { id: 'OUTROS', label: 'Outros' },
];

const VINCULOS_MENOR: Array<{ id: VinculoMenor; label: string }> = [
  { id: 'PAI_MAE', label: 'Pai ou Mãe acompanhante' },
  { id: 'RESPONSAVEL_LEGAL', label: 'Responsável legal / Guarda' },
  { id: 'AUTORIZACAO_PAIS', label: 'Autorização escrita dos pais/responsável' },
  { id: 'AUTORIZACAO_JUDICIAL', label: 'Autorização judicial' },
];

const OPCOES_PAGAMENTO: Array<{
  id: MetodoRecebimento;
  titulo: string;
  icon: React.ElementType;
}> = [
  { id: 'PIX', titulo: 'Pix', icon: QrCode },
  { id: 'CARTAO_CREDITO', titulo: 'Crédito', icon: CreditCard },
  { id: 'CARTAO_DEBITO', titulo: 'Débito', icon: Wallet },
  { id: 'DINHEIRO', titulo: 'Dinheiro', icon: Banknote },
];

function sanitizeHex(color: string, fallback: string): string {
  const trimmed = color?.trim() || '';
  return HEX_REGEX.test(trimmed) ? trimmed : fallback;
}

function limparTextoExterno(valor: unknown, limite: number): string {
  if (typeof valor !== 'string') return '';
  return valor.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, limite);
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function formatDateBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function formatarCpfInput(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 11);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  }
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}

function formatarTelefoneInput(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 13);
  if (digitos.length === 0) return '';
  if (digitos.length <= 2) return `(${digitos}`;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }
  return `+${digitos}`;
}

function formatarCepBrasilInput(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 5) return digitos;
  return `${digitos.slice(0, 5)}-${digitos.slice(5)}`;
}

function formatarPostalEstrangeiroInput(valor: string): string {
  return valor.replace(/[^0-9A-Za-z -]/g, '').toUpperCase().slice(0, 15);
}

function isPaisBrasil(pais: string): boolean {
  const limpo = pais
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return limpo === 'brasil' || limpo === 'brazil';
}

async function consultarCepComFallback(
  cepOitoDigitos: string,
  signal: AbortSignal
): Promise<DadosCepNormalizados | null> {
  try {
    const resBrasilApi = await fetch(
      `https://brasilapi.com.br/api/cep/v1/${cepOitoDigitos}`,
      { method: 'GET', signal }
    );

    if (resBrasilApi.ok) {
      const json = (await resBrasilApi.json()) as {
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
      };

      const cidade = limparTextoExterno(json.city, 80);
      const uf = limparTextoExterno(json.state, 50);
      if (cidade && uf) {
        return {
          logradouro: limparTextoExterno(json.street, 120),
          bairro: limparTextoExterno(json.neighborhood, 60),
          cidade,
          uf,
        };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  const resViaCep = await fetch(
    `https://viacep.com.br/ws/${cepOitoDigitos}/json/`,
    { method: 'GET', signal }
  );

  if (!resViaCep.ok) return null;

  const jsonVia = (await resViaCep.json()) as {
    erro?: boolean;
    logradouro?: string;
    bairro?: string;
    localidade?: string;
    uf?: string;
  };

  if (jsonVia.erro) return null;

  const cidade = limparTextoExterno(jsonVia.localidade, 80);
  const uf = limparTextoExterno(jsonVia.uf, 50);
  if (!cidade || !uf) return null;

  return {
    logradouro: limparTextoExterno(jsonVia.logradouro, 120),
    bairro: limparTextoExterno(jsonVia.bairro, 60),
    cidade,
    uf,
  };
}

function getLocalTodayParts(): { year: number; month: string; day: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Manaus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return { year, month, day };
}

function getTodayLocalISO(): string {
  const { year, month, day } = getLocalTodayParts();
  return `${year}-${month}-${day}`;
}

function getMaxBirthDateAdultISO(): string {
  const { year, month, day } = getLocalTodayParts();
  return `${year - 18}-${month}-${day}`;
}

function criarAcompanhanteVazio(
  modoMenor: boolean = false,
  tipoInicial: TipoDoc = 'CPF',
  vinculoInicial: VinculoMenor = 'ADULTO_SEM_VINCULO'
): HospedeFormState {
  return {
    modoMenor,
    nomeCompleto: '',
    tipoDocumento: tipoInicial,
    documento: '',
    dataNascimento: '',
    nacionalidade: 'Brasileira',
    vinculoResponsavel: vinculoInicial,
    autorizacaoConferida: false,
    telefone: '',
    email: '',
    cep: '',
    endereco: '',
    cidade: '',
    estado: '',
    pais: 'Brasil',
  };
}

function serializarHospedeParaValidacao(h: HospedeFormState) {
  return {
    nomeCompleto: h.nomeCompleto,
    tipoDocumento: h.tipoDocumento,
    documento: h.documento,
    dataNascimento: h.dataNascimento,
    nacionalidade: h.nacionalidade,
    vinculoResponsavel: h.vinculoResponsavel,
    autorizacaoConferida: h.autorizacaoConferida,
    telefone: h.telefone,
    email: h.email,
    cep: h.cep,
    endereco: h.endereco,
    cidade: h.cidade,
    estado: h.estado,
    pais: h.pais,
  };
}

export default function ModalCheckinFnrh({
  slug,
  modo = 'CHECKIN',
  corPrincipal,
  corSecundaria,
  reserva,
  capacidadeQuarto,
  onClose,
  onSuccess,
}: ModalCheckinFnrhProps) {
  const corPrimariaSegura = sanitizeHex(corPrincipal, '#1B2A41');
  const corSecundariaSegura = sanitizeHex(corSecundaria, '#8B1E32');
  const somenteLeitura = modo === 'LEITURA';
  const maxAdultBirthISO = useMemo(() => getMaxBirthDateAdultISO(), []);
  const hojeISO = useMemo(() => getTodayLocalISO(), []);
  const limiteOcupantes = Math.max(1, capacidadeQuarto);
  const maxAcompanhantes = Math.max(0, limiteOcupantes - 1);

  const [abaHospedeIdx, setAbaHospedeIdx] = useState<number>(0);
  const abaAtualRef = useRef<number>(0);
  const enderecoInputRef = useRef<HTMLInputElement | null>(null);
  const cepAbortRef = useRef<AbortController | null>(null);

  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState<{
    abaIdx: number;
    tipo: 'ok' | 'info';
    texto: string;
  } | null>(null);

  const [motivoViagem, setMotivoViagem] = useState<MotivoViagem>('LAZER');
  const [meioTransporte, setMeioTransporte] =
    useState<MeioTransporte>('AUTOMOVEL');

  const [titular, setTitular] = useState<HospedeFormState>(() => ({
    modoMenor: false,
    nomeCompleto: reserva.hospedeNome || '',
    tipoDocumento: 'CPF',
    documento: '',
    dataNascimento: '',
    nacionalidade: 'Brasileira',
    vinculoResponsavel: 'ADULTO_SEM_VINCULO',
    autorizacaoConferida: false,
    telefone: formatarTelefoneInput(reserva.hospedeWhatsapp || ''),
    email: reserva.hospedeEmail || '',
    cep: '',
    endereco: '',
    cidade: '',
    estado: '',
    pais: 'Brasil',
  }));

  const [acompanhantes, setAcompanhantes] = useState<HospedeFormState[]>([]);

  const saldoCalculado = Math.max(
    0,
    Math.round((reserva.valorTotal - reserva.valorPago) * 100) / 100
  );
  const valorPendente =
    reserva.saldoPendente > 0 ? reserva.saldoPendente : saldoCalculado;
  const possuiSaldoPendente = !somenteLeitura && valorPendente > 0;

  const [metodoSaldo, setMetodoSaldo] = useState<MetodoRecebimento>('PIX');
  const [confirmouRecebimento, setConfirmouRecebimento] = useState(false);

  const [carregandoFicha, setCarregandoFicha] = useState<boolean>(somenteLeitura);
  const [fichaExistenteVazia, setFichaExistenteVazia] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [campoComErro, setCampoComErro] = useState<string | null>(null);

  useEffect(() => {
    abaAtualRef.current = abaHospedeIdx;
  }, [abaHospedeIdx]);

  useEffect(() => {
    return () => {
      cepAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !salvando) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, salvando]);

  useEffect(() => {
    if (!somenteLeitura) return;

    let cancelado = false;

    const buscarFichaSalva = async () => {
      try {
        const res = await fetch(
          `/api/admin/${encodeURIComponent(slug)}/reservas?reservaId=${encodeURIComponent(reserva.id)}`,
          { method: 'GET', cache: 'no-store' }
        );

        if (!res.ok) {
          if (!cancelado) {
            setErroGeral('Não foi possível carregar os dados da Ficha.');
            setCarregandoFicha(false);
          }
          return;
        }

        const json = (await res.json()) as FichaConsultaResponse;
        if (cancelado) return;

        if (!json.hospedes || json.hospedes.length === 0) {
          setFichaExistenteVazia(true);
          setCarregandoFicha(false);
          return;
        }

        if (json.motivoViagem) setMotivoViagem(json.motivoViagem);
        if (json.meioTransporte) setMeioTransporte(json.meioTransporte);

        const regTitular =
          json.hospedes.find((h) => h.isTitular) || json.hospedes[0];
        const regAcompanhantes = json.hospedes.filter(
          (h) => h.id !== regTitular.id
        );

        const paisTitular = regTitular.pais || 'Brasil';

        setTitular({
          modoMenor: false,
          nomeCompleto: regTitular.nomeCompleto,
          tipoDocumento: regTitular.tipoDocumento,
          documento:
            regTitular.tipoDocumento === 'CPF'
              ? formatarCpfInput(regTitular.documento)
              : regTitular.documento,
          dataNascimento: regTitular.dataNascimento,
          nacionalidade: regTitular.nacionalidade,
          vinculoResponsavel: regTitular.vinculoResponsavel || 'ADULTO_SEM_VINCULO',
          autorizacaoConferida: Boolean(regTitular.autorizacaoConferida),
          telefone: formatarTelefoneInput(regTitular.telefone),
          email: regTitular.email || '',
          cep: regTitular.cep
            ? isPaisBrasil(paisTitular)
              ? formatarCepBrasilInput(regTitular.cep)
              : regTitular.cep
            : '',
          endereco: regTitular.endereco,
          cidade: regTitular.cidade,
          estado: regTitular.estado,
          pais: paisTitular,
        });

        setAcompanhantes(
          regAcompanhantes.map((ac) => {
            const idadeSalva = calcularIdadeAnos(ac.dataNascimento);
            const eraMenor =
              (idadeSalva >= 0 && idadeSalva < 18) ||
              (ac.vinculoResponsavel !== undefined &&
                ac.vinculoResponsavel !== 'ADULTO_SEM_VINCULO');
            const paisAcomp = ac.pais || 'Brasil';

            return {
              modoMenor: eraMenor,
              nomeCompleto: ac.nomeCompleto,
              tipoDocumento: ac.tipoDocumento,
              documento:
                ac.tipoDocumento === 'CPF'
                  ? formatarCpfInput(ac.documento)
                  : ac.documento,
              dataNascimento: ac.dataNascimento,
              nacionalidade: ac.nacionalidade,
              vinculoResponsavel: ac.vinculoResponsavel || 'ADULTO_SEM_VINCULO',
              autorizacaoConferida: Boolean(ac.autorizacaoConferida),
              telefone: formatarTelefoneInput(ac.telefone),
              email: ac.email || '',
              cep: ac.cep
                ? isPaisBrasil(paisAcomp)
                  ? formatarCepBrasilInput(ac.cep)
                  : ac.cep
                : '',
              endereco: ac.endereco,
              cidade: ac.cidade,
              estado: ac.estado,
              pais: paisAcomp,
            };
          })
        );

        setCarregandoFicha(false);
      } catch {
        if (!cancelado) {
          setErroGeral('Erro de conexão ao consultar a Ficha.');
          setCarregandoFicha(false);
        }
      }
    };

    void buscarFichaSalva();

    return () => {
      cancelado = true;
    };
  }, [reserva.id, slug, somenteLeitura]);

  const hospedeAtivo: HospedeFormState =
    abaHospedeIdx === 0
      ? titular
      : acompanhantes[abaHospedeIdx - 1] || criarAcompanhanteVazio();

  const resideNoBrasil = isPaisBrasil(hospedeAtivo.pais);

  const idadeHospedeAtivo = hospedeAtivo.dataNascimento
    ? calcularIdadeAnos(hospedeAtivo.dataNascimento)
    : null;

  const exibirBlocoMenor =
    abaHospedeIdx > 0 &&
    (idadeHospedeAtivo !== null && idadeHospedeAtivo >= 0
      ? idadeHospedeAtivo < 18
      : hospedeAtivo.modoMenor);

  const qtdMenoresTotal = useMemo(
    () =>
      acompanhantes.filter((ac) => {
        if (ac.dataNascimento) {
          const idade = calcularIdadeAnos(ac.dataNascimento);
          if (idade >= 0) return idade < 18;
        }
        return ac.modoMenor;
      }).length,
    [acompanhantes]
  );

  const atualizarHospedePorIndice = (
    indiceAlvo: number,
    atualizador: (atual: HospedeFormState) => HospedeFormState
  ) => {
    if (indiceAlvo === 0) {
      setTitular((prev) => atualizador(prev));
    } else {
      const idxAcomp = indiceAlvo - 1;
      setAcompanhantes((prev) =>
        prev.map((item, i) => (i === idxAcomp ? atualizador(item) : item))
      );
    }
  };

  const atualizarHospedeAtivo = (parcial: Partial<HospedeFormState>) => {
    if (somenteLeitura) return;
    setErroGeral(null);
    setCampoComErro(null);
    atualizarHospedePorIndice(abaHospedeIdx, (prev) => ({
      ...prev,
      ...parcial,
    }));
  };

  const buscarEnderecoPorCep = async (cepCru: string, indiceAlvo: number) => {
    const digitos = cepCru.replace(/\D/g, '');
    if (digitos.length !== 8 || /^(\d)\1{7}$/.test(digitos)) return;

    cepAbortRef.current?.abort();
    const controller = new AbortController();
    cepAbortRef.current = controller;

    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, 4500);

    setBuscandoCep(true);
    setAvisoCep(null);

    try {
      const resultado = await consultarCepComFallback(
        digitos,
        controller.signal
      );

      if (controller.signal.aborted) return;

      if (!resultado) {
        setAvisoCep({
          abaIdx: indiceAlvo,
          tipo: 'info',
          texto: 'CEP não localizado — preencha manualmente',
        });
        return;
      }

      const temLogradouro = resultado.logradouro.length > 0;
      const enderecoMontado = temLogradouro
        ? `${resultado.logradouro}${resultado.bairro ? ` (${resultado.bairro})` : ''}, nº `
        : null;

      atualizarHospedePorIndice(indiceAlvo, (atual) => ({
        ...atual,
        cidade: resultado.cidade,
        estado: resultado.uf,
        pais: 'Brasil',
        endereco:
          enderecoMontado !== null ? enderecoMontado : atual.endereco,
      }));

      setAvisoCep({
        abaIdx: indiceAlvo,
        tipo: 'ok',
        texto: temLogradouro
          ? 'Endereço localizado! Complete com o número'
          : `${resultado.cidade}/${resultado.uf} localizado! Informe rua e nº`,
      });

      if (abaAtualRef.current === indiceAlvo) {
        window.requestAnimationFrame(() => {
          const input = enderecoInputRef.current;
          if (input) {
            input.focus();
            const tamanho = input.value.length;
            input.setSelectionRange(tamanho, tamanho);
          }
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setAvisoCep({
        abaIdx: indiceAlvo,
        tipo: 'info',
        texto: 'Busca indisponível — preencha manualmente',
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (cepAbortRef.current === controller) {
        setBuscandoCep(false);
      }
    }
  };

  const handleAlterarCep = (valorDigitado: string) => {
    if (somenteLeitura) return;
    setAvisoCep(null);

    if (resideNoBrasil) {
      const formatado = formatarCepBrasilInput(valorDigitado);
      atualizarHospedeAtivo({ cep: formatado });

      const digitos = formatado.replace(/\D/g, '');
      if (digitos.length === 8) {
        void buscarEnderecoPorCep(digitos, abaHospedeIdx);
      } else {
        cepAbortRef.current?.abort();
        setBuscandoCep(false);
      }
    } else {
      atualizarHospedeAtivo({
        cep: formatarPostalEstrangeiroInput(valorDigitado),
      });
    }
  };

  const handleAdicionarAcompanhante = (perfil: 'ADULTO' | 'MENOR') => {
    if (somenteLeitura || acompanhantes.length >= maxAcompanhantes) return;
    const novo =
      perfil === 'MENOR'
        ? criarAcompanhanteVazio(true, 'CERTIDAO_NASCIMENTO', 'PAI_MAE')
        : criarAcompanhanteVazio(false, 'CPF', 'ADULTO_SEM_VINCULO');
    const proximoIndice = acompanhantes.length + 1;
    setAcompanhantes((prev) => [...prev, novo]);
    setAbaHospedeIdx(proximoIndice);
    setAvisoCep(null);
    setErroGeral(null);
  };

  const handleRemoverAcompanhante = (idxAcomp: number) => {
    if (somenteLeitura) return;
    setAcompanhantes((prev) => prev.filter((_, i) => i !== idxAcomp));
    setAbaHospedeIdx((atual) => {
      if (atual === idxAcomp + 1) return 0;
      if (atual > idxAcomp + 1) return atual - 1;
      return atual;
    });
    setAvisoCep(null);
    setErroGeral(null);
  };

  const copiarEnderecoDoTitular = () => {
    if (somenteLeitura || abaHospedeIdx === 0) return;
    setAvisoCep(null);
    atualizarHospedeAtivo({
      telefone: titular.telefone,
      nacionalidade: titular.nacionalidade,
      cep: titular.cep,
      endereco: titular.endereco,
      cidade: titular.cidade,
      estado: titular.estado,
      pais: titular.pais,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (somenteLeitura) return;

    setErroGeral(null);
    setCampoComErro(null);

    const payloadFicha = {
      motivoViagem,
      meioTransporte,
      titular: serializarHospedeParaValidacao(titular),
      acompanhantes: acompanhantes.map(serializarHospedeParaValidacao),
    };

    const validacao = fnrhCheckinSchema.safeParse(payloadFicha);
    if (!validacao.success) {
      const issue = validacao.error.issues[0];
      const caminho = issue.path;

      if (caminho[0] === 'titular') {
        setAbaHospedeIdx(0);
        setCampoComErro(String(caminho[1] || ''));
        setErroGeral(`Titular: ${issue.message}`);
        return;
      }

      if (caminho[0] === 'acompanhantes' && typeof caminho[1] === 'number') {
        const idxAcomp = caminho[1];
        setAbaHospedeIdx(idxAcomp + 1);
        setCampoComErro(String(caminho[2] || ''));
        setErroGeral(`Acompanhante ${idxAcomp + 1}: ${issue.message}`);
        return;
      }

      setErroGeral(issue.message || 'Verifique os campos obrigatórios da Ficha.');
      return;
    }

    if (possuiSaldoPendente && !confirmouRecebimento) {
      setErroGeral(
        `Confirme o recebimento do saldo restante de ${formatBRL(valorPendente)} para liberar o check-in.`
      );
      return;
    }

    setSalvando(true);

    try {
      const res = await fetch(`/api/admin/${encodeURIComponent(slug)}/reservas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservaId: reserva.id,
          acao: 'INICIAR_CHECKIN',
          fnrh: validacao.data,
          ...(possuiSaldoPendente
            ? {
                metodoSaldo,
                confirmarQuitacaoSaldo: true,
              }
            : {}),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErroGeral(
          json.error || 'Não foi possível concluir o registro da Ficha e check-in.'
        );
        return;
      }

      onSuccess();
    } catch {
      setErroGeral('Erro de conexão com o servidor.');
    } finally {
      setSalvando(false);
    }
  };

  const classeInput = (nomeCampo: string) =>
    `w-full px-3 py-2 border rounded-xl text-xs sm:text-sm font-medium outline-none transition-all disabled:bg-slate-100 disabled:text-slate-600 ${
      campoComErro === nomeCampo
        ? 'border-red-400 bg-red-50/30 ring-2 ring-red-500/10'
        : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 focus:bg-white focus:border-slate-800'
    }`;

  const digitosCepAtivo = hospedeAtivo.cep.replace(/\D/g, '');
  const podeBuscarCepManual =
    !somenteLeitura && resideNoBrasil && digitosCepAtivo.length === 8;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
      className="hs-ficha-backdrop fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[3px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <style>{`
        @keyframes hsFichaBackdrop {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes hsFichaSpring {
          0% { opacity: 0; transform: translateY(12px) scale(0.975); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes hsMinorReveal {
          0% { opacity: 0; transform: translateY(-4px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .hs-ficha-backdrop {
          animation: hsFichaBackdrop 0.2s ease-out forwards;
        }
        .hs-ficha-modal {
          animation: hsFichaSpring 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .hs-minor-reveal {
          animation: hsMinorReveal 0.22s ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-ficha-backdrop, .hs-ficha-modal, .hs-minor-reveal {
            animation: none !important;
          }
        }
      `}</style>

      <div className="hs-ficha-modal bg-white rounded-[26px] max-w-5xl w-full shadow-[0_28px_70px_-15px_rgba(15,23,42,0.5)] border border-slate-200/85 overflow-hidden max-h-[94dvh] flex flex-col">
        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-slate-50/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs"
              style={{
                backgroundColor: `${corPrimariaSegura}14`,
                color: corPrimariaSegura,
              }}
            >
              {somenteLeitura ? (
                <FileCheck2 className="w-5 h-5" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  {somenteLeitura
                    ? 'Ficha de Cadastro do Hóspede'
                    : 'Check-in e Cadastro de Dados do Hóspede'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white font-mono">
                  #{reserva.codigoLocalizador}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                Quarto <strong className="text-slate-700">{reserva.quartoNumero}</strong> (
                {reserva.quartoTipo} · até {limiteOcupantes}{' '}
                {limiteOcupantes === 1 ? 'hóspede' : 'hóspedes'}) · Estadia{' '}
                {formatDateBR(reserva.checkInISO)} → {formatDateBR(reserva.checkOutISO)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={salvando}
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {carregandoFicha ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            <p className="text-xs font-medium">Carregando dados da Ficha...</p>
          </div>
        ) : fichaExistenteVazia ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              Esta estadia foi iniciada antes da ativação da Ficha digital e não possui ficha vinculada.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col flex-1 overflow-y-auto"
          >
            <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-between space-y-3.5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAbaHospedeIdx(0);
                          setAvisoCep(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          abaHospedeIdx === 0
                            ? 'bg-slate-900 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Titular
                      </button>

                      {acompanhantes.map((ac, idx) => {
                        const ativo = abaHospedeIdx === idx + 1;
                        const idadeAc = ac.dataNascimento
                          ? calcularIdadeAnos(ac.dataNascimento)
                          : null;
                        const ehMenorTag =
                          idadeAc !== null && idadeAc >= 0
                            ? idadeAc < 18
                            : ac.modoMenor;

                        return (
                          <div
                            key={`tab-acomp-${idx}`}
                            className={`inline-flex items-center rounded-xl text-xs font-bold transition-all ${
                              ativo
                                ? 'bg-slate-900 text-white shadow-2xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setAbaHospedeIdx(idx + 1);
                                setAvisoCep(null);
                              }}
                              className="px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Acomp. {idx + 1}</span>
                              {ehMenorTag && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                                    ativo
                                      ? 'bg-amber-400/25 text-amber-200'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  Menor
                                </span>
                              )}
                            </button>
                            {!somenteLeitura && (
                              <button
                                type="button"
                                onClick={() => handleRemoverAcompanhante(idx)}
                                title="Remover acompanhante"
                                className="pr-2 pl-0.5 py-1.5 opacity-75 hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {!somenteLeitura &&
                        acompanhantes.length < maxAcompanhantes && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdicionarAcompanhante('ADULTO')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Adulto
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdicionarAcompanhante('MENOR')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-xs font-semibold text-amber-800 transition-colors cursor-pointer"
                            >
                              <Baby className="w-3.5 h-3.5" />
                              Menor de idade
                            </button>
                          </div>
                        )}
                    </div>

                    {!somenteLeitura && abaHospedeIdx > 0 && (
                      <button
                        type="button"
                        onClick={copiarEnderecoDoTitular}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100/80 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Mesmo endereço do titular
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-8">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Nome completo (
                        {abaHospedeIdx === 0
                          ? 'Titular'
                          : `Acompanhante ${abaHospedeIdx}`}
                        )
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={120}
                        value={hospedeAtivo.nomeCompleto}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ nomeCompleto: e.target.value })
                        }
                        placeholder="Nome e sobrenome conforme documento"
                        className={classeInput('nomeCompleto')}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Nacionalidade
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={60}
                        value={hospedeAtivo.nacionalidade}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ nacionalidade: e.target.value })
                        }
                        placeholder={
                          hospedeAtivo.tipoDocumento === 'PASSAPORTE'
                            ? 'Ex.: Argentina, EUA'
                            : 'Brasileira'
                        }
                        className={classeInput('nacionalidade')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Documento
                      </label>
                      <select
                        disabled={somenteLeitura}
                        value={hospedeAtivo.tipoDocumento}
                        onChange={(e) => {
                          const novoTipo = e.target.value as TipoDoc;
                          setAvisoCep(null);
                          atualizarHospedeAtivo({
                            tipoDocumento: novoTipo,
                            documento: '',
                            nacionalidade:
                              novoTipo === 'PASSAPORTE' &&
                              hospedeAtivo.nacionalidade === 'Brasileira'
                                ? ''
                                : novoTipo !== 'PASSAPORTE' &&
                                    !hospedeAtivo.nacionalidade
                                  ? 'Brasileira'
                                  : hospedeAtivo.nacionalidade,
                            pais:
                              novoTipo === 'PASSAPORTE' &&
                              isPaisBrasil(hospedeAtivo.pais)
                                ? ''
                                : novoTipo !== 'PASSAPORTE' &&
                                    !hospedeAtivo.pais.trim()
                                  ? 'Brasil'
                                  : hospedeAtivo.pais,
                          });
                        }}
                        className={classeInput('tipoDocumento')}
                      >
                        <option value="CPF">CPF</option>
                        <option value="CERTIDAO_NASCIMENTO">Certidão de Nasc.</option>
                        <option value="RG">RG</option>
                        <option value="PASSAPORTE">Passaporte</option>
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        {hospedeAtivo.tipoDocumento === 'CPF'
                          ? 'Número do CPF'
                          : hospedeAtivo.tipoDocumento === 'PASSAPORTE'
                            ? 'Nº do Passaporte'
                            : 'Número do documento'}
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={hospedeAtivo.tipoDocumento === 'CPF' ? 14 : 25}
                        value={hospedeAtivo.documento}
                        onChange={(e) =>
                          atualizarHospedeAtivo({
                            documento:
                              hospedeAtivo.tipoDocumento === 'CPF'
                                ? formatarCpfInput(e.target.value)
                                : e.target.value
                                    .replace(/[^A-Za-z0-9./-]/g, '')
                                    .toUpperCase(),
                          })
                        }
                        placeholder={
                          hospedeAtivo.tipoDocumento === 'CPF'
                            ? '000.000.000-00'
                            : hospedeAtivo.tipoDocumento === 'PASSAPORTE'
                              ? 'AA000000'
                              : 'Nº registro / RG'
                        }
                        className={classeInput('documento')}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Nascimento
                      </label>
                      <input
                        type="date"
                        required
                        disabled={somenteLeitura}
                        max={abaHospedeIdx === 0 ? maxAdultBirthISO : hojeISO}
                        value={hospedeAtivo.dataNascimento}
                        onChange={(e) => {
                          const novaData = e.target.value;

                          if (abaHospedeIdx === 0) {
                            atualizarHospedeAtivo({ dataNascimento: novaData });
                            return;
                          }

                          const idadeCalc = novaData
                            ? calcularIdadeAnos(novaData)
                            : null;

                          if (idadeCalc !== null && idadeCalc >= 0) {
                            const menorDetectado = idadeCalc < 18;
                            atualizarHospedeAtivo({
                              dataNascimento: novaData,
                              modoMenor: menorDetectado,
                              vinculoResponsavel: menorDetectado
                                ? hospedeAtivo.vinculoResponsavel ===
                                  'ADULTO_SEM_VINCULO'
                                  ? 'PAI_MAE'
                                  : hospedeAtivo.vinculoResponsavel
                                : 'ADULTO_SEM_VINCULO',
                              autorizacaoConferida: menorDetectado
                                ? hospedeAtivo.autorizacaoConferida
                                : false,
                            });
                          } else {
                            atualizarHospedeAtivo({ dataNascimento: novaData });
                          }
                        }}
                        className={classeInput('dataNascimento')}
                      />
                    </div>
                  </div>

                  {exibirBlocoMenor && (
                    <div className="hs-minor-reveal grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-amber-50/60 border border-amber-200/80 rounded-xl p-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1">
                          Vínculo / Autorização (ECA Art. 82)
                        </label>
                        <select
                          disabled={somenteLeitura}
                          value={
                            hospedeAtivo.vinculoResponsavel ===
                            'ADULTO_SEM_VINCULO'
                              ? 'PAI_MAE'
                              : hospedeAtivo.vinculoResponsavel
                          }
                          onChange={(e) =>
                            atualizarHospedeAtivo({
                              vinculoResponsavel: e.target.value as VinculoMenor,
                            })
                          }
                          className={classeInput('vinculoResponsavel')}
                        >
                          {VINCULOS_MENOR.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-6">
                        <label className="flex items-start gap-2 cursor-pointer pt-1 sm:pt-3">
                          <input
                            type="checkbox"
                            disabled={somenteLeitura}
                            checked={hospedeAtivo.autorizacaoConferida}
                            onChange={(e) =>
                              atualizarHospedeAtivo({
                                autorizacaoConferida: e.target.checked,
                              })
                            }
                            className="mt-0.5 h-4 w-4 rounded border-amber-300 cursor-pointer disabled:opacity-50"
                          />
                          <span className="text-[11px] font-semibold text-amber-950 leading-snug">
                            Documento e autorização do menor conferidos na recepção
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Telefone {abaHospedeIdx > 0 ? '(opcional)' : ''}
                      </label>
                      <input
                        type="tel"
                        required={abaHospedeIdx === 0}
                        disabled={somenteLeitura}
                        maxLength={16}
                        value={hospedeAtivo.telefone}
                        onChange={(e) =>
                          atualizarHospedeAtivo({
                            telefone: formatarTelefoneInput(e.target.value),
                          })
                        }
                        placeholder="(92) 99999-9999"
                        className={classeInput('telefone')}
                      />
                    </div>

                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        E-mail {abaHospedeIdx > 0 ? '(opcional)' : ''}
                      </label>
                      <input
                        type="email"
                        required={abaHospedeIdx === 0}
                        disabled={somenteLeitura}
                        maxLength={120}
                        value={hospedeAtivo.email}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ email: e.target.value })
                        }
                        placeholder="hospede@email.com"
                        className={classeInput('email')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {resideNoBrasil ? 'CEP' : 'Código Postal'}
                        </label>
                        {buscandoCep && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Buscando
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          type="text"
                          inputMode={resideNoBrasil ? 'numeric' : 'text'}
                          disabled={somenteLeitura}
                          maxLength={resideNoBrasil ? 9 : 15}
                          value={hospedeAtivo.cep}
                          onChange={(e) => handleAlterarCep(e.target.value)}
                          placeholder={
                            resideNoBrasil ? '69100-000' : 'Opcional (ZIP)'
                          }
                          className={`${classeInput('cep')} ${
                            podeBuscarCepManual ? 'pr-8' : ''
                          }`}
                        />

                        {podeBuscarCepManual && !buscandoCep && (
                          <button
                            type="button"
                            onClick={() =>
                              void buscarEnderecoPorCep(
                                digitosCepAtivo,
                                abaHospedeIdx
                              )
                            }
                            title="Consultar CEP novamente"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-8">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Endereço residencial (rua, nº e bairro)
                        </label>
                        {avisoCep && avisoCep.abaIdx === abaHospedeIdx && (
                          <span
                            className={`text-[10px] font-semibold truncate ${
                              avisoCep.tipo === 'ok'
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {avisoCep.texto}
                          </span>
                        )}
                      </div>
                      <input
                        ref={enderecoInputRef}
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={180}
                        value={hospedeAtivo.endereco}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ endereco: e.target.value })
                        }
                        placeholder="Ex.: Av. Sete de Setembro, 120, Centro"
                        className={classeInput('endereco')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Cidade
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={80}
                        value={hospedeAtivo.cidade}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ cidade: e.target.value })
                        }
                        placeholder={
                          resideNoBrasil ? 'Ex.: Manaus' : 'Ex.: Buenos Aires'
                        }
                        className={classeInput('cidade')}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Estado / UF
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={50}
                        value={hospedeAtivo.estado}
                        onChange={(e) =>
                          atualizarHospedeAtivo({ estado: e.target.value })
                        }
                        placeholder={resideNoBrasil ? 'AM' : 'Província'}
                        className={classeInput('estado')}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        País de residência
                      </label>
                      <input
                        type="text"
                        required
                        disabled={somenteLeitura}
                        maxLength={60}
                        value={hospedeAtivo.pais}
                        onChange={(e) => {
                          const novoPais = e.target.value;
                          setAvisoCep(null);
                          atualizarHospedeAtivo({
                            pais: novoPais,
                            cep: isPaisBrasil(novoPais)
                              ? formatarCepBrasilInput(hospedeAtivo.cep)
                              : formatarPostalEstrangeiroInput(hospedeAtivo.cep),
                          });
                        }}
                        placeholder="Ex.: Brasil"
                        className={classeInput('pais')}
                      />
                    </div>
                  </div>
                </div>

                {erroGeral && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{erroGeral}</span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-slate-50/90 border border-slate-200/85 p-4 flex flex-col justify-between space-y-3.5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <Plane className="w-3.5 h-3.5" />
                      Dados da viagem (Ficha)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                      <Users className="w-3 h-3" />
                      {1 + acompanhantes.length}/{limiteOcupantes} hósp.
                      {qtdMenoresTotal > 0 ? ` · ${qtdMenoresTotal} menor(es)` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Motivo da viagem
                      </label>
                      <div className="relative">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                        <select
                          disabled={somenteLeitura}
                          value={motivoViagem}
                          onChange={(e) =>
                            setMotivoViagem(e.target.value as MotivoViagem)
                          }
                          className="w-full pl-8 pr-2.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-800 outline-none disabled:bg-slate-100"
                        >
                          {MOTIVOS_VIAGEM.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Meio de transporte
                      </label>
                      <select
                        disabled={somenteLeitura}
                        value={meioTransporte}
                        onChange={(e) =>
                          setMeioTransporte(e.target.value as MeioTransporte)
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-800 outline-none disabled:bg-slate-100"
                      >
                        {MEIOS_TRANSPORTE.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {possuiSaldoPendente ? (
                    <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                          Total ({formatBRL(reserva.valorTotal)}) · Pago (
                          {formatBRL(reserva.valorPago)})
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-100">
                        <span className="text-xs font-bold text-slate-900">
                          Receber na entrada
                        </span>
                        <strong className="text-base font-extrabold text-emerald-700">
                          {formatBRL(valorPendente)}
                        </strong>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {OPCOES_PAGAMENTO.map((op) => {
                          const Icon = op.icon;
                          const ativo = metodoSaldo === op.id;
                          return (
                            <button
                              key={op.id}
                              type="button"
                              onClick={() => setMetodoSaldo(op.id)}
                              style={
                                ativo
                                  ? {
                                      backgroundColor: corPrimariaSegura,
                                      borderColor: corPrimariaSegura,
                                    }
                                  : undefined
                              }
                              className={`px-2.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                ativo
                                  ? 'text-white shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{op.titulo}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div
                        onClick={() => {
                          setConfirmouRecebimento((prev) => !prev);
                          setErroGeral(null);
                        }}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                          confirmouRecebimento
                            ? 'bg-emerald-50/80 border-emerald-300'
                            : 'bg-amber-50/60 border-amber-200'
                        }`}
                      >
                        <span className="text-[11px] font-bold text-slate-800">
                          Confirmo o recebimento de {formatBRL(valorPendente)}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={confirmouRecebimento}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmouRecebimento((prev) => !prev);
                            setErroGeral(null);
                          }}
                          className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer"
                          style={{
                            backgroundColor: confirmouRecebimento
                              ? '#059669'
                              : '#cbd5e1',
                          }}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              confirmouRecebimento
                                ? 'translate-x-4'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-emerald-50/75 rounded-xl border border-emerald-200/80 p-3 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        Hospedagem 100% quitada
                      </span>
                      <strong className="font-extrabold text-emerald-800">
                        {formatBRL(reserva.valorTotal)}
                      </strong>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 leading-snug flex items-start gap-1.5 pt-1">
                  <ShieldCheck
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    style={{ color: corPrimariaSegura }}
                  />
                  <span>
                    Conformidade com a FNRH (Lei nº 11.771/2008 e Portaria MTur
                    nº 41) e proteção de menores (ECA Art. 82).
                  </span>
                </p>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={salvando}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
              >
                {somenteLeitura ? 'Fechar' : 'Cancelar'}
              </button>

              {!somenteLeitura && (
                <button
                  type="submit"
                  disabled={
                    salvando || (possuiSaldoPendente && !confirmouRecebimento)
                  }
                  style={{
                    backgroundColor:
                      !possuiSaldoPendente || confirmouRecebimento
                        ? '#059669'
                        : corSecundariaSegura,
                  }}
                  className="group relative overflow-hidden px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <span
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                    aria-hidden="true"
                  />
                  {salvando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Registrando Check-in...</span>
                    </>
                  ) : (
                    <>
                      <CheckCheck className="w-4 h-4" />
                      <span>Confirmar Ficha e Iniciar Check-in</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}