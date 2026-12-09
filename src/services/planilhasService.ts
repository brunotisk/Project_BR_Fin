import { supabase } from './supabase'
import { databaseProvider } from './databaseProvider'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { CartaoControleItem, FechamentoMensal, LancamentoPoker } from '../types'

// Dados iniciais baseados nas planilhas reais fornecidas pelo usuário
export const FECHAMENTOS_INICIAIS_MAP: Record<string, FechamentoMensal> = {
  'Outubro': {
    id: 'fechamento-outubro',
    mes_ano: 'Outubro',
    valor_cartoes: 32590,
    valor_contas: 1000,
    valor_dinheiro: 1350,
    valor_pix: 2000,
    valor_conta_corrente: 1000,
    valor_salario: 0,
    valor_necessario: 29240
  },
  'Novembro': {
    id: 'fechamento-novembro',
    mes_ano: 'Novembro',
    valor_cartoes: 36380,
    valor_contas: 1200,
    valor_dinheiro: 1500,
    valor_pix: 2500,
    valor_conta_corrente: 2000,
    valor_salario: 0,
    valor_necessario: 31580
  }
}

export const FECHAMENTO_INICIAL: FechamentoMensal = FECHAMENTOS_INICIAIS_MAP['Outubro']

// Lançamentos fiéis à nova imagem fornecida (31/out, 30/out, somando 37.325,00 e 1.325,05 de taxas)
export const LANCAMENTOS_POKER_INICIAIS: LancamentoPoker[] = [
  // Sessão 31/out (BuyIN: 9.225, Taxa: 225, CASHout: 14.655, NET: 5.205)
  { id: 'p-1', mes_base: 'Novembro', data_cartao: '31/out', cartao_nome: '', local: 'MonteCarlo', valor: 1500, taxa: 0, ordem: 1 },
  { id: 'p-2', mes_base: 'Novembro', data_cartao: '31/out', cartao_nome: '', local: 'MonteCarlo', valor: 3000, taxa: 0, ordem: 2 },
  { id: 'p-3', mes_base: 'Novembro', data_cartao: '31/out', cartao_nome: '', local: 'H2', valor: 3150, taxa: 150, ordem: 3 },
  { id: 'p-4', mes_base: 'Novembro', data_cartao: '31/out', cartao_nome: '', local: 'H2', valor: 1575, taxa: 75, ordem: 4 },

  // Sessão 30/out Nubank (BuyIN: 6.275, Taxa: 275, CASHout: 2.000, NET: -4.550)
  { id: 'p-5', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'MonteCarlo', valor: 500, taxa: 0, ordem: 5 },
  { id: 'p-6', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 210, taxa: 10, ordem: 6 },
  { id: 'p-7', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 525, taxa: 25, ordem: 7 },
  { id: 'p-8', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 315, taxa: 15, ordem: 8 },
  { id: 'p-9', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 1575, taxa: 75, ordem: 9 },
  { id: 'p-10', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 420, taxa: 20, ordem: 10 },
  { id: 'p-11', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 525, taxa: 25, ordem: 11 },
  { id: 'p-12', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 525, taxa: 25, ordem: 12 },
  { id: 'p-13', mes_base: 'Novembro', data_cartao: '30/out', cartao_nome: 'Nubank', local: 'H2', valor: 1680, taxa: 80, ordem: 13 },

  // Sessão PicPay 28/out (BuyIN: 21.825, Taxa: 825.05) -> Total Geral: 37.325,00 e 1.325,05
  { id: 'p-14', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 420, taxa: 20, ordem: 14 },
  { id: 'p-15', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 525, taxa: 25, ordem: 15 },
  { id: 'p-16', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 1050, taxa: 50, ordem: 16 },
  { id: 'p-17', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 315, taxa: 15, ordem: 17 },
  { id: 'p-18', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 1575, taxa: 75, ordem: 18 },
  { id: 'p-19', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 1575, taxa: 75, ordem: 19 },
  { id: 'p-20', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 945, taxa: 45, ordem: 20 },
  { id: 'p-21', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 5250, taxa: 250, ordem: 21 },
  { id: 'p-22', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 5250, taxa: 250, ordem: 22 },
  { id: 'p-23', mes_base: 'Novembro', data_cartao: '28/out', cartao_nome: 'PicPay', local: 'H2', valor: 4920, taxa: 20.05, ordem: 23 }
]

export type CashoutPorLocal = Record<string, number>
export type CashoutsPokerMap = Record<string, CashoutPorLocal>
export type SessaoPoker = { id: string; mes_base: string; data_cartao: string; locais: string[]; criado_em?: string }
/** Jogo lançado dentro da sessão ativa: cash game ou torneio (com o torneio escolhido na agenda, quando houver). */
export type JogoSessaoPokerAtiva = {
  id: string
  tipo: 'cash' | 'torneio'
  local: string
  lancamento_id?: string
  clube_nome?: string
  torneio_id?: number | string
  torneio_nome?: string
  torneio_hora?: string
  /** Valores do torneio na agenda, guardados para lançar rebuy/add-on depois. */
  torneio_valores?: ValoresTorneioSessao
  /** Cash game: Texas ou Omaha. */
  variante?: 'texas' | 'omaha'
  /** Tipos das entradas já lançadas (buyin, late, double_late, rebuy, addon, fichas). */
  subtipos_entrada?: string[]
  /** Valor fixo do Double late do torneio, quando existe. */
  torneio_double_late?: number
  /** Lançamentos extras do mesmo jogo (rebuys, add-ons, fichas). */
  lancamento_ids?: string[]
  /** Rótulo de cada lançamento do jogo (Buy-in, Late, Rebuy, Fichas...), por id. */
  descricoes?: Record<string, string>
  /** Cashouts lançados pelo jogo (já somados ao cashout do clube no dia). */
  cashouts?: { id: string; valor: number; tipo: 'parcial' | 'final' | 'itm' | 'ajuste'; criado_em: string }[]
  /** Preenchido ao finalizar o jogo; some com os botões do jogo. */
  finalizado_em?: string
  /** Torneio: ficou no ITM? */
  itm?: boolean
  criado_em?: string
}
export type ValoresTorneioSessao = { buyin: number; addon: number; rebuy: number; taxa: number }
/** Única sessão aberta no momento. Fica neste aparelho até ser encerrada. */
/** `local`: clube escolhido ao abrir a sessão (filtra os torneios e é o clube do cash). */
export type SessaoPokerAtiva = { id?: string; data_cartao: string; mes_base: string; local?: string; iniciada_em: string; jogos: JogoSessaoPokerAtiva[] }
export type FotoPoker = { id: string; usuario_id: string; mes_base: string; data_cartao: string; local: string; nome_arquivo: string; tipo_mime: string; storage_path: string; thumbnail_path?: string | null; criado_em: string; url?: string; thumbnailUrl: string }
export type MetadadoContagemFotoPoker = Pick<FotoPoker, 'id' | 'mes_base' | 'data_cartao' | 'local'>
export type LocalPokerConfig = { id?: string; nome: string; cor: string; storage_path?: string; aliases?: string[]; fotoUrl?: string; aplica_taxa?: boolean; ordem_exibicao?: number }
export const POKER_CLUB_MANAGER_EMAIL = 'bruno.ishikawa@gmail.com'

export const CASHOUTS_INICIAIS: CashoutsPokerMap = {
  '31/out': {
    'MonteCarlo': 0,
    'H2': 14655
  },
  '30/out': {
    'MonteCarlo': 0,
    'H2': 2000
  },
  '28/out': {
    'H2': 0
  }
}

export const LOCAIS_PADRAO = ['MonteCarlo', 'H2']

const UUID_POKER = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function gerarUuidPoker() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (caractere) => {
    const valor = Math.floor(Math.random() * 16)
    return (caractere === 'x' ? valor : (valor & 0x3) | 0x8).toString(16)
  })
}

const STORAGE_KEYS = {
  FECHAMENTO_PREFIX: '@fin_fechamento_',
  CARTOES_PREFIX: '@fin_cartoes_controle_',
  LANCAMENTOS: '@fin_poker_lancamentos',
  SESSOES_POKER: '@fin_poker_sessoes',
  SESSAO_POKER_ATIVA: '@fin_poker_sessao_ativa',
  CASHOUTS: '@fin_poker_cashouts',
  DIAS_POKER_BLOQUEADOS: '@fin_poker_dias_bloqueados',
  TAXA_PADRAO: '@fin_poker_taxa_padrao',
  FORMATO_NEGATIVO_POKER: '@fin_poker_formato_negativo',
  JOGOS_CALCULADORA_POKER: '@fin_poker_jogos_calculadora',
  LOCAIS: '@fin_poker_locais',
  LOCAIS_CONFIG: '@fin_poker_locais_config',
  MES_SELECIONADO: '@fin_mes_fechamento_selecionado',
  CARTOES_MES_SELECIONADO: '@fin_mes_cartoes_controle_selecionado'
}

const CHAVE_MES_SIMULADOR_CAIXA = 'simulador-cartoes'
const CHAVE_LOCAL_SIMULADOR_CAIXA = '@fin_simulador_cartoes'

export type LancamentoPixSimulador = {
  id: string
  descricao: string
  valor: number
  /** Data do PIX (YYYY-MM-DD), escolhida no calendário. */
  data?: string | null
  /** Clube/local do PIX; quando presente, a descrição é composta por data + clube. */
  clube?: string | null
  /** Momento em que o PIX foi levado para a conta corrente (data de confirmação). */
  transferido_em?: string | null
}

export type StatusLancamentoPix = 'pendente' | 'transferido' | 'cancelado'

export type DadosSimuladorCaixa = {
  valor_cartoes: number
  valor_contas: number
  valor_dinheiro: number
  /** Soma de `lancamentos_pix`; mantido na coluna para compatibilidade. */
  valor_pix: number
  valor_conta_corrente: number
  valor_salario: number
  valor_necessario: number
  cartoes_selecionados: string[]
  /** Opcional para aceitar dados antigos; o carregamento sempre devolve uma lista. */
  lancamentos_pix?: LancamentoPixSimulador[]
}

const SIMULADOR_CAIXA_VAZIO: DadosSimuladorCaixa = {
  valor_cartoes: 0,
  valor_contas: 0,
  valor_dinheiro: 0,
  valor_pix: 0,
  valor_conta_corrente: 0,
  valor_salario: 0,
  valor_necessario: 0,
  cartoes_selecionados: [],
  lancamentos_pix: []
}

export function somarLancamentosPix(lancamentos: LancamentoPixSimulador[]) {
  return lancamentos.reduce((soma, item) => soma + (Number(item.valor) || 0), 0)
}

function normalizarLancamentosPix(bruto: unknown, valorPixLegado: number): LancamentoPixSimulador[] {
  const lancamentos = Array.isArray(bruto)
    ? bruto
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : gerarUuidPoker(),
        descricao: typeof item.descricao === 'string' ? item.descricao : '',
        valor: Number(item.valor) || 0,
        data: typeof item.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.data) ? item.data : null,
        clube: typeof item.clube === 'string' && item.clube.trim() ? item.clube.trim() : null
      }))
      .filter((item) => item.valor !== 0)
    : []
  // Registro antigo: só havia um valor único de PIX.
  if (lancamentos.length === 0 && valorPixLegado > 0) return [{ id: gerarUuidPoker(), descricao: 'PIX', valor: valorPixLegado }]
  return lancamentos
}

export function limparCacheDadosRemotos(): void {
  if (typeof localStorage === 'undefined') return
  const prefixosRemotos = [
    STORAGE_KEYS.FECHAMENTO_PREFIX,
    CHAVE_LOCAL_SIMULADOR_CAIXA,
    '@fin_planejamento_financeiro',
    STORAGE_KEYS.CARTOES_PREFIX,
    STORAGE_KEYS.LANCAMENTOS,
    STORAGE_KEYS.SESSOES_POKER,
    STORAGE_KEYS.DIAS_POKER_BLOQUEADOS
  ]
  const chaves = Array.from({ length: localStorage.length }, (_, indice) => localStorage.key(indice)).filter((chave): chave is string => Boolean(chave))
  chaves.filter((chave) => prefixosRemotos.some((prefixo) => chave.startsWith(prefixo))).forEach((chave) => localStorage.removeItem(chave))
}

function getLocalItem<T>(key: string, defaultValue: T): T {
  try {
    if (typeof localStorage !== 'undefined') {
      const data = localStorage.getItem(key)
      if (data) return JSON.parse(data)
    }
  } catch (err) {
    console.warn(`Erro ao ler ${key} local:`, err)
  }
  return defaultValue
}

function setLocalItem<T>(key: string, value: T): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value))
    }
  } catch (err) {
    console.warn(`Erro ao salvar ${key} local:`, err)
  }
}

// ==========================================
// MÊS SELECIONADO GLOBAL
// ==========================================

export function carregarMesFechamentoSelecionado(): string {
  return getLocalItem(STORAGE_KEYS.MES_SELECIONADO, 'Outubro')
}

export function salvarMesFechamentoSelecionado(mes: string): void {
  setLocalItem(STORAGE_KEYS.MES_SELECIONADO, mes)
}

export function carregarMesCartoesControleSelecionado(): string {
  return getLocalItem(STORAGE_KEYS.CARTOES_MES_SELECIONADO, '')
}

export function salvarMesCartoesControleSelecionado(mes: string): void {
  setLocalItem(STORAGE_KEYS.CARTOES_MES_SELECIONADO, mes)
}

// ==========================================
// 1. FECHAMENTO MENSAL (POR MÊS)
// ==========================================

export async function carregarFechamento(mes: string): Promise<FechamentoMensal> {
  const mesFormatado = mes.trim()

  try {
    const { data, error } = await (supabase as any)
      .from('fechamentos_mensais')
      .select('*')
      .ilike('mes_ano', `%${mesFormatado}%`)
      .maybeSingle()

    if (!error && data) {
      setLocalItem(`${STORAGE_KEYS.FECHAMENTO_PREFIX}${mesFormatado}`, data)
      return data as FechamentoMensal
    }
  } catch (err) {
    console.warn('Fallback local para Fechamento:', err)
  }

  const local = getLocalItem<FechamentoMensal | null>(
    `${STORAGE_KEYS.FECHAMENTO_PREFIX}${mesFormatado}`,
    null
  )
  if (local) return local

  if (FECHAMENTOS_INICIAIS_MAP[mesFormatado]) {
    return FECHAMENTOS_INICIAIS_MAP[mesFormatado]
  }

  return {
    id: `fechamento-${mesFormatado.toLowerCase()}`,
    mes_ano: mesFormatado,
    valor_cartoes: 0,
    valor_contas: 0,
    valor_dinheiro: 0,
    valor_pix: 0,
    valor_conta_corrente: 0,
    valor_salario: 0,
    valor_necessario: 0
  }
}

export async function salvarFechamento(fechamento: FechamentoMensal): Promise<void> {
  setLocalItem(`${STORAGE_KEYS.FECHAMENTO_PREFIX}${fechamento.mes_ano}`, fechamento)

  try {
    const { data: userData } = await supabase.auth.getUser()
    const usuarioId = userData?.user?.id

    if (usuarioId) {
      await (supabase as any).from('fechamentos_mensais').upsert(
        {
          mes_ano: fechamento.mes_ano,
          usuario_id: usuarioId,
          valor_cartoes: fechamento.valor_cartoes,
          valor_contas: fechamento.valor_contas,
          valor_dinheiro: fechamento.valor_dinheiro,
          valor_pix: fechamento.valor_pix,
          valor_conta_corrente: fechamento.valor_conta_corrente,
          valor_salario: fechamento.valor_salario,
          valor_necessario: fechamento.valor_necessario,
          observacao: fechamento.observacao || null
        },
        { onConflict: 'usuario_id, mes_ano' }
      )
    }
  } catch (err) {
    console.warn('Erro ao sincronizar fechamento no Supabase (mantido local):', err)
  }
}

export async function carregarSimuladorCaixa(): Promise<DadosSimuladorCaixa> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id

  if (usuarioId) {
    const { data, error } = await (supabase as any)
      .from('fechamentos_mensais')
      .select('*')
      .eq('usuario_id', usuarioId)
      .eq('mes_ano', CHAVE_MES_SIMULADOR_CAIXA)
      .maybeSingle()
    if (error) throw error
    if (data) {
      let cartoesSelecionados: string[] = []
      let lancamentosBrutos: unknown = null
      try {
        const metadados = JSON.parse(data.observacao || '{}')
        if (Array.isArray(metadados.cartoes_selecionados)) cartoesSelecionados = metadados.cartoes_selecionados
        lancamentosBrutos = metadados.lancamentos_pix
      } catch { /* Registro antigo sem configuração do seletor. */ }
      const lancamentosDaTabela = await carregarLancamentosPixPendentes(usuarioId)
      const lancamentosPix = lancamentosDaTabela ?? normalizarLancamentosPix(lancamentosBrutos, Number(data.valor_pix) || 0)
      const simulador: DadosSimuladorCaixa = {
        valor_cartoes: Number(data.valor_cartoes) || 0,
        valor_contas: Number(data.valor_contas) || 0,
        valor_dinheiro: Number(data.valor_dinheiro) || 0,
        valor_pix: somarLancamentosPix(lancamentosPix),
        valor_conta_corrente: Number(data.valor_conta_corrente) || 0,
        valor_salario: Number(data.valor_salario) || 0,
        valor_necessario: Number(data.valor_necessario) || 0,
        cartoes_selecionados: cartoesSelecionados,
        lancamentos_pix: lancamentosPix
      }
      setLocalItem(CHAVE_LOCAL_SIMULADOR_CAIXA, simulador)
      return simulador
    }
  }

  const local = getLocalItem<DadosSimuladorCaixa>(CHAVE_LOCAL_SIMULADOR_CAIXA, SIMULADOR_CAIXA_VAZIO)
  const lancamentosLocais = normalizarLancamentosPix(local.lancamentos_pix, Number(local.valor_pix) || 0)
  return {
    ...SIMULADOR_CAIXA_VAZIO,
    ...local,
    cartoes_selecionados: Array.isArray(local.cartoes_selecionados) ? local.cartoes_selecionados : [],
    lancamentos_pix: lancamentosLocais,
    valor_pix: somarLancamentosPix(lancamentosLocais)
  }
}

export async function salvarSimuladorCaixa(simulador: DadosSimuladorCaixa): Promise<void> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para salvar o simulador no banco.')

  const lancamentosPix = Array.isArray(simulador.lancamentos_pix) ? simulador.lancamentos_pix : []
  simulador = { ...simulador, lancamentos_pix: lancamentosPix, valor_pix: somarLancamentosPix(lancamentosPix) }
  const { error } = await (supabase as any)
    .from('fechamentos_mensais')
    .upsert({
      usuario_id: usuarioId,
      mes_ano: CHAVE_MES_SIMULADOR_CAIXA,
      valor_cartoes: simulador.valor_cartoes,
      valor_contas: simulador.valor_contas,
      valor_dinheiro: simulador.valor_dinheiro,
      valor_pix: simulador.valor_pix,
      valor_conta_corrente: simulador.valor_conta_corrente,
      valor_salario: simulador.valor_salario,
      valor_necessario: simulador.valor_necessario,
      observacao: JSON.stringify({ cartoes_selecionados: simulador.cartoes_selecionados, lancamentos_pix: lancamentosPix })
    }, { onConflict: 'usuario_id, mes_ano' })
  if (error) throw error

  setLocalItem(CHAVE_LOCAL_SIMULADOR_CAIXA, simulador)
}

// ==========================================
// LANÇAMENTOS PIX (HISTÓRICO NO BANCO)
// ==========================================
// Cada PIX do simulador vira uma linha em `lancamentos_pix`. Os pendentes são os
// que aparecem no simulador; ao atualizar a conta corrente eles passam para
// "transferido" e ao zerar o simulador para "cancelado", então o histórico fica
// guardado. O JSON em fechamentos_mensais.observacao continua como reserva.

function linhaParaLancamentoPix(linha: any): LancamentoPixSimulador {
  return {
    id: String(linha.id),
    descricao: linha.descricao || '',
    valor: Number(linha.valor) || 0,
    data: linha.data || null,
    clube: linha.clube || null
  }
}

/** Devolve `null` quando a tabela ainda não existe/está inacessível, para usar o JSON antigo. */
async function carregarLancamentosPixPendentes(usuarioId: string): Promise<LancamentoPixSimulador[] | null> {
  try {
    const { data, error } = await (supabase as any)
      .from('lancamentos_pix')
      .select('id, descricao, valor, data, clube, criado_em')
      .eq('usuario_id', usuarioId)
      .eq('status', 'pendente')
      .order('criado_em')
    if (error) throw error
    const linhas = (data || []) as any[]
    // Primeira vez após a migration: a tabela está vazia, mantém o que estava no JSON.
    if (!linhas.length) {
      const { data: qualquer, error: erroQualquer } = await (supabase as any)
        .from('lancamentos_pix').select('id').eq('usuario_id', usuarioId).limit(1)
      if (erroQualquer || !qualquer?.length) return null
    }
    return linhas.map(linhaParaLancamentoPix)
  } catch (erro) {
    console.warn('Tabela lancamentos_pix indisponível; usando o simulador salvo:', erro)
    return null
  }
}

/** Tabela lancamentos_pix ainda não criada (Supabase) ou não rastreada no Hasura (Nhost). */
export function erroTabelaPixAusente(erro: unknown) {
  const mensagem = String((erro as any)?.message || erro || '')
  return /lancamentos_pix/.test(mensagem) && /not found in type|does not exist|could not find|schema cache/i.test(mensagem)
}

export type RegistroHistoricoPix = LancamentoPixSimulador & {
  status: StatusLancamentoPix
  criado_em: string
  transferido_em: string | null
}

/** Todo o histórico de PIX do usuário, do mais recente para o mais antigo. */
export async function carregarHistoricoLancamentosPix(): Promise<RegistroHistoricoPix[]> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para ver o histórico de PIX.')
  const { data, error } = await (supabase as any)
    .from('lancamentos_pix')
    .select('id, descricao, valor, data, clube, status, criado_em, transferido_em')
    .eq('usuario_id', usuarioId)
    .order('data', { ascending: false })
    .order('criado_em', { ascending: false })
  if (error) throw error
  return ((data || []) as any[]).map((linha) => ({
    ...linhaParaLancamentoPix(linha),
    status: (['pendente', 'transferido', 'cancelado'].includes(linha.status) ? linha.status : 'pendente') as StatusLancamentoPix,
    criado_em: String(linha.criado_em || ''),
    transferido_em: linha.transferido_em || null
  }))
}

/**
 * Apaga o histórico de PIX já encerrado (transferidos e cancelados).
 * Os pendentes ficam, porque ainda estão no simulador.
 */
export async function zerarHistoricoLancamentosPix(): Promise<void> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para zerar o histórico de PIX.')
  const { error } = await (supabase as any)
    .from('lancamentos_pix')
    .delete()
    .eq('usuario_id', usuarioId)
    .in('status', ['transferido', 'cancelado'])
  if (error) throw error
}

export type SincronizacaoLancamentosPix = {
  pendentes: LancamentoPixSimulador[]
  transferidos?: LancamentoPixSimulador[]
  cancelados?: LancamentoPixSimulador[]
  /** Ids apagados pelo usuário (lixeira). */
  removidosIds?: string[]
}

export async function sincronizarLancamentosPix(sincronizacao: SincronizacaoLancamentosPix): Promise<void> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para gravar os lançamentos PIX.')

  const agora = new Date().toISOString()
  const montar = (item: LancamentoPixSimulador, status: StatusLancamentoPix) => ({
    id: item.id,
    usuario_id: usuarioId,
    descricao: item.descricao || '',
    valor: Number(item.valor) || 0,
    data: item.data || null,
    clube: item.clube || null,
    status,
    transferido_em: status === 'transferido' ? (item.transferido_em || agora) : null,
    atualizado_em: agora
  })
  const registros = [
    ...sincronizacao.pendentes.map((item) => montar(item, 'pendente')),
    ...(sincronizacao.transferidos || []).map((item) => montar(item, 'transferido')),
    ...(sincronizacao.cancelados || []).map((item) => montar(item, 'cancelado'))
  ]
  if (registros.length) {
    const { error } = await (supabase as any).from('lancamentos_pix').upsert(registros, { onConflict: 'id' })
    if (error) throw error
  }
  const removidos = (sincronizacao.removidosIds || []).filter(Boolean)
  if (removidos.length) {
    const { error } = await (supabase as any).from('lancamentos_pix').delete().eq('usuario_id', usuarioId).in('id', removidos)
    if (error) throw error
  }
}

// ==========================================
// PLANEJAMENTO FINANCEIRO (PROJEÇÃO MENSAL)
// ==========================================
// Guardado como JSON em fechamentos_mensais.observacao, mesmo padrão do
// simulador de caixa, para funcionar em Supabase e Nhost sem migração.

const CHAVE_MES_PLANEJAMENTO = 'planejamento-financeiro'
const CHAVE_LOCAL_PLANEJAMENTO = '@fin_planejamento_financeiro'

export type SecaoPlanejamento = 'entrada' | 'gasto'
export type LinhaPlanejamento = {
  id: string
  secao: SecaoPlanejamento
  nome: string
  /** Valores por mês no formato 'YYYY-MM'. Gastos são guardados como valores positivos. */
  valores: Record<string, number>
  /** Grupo de gastos ao qual a linha pertence (só para gastos). */
  grupoId?: string | null
}
export type GrupoPlanejamento = { id: string; nome: string }
export type DadosPlanejamento = {
  /** Meses exibidos, em ordem, no formato 'YYYY-MM'. */
  meses: string[]
  /** Meses que continuam no plano, mas não aparecem na tela. */
  mesesOcultos?: string[]
  /** Grupos para agrupar linhas de gastos. */
  grupos?: GrupoPlanejamento[]
  /** Ajustes por mês, somados (ou subtraídos, se negativos) ao saldo acumulado. */
  ajustes?: Record<string, number>
  linhas: LinhaPlanejamento[]
}

function mesesPadraoPlanejamento(): string[] {
  const hoje = new Date()
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

export function planejamentoVazio(): DadosPlanejamento {
  const linha = (secao: SecaoPlanejamento, nome: string): LinhaPlanejamento => ({ id: gerarUuidPoker(), secao, nome, valores: {} })
  return {
    meses: mesesPadraoPlanejamento(),
    linhas: [
      linha('entrada', 'Salário'),
      linha('gasto', 'Aluguel'),
      linha('gasto', 'Condomínio'),
      linha('gasto', 'Luz'),
      linha('gasto', 'Internet')
    ]
  }
}

function normalizarPlanejamento(bruto: any): DadosPlanejamento | null {
  if (!bruto || !Array.isArray(bruto.meses) || !Array.isArray(bruto.linhas)) return null
  return {
    meses: bruto.meses.filter((m: unknown) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)),
    mesesOcultos: Array.isArray(bruto.mesesOcultos) ? bruto.mesesOcultos.filter((m: unknown) => typeof m === 'string') : [],
    ajustes: bruto.ajustes && typeof bruto.ajustes === 'object' ? Object.fromEntries(Object.entries(bruto.ajustes).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v !== 0)) : {},
    grupos: Array.isArray(bruto.grupos) ? bruto.grupos.filter((g: any) => g && typeof g.id === 'string').map((g: any) => ({ id: g.id, nome: String(g.nome ?? '') })) : [],
    linhas: bruto.linhas
      .filter((l: any) => l && typeof l.id === 'string')
      .map((l: any) => ({
        id: l.id,
        secao: l.secao === 'entrada' ? 'entrada' : 'gasto',
        nome: String(l.nome ?? ''),
        valores: Object.fromEntries(Object.entries(l.valores || {}).map(([k, v]) => [k, Number(v) || 0])),
        grupoId: l.secao === 'gasto' && typeof l.grupoId === 'string' ? l.grupoId : null
      }))
  }
}

export async function carregarPlanejamento(): Promise<DadosPlanejamento> {
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id

  if (usuarioId) {
    const { data, error } = await (supabase as any)
      .from('fechamentos_mensais')
      .select('*')
      .eq('usuario_id', usuarioId)
      .eq('mes_ano', CHAVE_MES_PLANEJAMENTO)
      .maybeSingle()
    if (error) throw error
    if (data) {
      let plano: DadosPlanejamento | null = null
      try { plano = normalizarPlanejamento(JSON.parse(data.observacao || '{}')) } catch { /* JSON inválido */ }
      if (plano) {
        setLocalItem(CHAVE_LOCAL_PLANEJAMENTO, plano)
        return plano
      }
    }
  }

  return normalizarPlanejamento(getLocalItem(CHAVE_LOCAL_PLANEJAMENTO, null)) || planejamentoVazio()
}

export async function salvarPlanejamento(plano: DadosPlanejamento): Promise<void> {
  setLocalItem(CHAVE_LOCAL_PLANEJAMENTO, plano)
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para salvar o planejamento no banco.')

  const { error } = await (supabase as any)
    .from('fechamentos_mensais')
    .upsert({
      usuario_id: usuarioId,
      mes_ano: CHAVE_MES_PLANEJAMENTO,
      observacao: JSON.stringify(plano)
    }, { onConflict: 'usuario_id, mes_ano' })
  if (error) throw error
}

// ==========================================
// 2. CONTROLE DE CARTÕES (POR MÊS)
// ==========================================

export async function carregarCartoesControle(mes: string): Promise<{
  vigentes: CartaoControleItem[]
  detalhados: CartaoControleItem[]
}> {
  const mesFormatado = mes.trim()
  const mesLegado = mesFormatado.replace(/\s+\d{4}$/, '')
  const chaveLocal = `${STORAGE_KEYS.CARTOES_PREFIX}${mesFormatado}`
  const localMes = getLocalItem<CartaoControleItem[] | null>(chaveLocal, null)

  try {
    let { data, error } = await (supabase as any)
      .from('cartoes_controle_ma')
      .select('*')
      .ilike('mes_referencia', `%${mesFormatado}%`)
      .order('ordem', { ascending: true })

    // Uma lista vazia salva localmente é um tombstone: o usuário apagou todos
    // os itens, então não devemos repor registros legados daquele mês.
    if (!error && (!data || data.length === 0) && localMes?.length === 0) {
      return { vigentes: [], detalhados: [] }
    }

    if (!error && (!data || data.length === 0) && mesLegado !== mesFormatado) {
      const legado = await (supabase as any)
        .from('cartoes_controle_ma')
        .select('*')
        .eq('mes_referencia', mesLegado)
        .order('ordem', { ascending: true })
      if (!legado.error && legado.data?.length) data = legado.data
    }

    if (!error && data && data.length > 0) {
      const vigentes = data.filter((c: CartaoControleItem) => c.tabela_tipo === 'vigente')
      const detalhados = data.filter((c: CartaoControleItem) => c.tabela_tipo === 'detalhado_ma')
      setLocalItem(chaveLocal, data)
      return { vigentes, detalhados }
    }
  } catch (err) {
    console.warn('Fallback local para Cartões:', err)
  }

  const localEncontrado = localMes !== null ? localMes : mesLegado !== mesFormatado
    ? getLocalItem<CartaoControleItem[] | null>(`${STORAGE_KEYS.CARTOES_PREFIX}${mesLegado}`, null)
    : null
  if (localEncontrado !== null) {
    const vigentes = localEncontrado.filter((c) => c.tabela_tipo === 'vigente')
    const detalhados = localEncontrado.filter((c) => c.tabela_tipo === 'detalhado_ma')
    return { vigentes, detalhados }
  }

  return { vigentes: [], detalhados: [] }
}

export async function salvarCartoesControle(
  itens: CartaoControleItem[],
  mes: string
): Promise<void> {
  const mesFormatado = mes.trim()
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para sincronizar os cartões.')

  const atualizadoEm = new Date().toISOString()
  const records = itens.map((item, index) => {
    return {
      id: UUID_POKER.test(item.id) ? item.id : gerarUuidPoker(),
      mes_referencia: mesFormatado,
      usuario_id: usuarioId,
      tabela_tipo: item.tabela_tipo,
      cartao_nome: item.cartao_nome,
      ordem: index,
      fechamento: item.fechamento || null,
      pagamento: item.pagamento || null,
      fechamento_estimado: Boolean(item.fechamento_estimado),
      status: item.status || 'aberto',
      situacao_pagamento: item.situacao_pagamento || 'nao_pago',
      atualizado_em_texto: item.atualizado_em_texto || null,
      // Dados locais antigos podem carregar um atualizado_em nulo; nunca envie
      // esse valor para a coluna NOT NULL da tabela.
      atualizado_em: atualizadoEm,
      valor: Number(item.valor) || 0,
      valor_ma: Number(item.valor_ma) || 0,
      valor_sem_ma: Number(item.valor_sem_ma) || 0
    }
  })

  if (records.length) {
    const { error } = await (supabase as any)
      .from('cartoes_controle_ma')
      .upsert(records, { onConflict: 'id' })
    if (error) throw error
  }

  const { error: remocaoError } = await (supabase as any)
    .from('cartoes_controle_ma')
    .delete()
    .eq('usuario_id', usuarioId)
    .eq('mes_referencia', mesFormatado)
    .not('id', 'in', `(${records.map((item) => item.id).join(',') || '00000000-0000-4000-8000-000000000000'})`)
  if (remocaoError) throw remocaoError

  // Dados anteriores à inclusão do ano eram salvos como "Outubro". Ao
  // excluir o último item de um mês, apague também essa chave legada para que
  // ela não volte a aparecer como fallback ao reabrir a tela.
  if (records.length === 0) {
    const mesLegado = mesFormatado.replace(/\s+\d{4}$/, '')
    if (mesLegado !== mesFormatado) {
      const { error } = await (supabase as any)
        .from('cartoes_controle_ma')
        .delete()
        .eq('usuario_id', usuarioId)
        .eq('mes_referencia', mesLegado)
      if (error) throw error
    }
  }

  setLocalItem(`${STORAGE_KEYS.CARTOES_PREFIX}${mesFormatado}`, records as CartaoControleItem[])
}

// ==========================================
// 3. POKER (LANÇAMENTOS, CASHOUT, TAXA % E CADASTROS)
// ==========================================

export async function carregarLancamentosPoker(mesBase?: string): Promise<LancamentoPoker[]> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (usuarioId) {
    let queryRemota = (supabase as any)
      .from('lancamentos_ma')
      .select('*')
      .order('ordem', { ascending: true })
    if (mesBase && mesBase !== 'Todos') queryRemota = queryRemota.ilike('mes_base', `%${mesBase}%`)
    const { data, error } = await queryRemota
    if (error) throw error
    const remotos = (data || []) as LancamentoPoker[]
    setLocalItem(STORAGE_KEYS.LANCAMENTOS, remotos)
    return remotos
  }

  try {
    let query = (supabase as any)
      .from('lancamentos_ma')
      .select('*')
      .order('ordem', { ascending: true })
    if (mesBase && mesBase !== 'Todos') {
      query = query.ilike('mes_base', `%${mesBase}%`)
    }
    const { data, error } = await query

    if (!error && data && data.length > 0) {
      const locais = getLocalItem<LancamentoPoker[] | null>(STORAGE_KEYS.LANCAMENTOS, null) || []
      const idsRemotos = new Set((data as LancamentoPoker[]).map((item) => item.id))
      const itensLocaisPendentes = locais
        .filter((item) => !UUID_POKER.test(item.id) || !idsRemotos.has(item.id))
        .map((item) => UUID_POKER.test(item.id) ? item : { ...item, id: gerarUuidPoker() })
      const mesclados = [...data as LancamentoPoker[], ...itensLocaisPendentes]
      if (itensLocaisPendentes.length > 0) {
        return await salvarLancamentosPoker(mesclados)
      }
      setLocalItem(STORAGE_KEYS.LANCAMENTOS, mesclados)
      return mesclados
    }
  } catch (err) {
    console.warn('Fallback local para Poker Lançamentos:', err)
  }

  const local = getLocalItem<LancamentoPoker[] | null>(STORAGE_KEYS.LANCAMENTOS, null)
  if (local && local.length > 0) {
    return mesBase && mesBase !== 'Todos'
      ? local.filter((item) => item.mes_base.toLowerCase() === mesBase.toLowerCase())
      : local
  }

  return mesBase && mesBase !== 'Todos'
    ? LANCAMENTOS_POKER_INICIAIS.filter((item) => item.mes_base.toLowerCase() === mesBase.toLowerCase())
    : LANCAMENTOS_POKER_INICIAIS
}

export async function salvarLancamentosPoker(itens: LancamentoPoker[], exigirConfirmacaoRemota = false): Promise<LancamentoPoker[]> {
  const registrosNormalizados = itens.map((item) => UUID_POKER.test(item.id) ? item : { ...item, id: gerarUuidPoker() })

  try {
    const { data: userData } = await supabase.auth.getUser()
    const usuarioId = userData?.user?.id

    if (usuarioId) {
      const records = registrosNormalizados.map((item, index) => {
        const agora = new Date().toISOString()
        return {
          ...item,
          usuario_id: usuarioId,
          ordem: item.ordem ?? index,
          criado_em: item.criado_em || agora,
          atualizado_em: (item as LancamentoPoker & { atualizado_em?: string | null }).atualizado_em || agora
        }
      })
      if (records.length > 0) {
        const { data, error } = await (supabase as any).from('lancamentos_ma').upsert(records).select('id')
        if (error) throw error
        if (exigirConfirmacaoRemota && (data?.length || 0) !== records.length) {
          throw new Error('O Supabase não confirmou o salvamento de todos os lançamentos.')
        }
      }
    }
    setLocalItem(STORAGE_KEYS.LANCAMENTOS, registrosNormalizados)
  } catch (err) {
    console.warn('Erro ao salvar lançamentos poker no Supabase (mantido local):', err)
    if (exigirConfirmacaoRemota) throw err
    setLocalItem(STORAGE_KEYS.LANCAMENTOS, registrosNormalizados)
  }
  return registrosNormalizados
}

export async function salvarLancamentoPoker(item: LancamentoPoker): Promise<LancamentoPoker> {
  const registro = UUID_POKER.test(item.id) ? item : { ...item, id: gerarUuidPoker() }
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (usuarioId) {
    const agora = new Date().toISOString()
    const { data, error } = await (supabase as any)
      .from('lancamentos_ma')
      .upsert({
        ...registro,
        usuario_id: usuarioId,
        criado_em: registro.criado_em || agora,
        atualizado_em: (registro as LancamentoPoker & { atualizado_em?: string | null }).atualizado_em || agora
      })
      .select('id')
    if (error) throw error
    if (!data?.some((linha: { id: string }) => linha.id === registro.id)) {
      throw new Error('O Supabase não confirmou o salvamento deste lançamento.')
    }
  }
  const locais = getLocalItem<LancamentoPoker[]>(STORAGE_KEYS.LANCAMENTOS, LANCAMENTOS_POKER_INICIAIS)
  setLocalItem(STORAGE_KEYS.LANCAMENTOS, locais.some((existente) => existente.id === registro.id)
    ? locais.map((existente) => existente.id === registro.id ? registro : existente)
    : [...locais, registro])
  return registro
}

export async function carregarDiasPokerBloqueados(): Promise<Record<string, boolean>> {
  const local = getLocalItem<Record<string, boolean>>(STORAGE_KEYS.DIAS_POKER_BLOQUEADOS, {})
  const { data: userData } = await supabase.auth.getUser()
  try {
    const { data, error } = await (supabase as any).from('poker_dias_bloqueados').select('data_cartao').eq('travado', true)
    if (error) throw error
    const bloqueados = Object.fromEntries((data || []).map((item: { data_cartao: string }) => [item.data_cartao, true]))
    setLocalItem(STORAGE_KEYS.DIAS_POKER_BLOQUEADOS, bloqueados)
    return bloqueados
  } catch (err) {
    console.warn('Não foi possível carregar os dias de Poker bloqueados:', err)
    if (userData?.user?.id) {
      setLocalItem(STORAGE_KEYS.DIAS_POKER_BLOQUEADOS, {})
      return {}
    }
    return local
  }
}

export async function definirDiaPokerBloqueado(dataCartao: string, travado: boolean): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (usuarioId) {
    const resposta = travado
      ? await (supabase as any).from('poker_dias_bloqueados').upsert(
          { usuario_id: usuarioId, data_cartao: dataCartao, travado: true },
          { onConflict: 'usuario_id,data_cartao' }
        )
      : await (supabase as any).from('poker_dias_bloqueados').delete().eq('usuario_id', usuarioId).eq('data_cartao', dataCartao).select('id')
    const { error } = resposta
    if (error) throw error
    if (!travado) {
      const { data: bloqueioRestante, error: erroVerificacao } = await (supabase as any)
        .from('poker_dias_bloqueados')
        .select('id')
        .eq('usuario_id', usuarioId)
        .eq('data_cartao', dataCartao)
        .eq('travado', true)
        .maybeSingle()
      if (erroVerificacao) throw erroVerificacao
      if (bloqueioRestante) throw new Error('O Supabase ainda mantém este dia travado. Atualize a tela e tente novamente.')
    }
  }
  const local = getLocalItem<Record<string, boolean>>(STORAGE_KEYS.DIAS_POKER_BLOQUEADOS, {})
  if (travado) local[dataCartao] = true
  else delete local[dataCartao]
  setLocalItem(STORAGE_KEYS.DIAS_POKER_BLOQUEADOS, local)
}

export async function excluirLancamentoPoker(id: string): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (usuarioId) {
    if (!UUID_POKER.test(id)) {
      throw new Error('Este lançamento ainda não possui um ID válido no banco. Atualize a tela e tente novamente.')
    }
    const { data, error } = await (supabase as any)
      .from('lancamentos_ma')
      .delete()
      .eq('id', id)
      .eq('usuario_id', usuarioId)
      .select('id')
    if (error) throw error
    if (!data?.some((linha: { id: string }) => linha.id === id)) {
      throw new Error('O Supabase não confirmou a exclusão deste lançamento. Atualize a tela e tente novamente.')
    }
  }
  const local = getLocalItem<LancamentoPoker[]>(STORAGE_KEYS.LANCAMENTOS, LANCAMENTOS_POKER_INICIAIS)
  setLocalItem(STORAGE_KEYS.LANCAMENTOS, local.filter((item) => item.id !== id))
}

export async function excluirSessaoPoker(dataCartao: string, mesBase: string): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (usuarioId) {
    const [lancamentosRemotos, sessoesRemotas, cashoutsRemotos] = await Promise.all([
      (supabase as any).from('lancamentos_ma').select('mes_base').eq('data_cartao', dataCartao),
      (supabase as any).from('poker_sessoes').select('mes_base').eq('data_cartao', dataCartao),
      (supabase as any).from('poker_sessoes_cashout').select('mes_base').eq('data_cartao', dataCartao)
    ])
    if (lancamentosRemotos.error) throw lancamentosRemotos.error
    if (sessoesRemotas.error) throw sessoesRemotas.error
    if (cashoutsRemotos.error) throw cashoutsRemotos.error
    const meses = Array.from(new Set([
      mesBase,
      ...(lancamentosRemotos.data || []).map((item: { mes_base: string }) => item.mes_base),
      ...(sessoesRemotas.data || []).map((item: { mes_base: string }) => item.mes_base),
      ...(cashoutsRemotos.data || []).map((item: { mes_base: string }) => item.mes_base)
    ]))
    for (const mes of meses) {
      const { error } = await (supabase as any).rpc('excluir_sessao_poker', { p_mes_base: mes, p_data_cartao: dataCartao })
      if (error) throw error
    }
  }
  const lancamentos = getLocalItem<LancamentoPoker[]>(STORAGE_KEYS.LANCAMENTOS, LANCAMENTOS_POKER_INICIAIS)
  const lancamentosRestantes = lancamentos.filter((item) => item.data_cartao !== dataCartao)
  setLocalItem(STORAGE_KEYS.LANCAMENTOS, lancamentosRestantes)
  const sessoes = getLocalItem<SessaoPoker[]>(STORAGE_KEYS.SESSOES_POKER, [])
  const sessoesRestantes = sessoes.filter((sessao) => sessao.data_cartao !== dataCartao)
  setLocalItem(STORAGE_KEYS.SESSOES_POKER, sessoesRestantes)
  const cashouts = carregarCashoutsPoker()
  Object.keys(cashouts).filter((key) => key === dataCartao || key.endsWith(`|${dataCartao}`)).forEach((key) => delete cashouts[key])
  setLocalItem(STORAGE_KEYS.CASHOUTS, cashouts)
}

// ==========================================
// POKER: SESSÃO ATIVA (somente uma por vez)
// ==========================================
export function carregarSessaoPokerAtiva(): SessaoPokerAtiva | null {
  const sessao = getLocalItem<SessaoPokerAtiva | null>(STORAGE_KEYS.SESSAO_POKER_ATIVA, null)
  if (!sessao || typeof sessao.data_cartao !== 'string' || !sessao.data_cartao) return null
  return { ...sessao, jogos: Array.isArray(sessao.jogos) ? sessao.jogos : [] }
}

export function salvarSessaoPokerAtiva(sessao: SessaoPokerAtiva | null): void {
  if (sessao) {
    setLocalItem(STORAGE_KEYS.SESSAO_POKER_ATIVA, sessao)
    return
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEYS.SESSAO_POKER_ATIVA)
  } catch (err) {
    console.warn('Erro ao limpar a sessão ativa do Poker:', err)
  }
}

export async function carregarSessoesPoker(): Promise<SessaoPoker[]> {
  const { data: userData } = await supabase.auth.getUser()
  if (userData?.user?.id) {
    const { data, error } = await (supabase as any).from('poker_sessoes').select('id, mes_base, data_cartao, locais, criado_em')
    if (error) throw error
    const remotas = (data || []) as SessaoPoker[]
    setLocalItem(STORAGE_KEYS.SESSOES_POKER, remotas)
    return remotas
  }
  const locais = getLocalItem<SessaoPoker[]>(STORAGE_KEYS.SESSOES_POKER, [])
  try {
    const { data, error } = await (supabase as any).from('poker_sessoes').select('id, mes_base, data_cartao, locais, criado_em')
    if (error) throw error
    const remotas = (data || []) as SessaoPoker[]
    const mapa = new Map(remotas.map((sessao) => [`${sessao.mes_base}|${sessao.data_cartao}`, sessao]))
    locais.forEach((sessao) => { if (!mapa.has(`${sessao.mes_base}|${sessao.data_cartao}`)) mapa.set(`${sessao.mes_base}|${sessao.data_cartao}`, sessao) })
    const resultado = Array.from(mapa.values())
    setLocalItem(STORAGE_KEYS.SESSOES_POKER, resultado)
    return resultado
  } catch (err) {
    console.warn('Não foi possível carregar as sessões de Poker:', err)
    return locais
  }
}

export async function salvarSessaoPoker(mesBase: string, dataCartao: string, local: string): Promise<SessaoPoker> {
  const { data: userData } = await supabase.auth.getUser()
  let id = gerarUuidPoker()
  let locaisExistentes: string[] = []
  let criadoEmAnterior: string | undefined
  if (userData?.user?.id) {
    const { data: sessoesDaData, error: erroSessoes } = await (supabase as any)
      .from('poker_sessoes')
      .select('id, mes_base, locais, criado_em')
      .eq('data_cartao', dataCartao)
    if (erroSessoes) throw erroSessoes
    const existentes = (sessoesDaData || []) as Pick<SessaoPoker, 'id' | 'mes_base' | 'locais' | 'criado_em'>[]
    locaisExistentes = existentes.flatMap((sessao) => sessao.locais || [])
    criadoEmAnterior = existentes[0]?.criado_em
    const meses = Array.from(new Set([mesBase, ...existentes.map((sessao) => sessao.mes_base)]))
    for (const mes of meses) {
      const { data, error } = await (supabase as any).rpc('salvar_sessao_poker', { p_mes_base: mes, p_data_cartao: dataCartao, p_local: local })
      if (error) throw error
      if (mes === mesBase) id = data as string
    }
  }
  const sessoes = getLocalItem<SessaoPoker[]>(STORAGE_KEYS.SESSOES_POKER, [])
  const indice = sessoes.findIndex((sessao) => sessao.mes_base === mesBase && sessao.data_cartao === dataCartao)
  const anterior = indice >= 0 ? sessoes[indice] : null
  const sessao: SessaoPoker = {
    id: userData?.user?.id ? id : anterior?.id || id,
    mes_base: mesBase,
    data_cartao: dataCartao,
    locais: Array.from(new Set([...locaisExistentes, ...(anterior?.locais || []), local])),
    ...((criadoEmAnterior || anterior?.criado_em) ? { criado_em: criadoEmAnterior || anterior?.criado_em } : {})
  }
  const atualizadas = indice >= 0 ? sessoes.map((item, i) => i === indice ? sessao : item) : [...sessoes, sessao]
  setLocalItem(STORAGE_KEYS.SESSOES_POKER, atualizadas)
  return sessao
}

export async function carregarFotosPoker(filtro: { dataCartao: string; locais: string[] }): Promise<FotoPoker[]> {
  const { data, error } = await (supabase as any)
    .from('poker_sessao_fotos')
    .select('id, usuario_id, mes_base, data_cartao, local, nome_arquivo, tipo_mime, storage_path, thumbnail_path, criado_em')
    .neq('mes_base', '__config_locais__')
    .eq('data_cartao', filtro.dataCartao)
    .in('local', filtro.locais)
    .order('criado_em', { ascending: true })
  if (error) throw error
  const fotos = (data || []) as Omit<FotoPoker, 'url'>[]
  return Promise.all(fotos.map(async (foto) => {
    const caminhoMiniatura = foto.thumbnail_path || foto.storage_path
    const { data: signed, error: signedError } = await supabase.storage.from('poker-fotos').createSignedUrl(caminhoMiniatura, 3600)
    if (signedError) throw signedError
    return {
      ...foto,
      thumbnailUrl: signed.signedUrl,
      // Registros antigos não têm miniatura: reaproveita esta URL também ao abrir.
      ...(foto.thumbnail_path ? {} : { url: signed.signedUrl })
    }
  }))
}

export async function carregarMetadadosContagemFotosPoker(): Promise<MetadadoContagemFotoPoker[]> {
  const { data, error } = await (supabase as any)
    .from('poker_sessao_fotos')
    .select('id, mes_base, data_cartao, local')
    .neq('mes_base', '__config_locais__')
  if (error) throw error
  return (data || []) as MetadadoContagemFotoPoker[]
}

export async function carregarUrlOriginalFotoPoker(foto: FotoPoker): Promise<string> {
  if (foto.url) return foto.url
  const { data, error } = await supabase.storage.from('poker-fotos').createSignedUrl(foto.storage_path, 3600)
  if (error) throw error
  return data.signedUrl
}

export async function adicionarFotoPoker(args: {
  mesBase: string; dataCartao: string; local: string; nomeArquivo: string; tipoMime: string; uri: string; arquivoWeb?: Blob
}): Promise<FotoPoker> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Entre na sua conta para anexar fotos.')
  const id = gerarUuidPoker()
  const extensao = args.nomeArquivo.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'jpg'
  const caminho = `${usuarioId}/${id}.${extensao}`
  const caminhoMiniatura = `${usuarioId}/${id}_thumb.jpg`
  const metadata = {
    id,
    usuario_id: usuarioId,
    mes_base: args.mesBase,
    data_cartao: args.dataCartao,
    local: args.local,
    nome_arquivo: args.nomeArquivo,
    tipo_mime: args.tipoMime,
    storage_path: caminho,
    thumbnail_path: caminhoMiniatura
  }
  const { error: erroMetadata } = await (supabase as any).from('poker_sessao_fotos').insert(metadata)
  if (erroMetadata) throw erroMetadata
  const arquivosEnviados: string[] = []
  try {
    const arquivo: Blob = args.arquivoWeb ?? await fetch(args.uri).then((resposta) => {
      if (!resposta.ok) throw new Error('Não foi possível ler a imagem selecionada.')
      return resposta.blob()
    })
    const miniatura = await manipulateAsync(args.uri, [{ resize: { width: 320 } }], {
      compress: 0.65,
      format: SaveFormat.JPEG
    })
    const arquivoMiniatura: Blob = await fetch(miniatura.uri).then((resposta) => {
      if (!resposta.ok) throw new Error('Não foi possível preparar a miniatura da imagem.')
      return resposta.blob()
    })
    const { error: erroUpload } = await supabase.storage.from('poker-fotos').upload(caminho, arquivo, {
      contentType: args.tipoMime,
      upsert: false
    })
    if (erroUpload) throw erroUpload
    arquivosEnviados.push(caminho)
    const { error: erroUploadMiniatura } = await supabase.storage.from('poker-fotos').upload(caminhoMiniatura, arquivoMiniatura, {
      contentType: 'image/jpeg',
      upsert: false
    })
    if (erroUploadMiniatura) throw erroUploadMiniatura
    arquivosEnviados.push(caminhoMiniatura)
    const { data: signed, error: signedError } = await supabase.storage.from('poker-fotos').createSignedUrl(caminhoMiniatura, 3600)
    if (signedError) throw signedError
    return { ...metadata, criado_em: new Date().toISOString(), thumbnailUrl: signed.signedUrl }
  } catch (erro) {
    if (arquivosEnviados.length) await supabase.storage.from('poker-fotos').remove(arquivosEnviados)
    await (supabase as any).from('poker_sessao_fotos').delete().eq('id', id).eq('usuario_id', usuarioId)
    throw erro
  }
}

export async function excluirFotoPoker(foto: FotoPoker): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Entre na sua conta para excluir esta foto.')
  const caminhos = [foto.storage_path, foto.thumbnail_path].filter((path): path is string => Boolean(path))
  const { error: erroStorage } = await supabase.storage.from('poker-fotos').remove(caminhos)
  if (erroStorage) throw erroStorage
  const { data, error } = await (supabase as any)
    .from('poker_sessao_fotos')
    .delete()
    .eq('id', foto.id)
    .eq('usuario_id', usuarioId)
    .select('id')
  if (error) throw error
  if (!data?.some((linha: { id: string }) => linha.id === foto.id)) {
    throw new Error('O Supabase não confirmou a exclusão da foto.')
  }
}

export async function excluirLocalSessaoPoker(mesBase: string, dataCartao: string, local: string): Promise<void> {
  const { data: userData } = await supabase.auth.getUser()
  if (userData?.user?.id) {
    const [lancamentosRemotos, sessoesRemotas] = await Promise.all([
      (supabase as any).from('lancamentos_ma').select('mes_base').eq('data_cartao', dataCartao).eq('local', local),
      (supabase as any).from('poker_sessoes').select('mes_base').eq('data_cartao', dataCartao)
    ])
    if (lancamentosRemotos.error) throw lancamentosRemotos.error
    if (sessoesRemotas.error) throw sessoesRemotas.error
    const meses = Array.from(new Set([
      mesBase,
      ...(lancamentosRemotos.data || []).map((item: { mes_base: string }) => item.mes_base),
      ...(sessoesRemotas.data || []).map((item: { mes_base: string }) => item.mes_base)
    ]))
    for (const mes of meses) {
      const { error } = await (supabase as any).rpc('excluir_local_sessao_poker', {
        p_mes_base: mes, p_data_cartao: dataCartao, p_local: local
      })
      if (error) throw error
    }
  }
  const lancamentos = getLocalItem<LancamentoPoker[]>(STORAGE_KEYS.LANCAMENTOS, LANCAMENTOS_POKER_INICIAIS)
  setLocalItem(STORAGE_KEYS.LANCAMENTOS, lancamentos.filter((item) => item.data_cartao !== dataCartao || item.local !== local))
  const sessoes = getLocalItem<SessaoPoker[]>(STORAGE_KEYS.SESSOES_POKER, [])
  setLocalItem(STORAGE_KEYS.SESSOES_POKER, sessoes.map((sessao) => sessao.data_cartao === dataCartao
    ? { ...sessao, locais: sessao.locais.filter((nome) => nome !== local) }
    : sessao))
  const cashouts = carregarCashoutsPoker()
  const chave = chaveCashoutPoker(dataCartao, mesBase)
  const cashoutSessao = obterCashoutPokerSessao(cashouts, dataCartao, mesBase)
  if (cashoutSessao) {
    const restantes: CashoutPorLocal = { ...cashoutSessao }
    delete restantes[local]
    cashouts[chave] = restantes
    await salvarCashoutsDaSessao(dataCartao, restantes, mesBase)
  }
}

export function carregarCashoutsPoker(): CashoutsPokerMap {
  const raw = getLocalItem<any>(STORAGE_KEYS.CASHOUTS, CASHOUTS_INICIAIS)
  const result: CashoutsPokerMap = {}
  for (const [dataKey, val] of Object.entries(raw || {})) {
    if (typeof val === 'number') {
      result[dataKey] = { 'Total': val }
    } else if (typeof val === 'object' && val !== null) {
      result[dataKey] = val as CashoutPorLocal
    }
  }
  return Object.keys(result).length > 0 ? result : CASHOUTS_INICIAIS
}

export async function sincronizarCashoutsPoker(): Promise<CashoutsPokerMap> {
  const { data: userData } = await supabase.auth.getUser()
  if (!userData?.user?.id) return carregarCashoutsPoker()
  const { data, error } = await (supabase as any)
    .from('poker_sessoes_cashout')
    .select('data_cartao, mes_base, cashout, valores_por_local, atualizado_em')
    .order('atualizado_em', { ascending: false })
  if (error) throw error

  const rawLocal = getLocalItem<Record<string, any> | null>(STORAGE_KEYS.CASHOUTS, null) || {}
  const local: CashoutsPokerMap = {}
  Object.entries(rawLocal).forEach(([data, valores]) => {
    if (typeof valores === 'number') local[data] = { Total: valores }
    else if (valores && typeof valores === 'object') local[data] = valores as CashoutPorLocal
  })
  const sincronizados: CashoutsPokerMap = { ...local }
  ;(data || []).forEach((registro: { data_cartao: string; mes_base: string; cashout: number; valores_por_local?: CashoutPorLocal | null }) => {
    const chave = chaveCashoutPoker(registro.data_cartao, registro.mes_base)
    const totalRemoto = Number(registro.cashout) || 0
    const valoresLocais = local[chave] || local[registro.data_cartao]
    const valoresRemotos = registro.valores_por_local && typeof registro.valores_por_local === 'object'
      ? registro.valores_por_local
      : null
    const totalPorLocalRemoto = valoresRemotos ? obterTotalCashoutSessao(valoresRemotos) : null
    if (valoresRemotos && Object.keys(valoresRemotos).length > 0 && totalPorLocalRemoto !== null && Math.abs(totalPorLocalRemoto - totalRemoto) < 0.01) {
      sincronizados[chave] = valoresRemotos
      return
    }
    const totalLocal = valoresLocais ? obterTotalCashoutSessao(valoresLocais) : null
    sincronizados[chave] = totalLocal !== null && Math.abs(totalLocal - totalRemoto) < 0.01
      ? valoresLocais
      : { Total: totalRemoto }
  })
  setLocalItem(STORAGE_KEYS.CASHOUTS, sincronizados)
  return sincronizados
}

export function obterTotalCashoutSessao(cashoutsDaSessao?: CashoutPorLocal): number {
  if (!cashoutsDaSessao) return 0
  return Object.entries(cashoutsDaSessao).reduce((acc, [key, value]) => key === '__formas' ? acc : acc + (Number(value) || 0), 0)
}

export function chaveCashoutPoker(dataCartao: string, mesBase: string): string {
  return `${mesBase}|${dataCartao}`
}

export function obterCashoutPokerSessao(cashouts: CashoutsPokerMap, dataCartao: string, mesBase: string): CashoutPorLocal | undefined {
  const exato = cashouts[chaveCashoutPoker(dataCartao, mesBase)]
  if (exato) return exato
  const legados = Object.entries(cashouts).filter(([key]) => key.endsWith(`|${dataCartao}`)).map(([, valores]) => valores)
  if (legados.length > 0) return legados.reduce<CashoutPorLocal>((total, valores) => {
    Object.entries(valores).forEach(([local, valor]) => {
      if (local === '__formas') return
      total[local] = (Number(total[local]) || 0) + (Number(valor) || 0)
    })
    return total
  }, {})
  return cashouts[dataCartao]
}

export async function salvarCashoutsDaSessao(
  dataCartao: string,
  valoresPorLocal: CashoutPorLocal,
  mesBase = 'Novembro'
): Promise<void> {
  const total = obterTotalCashoutSessao(valoresPorLocal)
  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const usuarioId = userData?.user?.id
  if (!usuarioId) throw new Error('Faça login para salvar o cashout.')

  const { data, error } = await (supabase as any)
    .from('poker_sessoes_cashout')
    .upsert({
      usuario_id: usuarioId,
      mes_base: mesBase,
      data_cartao: dataCartao,
      cashout: total,
      valores_por_local: valoresPorLocal
    }, { onConflict: 'usuario_id, mes_base, data_cartao' })
    .select('cashout, valores_por_local')
    .single()
  if (error) throw error
  if (!data || Math.abs((Number(data.cashout) || 0) - total) >= 0.01) {
    throw new Error('O Supabase não confirmou o total do cashout salvo.')
  }

  const atuais = carregarCashoutsPoker()
  atuais[chaveCashoutPoker(dataCartao, mesBase)] = valoresPorLocal
  setLocalItem(STORAGE_KEYS.CASHOUTS, atuais)
}

export async function salvarCashoutPoker(dataCartao: string, valor: number, mesBase = 'Novembro'): Promise<void> {
  await salvarCashoutsDaSessao(dataCartao, { Total: valor }, mesBase)
}

export function carregarTaxaPadraoPoker(): number {
  return getLocalItem<number>(STORAGE_KEYS.TAXA_PADRAO, 5) // 5% por padrão da imagem
}

export function salvarTaxaPadraoPoker(taxa: number): void {
  setLocalItem(STORAGE_KEYS.TAXA_PADRAO, taxa)
}

export type FormatoNegativoPoker = 'menos' | 'parenteses'

export function carregarFormatoNegativoPoker(): FormatoNegativoPoker {
  return getLocalItem<FormatoNegativoPoker>(STORAGE_KEYS.FORMATO_NEGATIVO_POKER, 'menos') === 'parenteses' ? 'parenteses' : 'menos'
}

export function salvarFormatoNegativoPoker(formato: FormatoNegativoPoker): void {
  setLocalItem(STORAGE_KEYS.FORMATO_NEGATIVO_POKER, formato)
}

export type JogoCalculadoraPoker = 'holdem' | 'plo4' | 'plo5' | 'plo6'
export const JOGOS_CALCULADORA_POKER_PADRAO: JogoCalculadoraPoker[] = ['holdem', 'plo4', 'plo5', 'plo6']

export function carregarJogosCalculadoraPoker(): JogoCalculadoraPoker[] {
  const salvos = getLocalItem<JogoCalculadoraPoker[]>(STORAGE_KEYS.JOGOS_CALCULADORA_POKER, JOGOS_CALCULADORA_POKER_PADRAO)
  const validos = Array.isArray(salvos) ? salvos.filter((jogo): jogo is JogoCalculadoraPoker => JOGOS_CALCULADORA_POKER_PADRAO.includes(jogo)) : []
  return validos.length > 0 ? validos : JOGOS_CALCULADORA_POKER_PADRAO
}

export function salvarJogosCalculadoraPoker(jogos: JogoCalculadoraPoker[]): void {
  if (jogos.length > 0) setLocalItem(STORAGE_KEYS.JOGOS_CALCULADORA_POKER, jogos)
}

export function carregarLocaisPoker(): string[] {
  return getLocalItem<string[]>(STORAGE_KEYS.LOCAIS, LOCAIS_PADRAO)
}

export function salvarLocaisPoker(locais: string[]): void {
  setLocalItem(STORAGE_KEYS.LOCAIS, locais)
}

const coresPadraoLocaisPoker: Record<string, string> = { h2: '#77158D', montecarlo: '#5B120E' }

export function carregarConfiguracoesLocaisPoker(): LocalPokerConfig[] {
  const locais = carregarLocaisPoker()
  const salvas = getLocalItem<LocalPokerConfig[]>(STORAGE_KEYS.LOCAIS_CONFIG, [])
  const resultado = [...salvas]
  locais.forEach((nome) => {
    const existe = resultado.some((item) => item.nome.toLowerCase() === nome.toLowerCase() || item.aliases?.some((alias) => alias.toLowerCase() === nome.toLowerCase()))
    if (!existe) resultado.push({ nome, cor: coresPadraoLocaisPoker[nome.toLowerCase()] || '#475569', aplica_taxa: true })
  })
  // Dados antigos podem registrar o cashout como "H2 Poker" e o buy-in como "H2".
  // Trate o nome antigo como alias para que ambos apareçam sob o mesmo local.
  const h2 = resultado.find((config) => config.nome.toLowerCase() === 'h2')
  const h2PokerJaExiste = resultado.some((config) => config.nome.toLowerCase() === 'h2 poker')
  if (h2 && !h2PokerJaExiste && !h2.aliases?.some((alias) => alias.toLowerCase() === 'h2 poker')) {
    h2.aliases = [...(h2.aliases || []), 'H2 Poker']
  }
  return resultado.map((config, indice) => ({ aplica_taxa: true, ordem_exibicao: indice, ...config }))
    .sort((a, b) => (a.ordem_exibicao ?? 0) - (b.ordem_exibicao ?? 0))
}

export async function sincronizarConfiguracoesLocaisPoker(): Promise<LocalPokerConfig[]> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return carregarConfiguracoesLocaisPoker()
  if (databaseProvider === 'nhost') {
    const campos = 'id, nome, cor, storage_path, aliases, aplica_taxa, ordem_exibicao'
    const consultarClubes = () => (supabase as any).from('poker_clubes').select(campos).order('ordem_exibicao').order('nome')
    let { data: clubes, error: erroClubes } = await consultarClubes()
    if (erroClubes) throw erroClubes
    if (!clubes?.length && data.user.email?.toLowerCase() === POKER_CLUB_MANAGER_EMAIL) {
      const configsAntigas = data.user.user_metadata?.poker_locais_config
      const iniciais = (Array.isArray(configsAntigas) ? configsAntigas : carregarConfiguracoesLocaisPoker()) as LocalPokerConfig[]
      const seed = iniciais.map(({ nome, cor, storage_path, aliases, aplica_taxa, ordem_exibicao }) => ({
        nome, cor, storage_path: storage_path || null, aliases: aliases || [],
        aplica_taxa: aplica_taxa ?? true, ordem_exibicao: ordem_exibicao ?? 0
      })).filter((item) => item.nome.trim())
      if (seed.length) {
        const { error: erroSeed } = await (supabase as any).from('poker_clubes').insert(seed)
        if (erroSeed) {
          const consultaAtualizada = await consultarClubes()
          if (consultaAtualizada.error || !consultaAtualizada.data?.length) throw erroSeed
          clubes = consultaAtualizada.data
        } else {
          const consultaAtualizada = await consultarClubes()
          if (consultaAtualizada.error) throw consultaAtualizada.error
          clubes = consultaAtualizada.data
        }
      }
    }
    if (!clubes?.length) return carregarConfiguracoesLocaisPoker()
    const configs = (clubes || []) as LocalPokerConfig[]
    setLocalItem(STORAGE_KEYS.LOCAIS_CONFIG, configs.map(({ fotoUrl: _fotoUrl, ...config }) => config))
    salvarLocaisPoker(configs.map((config) => config.nome))
    return Promise.all(configs.map(async (config) => {
      if (!config.storage_path) return config
      const { data: signed, error: signedError } = await supabase.storage.from('poker-fotos').createSignedUrl(config.storage_path, 3600)
      return signedError || !signed ? config : { ...config, fotoUrl: signed.signedUrl }
    }))
  }
  const remotas = data.user.user_metadata?.poker_locais_config
  if (Array.isArray(remotas)) {
    const configs = remotas as LocalPokerConfig[]
    if (configs.length) salvarLocaisPoker(configs.map((item) => item.nome))
    setLocalItem(STORAGE_KEYS.LOCAIS_CONFIG, configs)
  }
  const configs = carregarConfiguracoesLocaisPoker()
  return Promise.all(configs.map(async (config) => {
    if (!config.storage_path) return config
    const { data: signed, error: signedError } = await supabase.storage.from('poker-fotos').createSignedUrl(config.storage_path, 3600)
    return signedError || !signed ? config : { ...config, fotoUrl: signed.signedUrl }
  }))
}

export async function salvarConfiguracoesLocaisPoker(configs: LocalPokerConfig[]): Promise<void> {
  const ordenadas = configs.map((config, indice) => ({ ...config, aplica_taxa: config.aplica_taxa ?? true, ordem_exibicao: indice }))
  setLocalItem(STORAGE_KEYS.LOCAIS_CONFIG, ordenadas.map(({ fotoUrl: _fotoUrl, ...config }) => config))
  salvarLocaisPoker(ordenadas.map((config) => config.nome))
  if (databaseProvider === 'nhost') {
    const { data, error: erroUsuario } = await supabase.auth.getUser()
    if (erroUsuario || !data.user) throw erroUsuario || new Error('Entre no app para editar o cadastro compartilhado de clubes.')
    const tabela = (supabase as any).from('poker_clubes')
    const { data: atuais, error: erroConsulta } = await tabela.select('id, nome')
    if (erroConsulta) throw erroConsulta
    const porNome = new Map<string, any>((atuais || []).map((item: any) => [item.nome.trim().toLowerCase(), item]))
    for (const config of ordenadas) {
      const existente = config.id ? atuais?.find((item: any) => item.id === config.id) : porNome.get(config.nome.trim().toLowerCase())
      const valores = {
        nome: config.nome,
        cor: config.cor,
        storage_path: config.storage_path || null,
        aliases: config.aliases || [],
        aplica_taxa: config.aplica_taxa ?? true,
        ordem_exibicao: config.ordem_exibicao ?? 0
      }
      const resultado = existente
        ? await tabela.update(valores).eq('id', existente.id)
        : await tabela.insert(valores)
      if (resultado.error) throw resultado.error
    }
    return
  }
  const { data } = await supabase.auth.getUser()
  if (!data.user) return
  const { error } = await supabase.auth.updateUser({
    data: { ...data.user.user_metadata, poker_locais_config: ordenadas.map(({ fotoUrl: _fotoUrl, ...config }) => config) }
  })
  if (error) throw error
}

export async function enviarLogoLocalPoker(args: { nome: string; nomeArquivo: string; tipoMime: string; uri: string; arquivoWeb?: Blob }): Promise<FotoPoker> {
  const foto = await adicionarFotoPoker({
    mesBase: '__config_locais__',
    dataCartao: '__logo_local__',
    local: args.nome,
    nomeArquivo: args.nomeArquivo,
    tipoMime: args.tipoMime,
    uri: args.uri,
    arquivoWeb: args.arquivoWeb
  })
  return { ...foto, url: await carregarUrlOriginalFotoPoker(foto) }
}

export async function removerLogoLocalPoker(storagePath: string): Promise<void> {
  const { data } = await supabase.auth.getUser()
  const usuarioId = data.user?.id
  if (!usuarioId || !storagePath.startsWith(`${usuarioId}/`)) throw new Error('Não foi possível validar a imagem do local.')
  const { data: foto, error: consultaError } = await (supabase as any)
    .from('poker_sessao_fotos')
    .select('storage_path, thumbnail_path')
    .eq('storage_path', storagePath)
    .eq('usuario_id', usuarioId)
    .maybeSingle()
  if (consultaError) throw consultaError
  const caminhos = [storagePath, foto?.thumbnail_path].filter((path): path is string => Boolean(path))
  const { error: storageError } = await supabase.storage.from('poker-fotos').remove(caminhos)
  if (storageError) throw storageError
  const { error } = await (supabase as any).from('poker_sessao_fotos').delete().eq('storage_path', storagePath).eq('usuario_id', usuarioId)
  if (error) throw error
}

// Aliases para retrocompatibilidade
export const carregarLancamentosMA = carregarLancamentosPoker
export const salvarLancamentosMA = salvarLancamentosPoker
export const LANCAMENTOS_INICIAIS = LANCAMENTOS_POKER_INICIAIS

