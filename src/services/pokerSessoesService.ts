import { supabase } from './supabase'
import type { CashoutsPokerMap, JogoSessaoPokerAtiva, SessaoPokerAtiva, ValoresTorneioSessao } from './planilhasService'
import type { LancamentoPoker } from '../types'

// ==========================================
// Poker no banco: Sessão (dia + clube) → Jogos (cash/torneio) → Movimentos
// (entradas e cashouts). Tabelas: poker_sessoes_clube, poker_jogos,
// poker_movimentos (nhost/migrations/005_poker_sessoes_jogos.sql).
// ==========================================

export type SubtipoEntradaPoker = 'buyin' | 'late' | 'double_late' | 'rebuy' | 'addon' | 'fichas'
export type SubtipoCashoutPoker = 'cashout_parcial' | 'cashout_final' | 'premio_itm' | 'ajuste'

export type MovimentoPokerDB = {
  id: string
  jogo_id: string
  tipo: 'entrada' | 'cashout'
  subtipo: SubtipoEntradaPoker | SubtipoCashoutPoker | 'legado'
  descricao: string
  valor: number
  taxa_cartao: number
  forma_pagamento: 'debito' | 'credito' | 'pix' | null
  cartao_nome: string | null
  mes_base: string | null
  ocorrido_em: string
}

export type JogoPokerDB = {
  id: string
  sessao_id: string
  modalidade: 'cash' | 'torneio' | 'legado'
  variante: 'texas' | 'omaha' | null
  torneio_id: string | null
  torneio_nome: string | null
  torneio_hora: string | null
  valor_buyin: number | null
  valor_addon: number | null
  valor_rebuy: number | null
  valor_taxa: number | null
  valor_double_late: number | null
  status: 'ativo' | 'finalizado'
  itm: boolean | null
  ordem: number
  iniciado_em: string
  finalizado_em: string | null
  movimentos: MovimentoPokerDB[]
}

export type SessaoClubePokerDB = {
  id: string
  data: string
  mes_base: string | null
  local: string
  status: 'ativa' | 'encerrada'
  iniciada_em: string
  encerrada_em: string | null
  origem: 'app' | 'legado'
  jogos: JogoPokerDB[]
}

const num = (valor: unknown) => Number(valor) || 0

async function usuarioAtual() {
  const { data } = await supabase.auth.getUser()
  const id = data?.user?.id
  if (!id) throw new Error('Entre na sua conta para salvar o Poker no banco.')
  return id
}

/** Carrega todas as sessões do usuário já montadas na hierarquia, da mais recente para a mais antiga. */
export async function carregarHierarquiaPoker(): Promise<SessaoClubePokerDB[]> {
  const [sessoes, jogos, movimentos] = await Promise.all([
    (supabase as any).from('poker_sessoes_clube').select('*').order('data', { ascending: false }),
    (supabase as any).from('poker_jogos').select('*').order('ordem', { ascending: true }),
    (supabase as any).from('poker_movimentos').select('*').order('ocorrido_em', { ascending: true })
  ])
  const erro = sessoes.error || jogos.error || movimentos.error
  if (erro) throw new Error(erro.message || 'Não foi possível carregar as sessões de Poker.')

  const movimentosPorJogo = new Map<string, MovimentoPokerDB[]>()
  for (const linha of (movimentos.data || []) as any[]) {
    const lista = movimentosPorJogo.get(linha.jogo_id) || []
    lista.push({ ...linha, valor: num(linha.valor), taxa_cartao: num(linha.taxa_cartao), descricao: linha.descricao || '' })
    movimentosPorJogo.set(linha.jogo_id, lista)
  }
  const jogosPorSessao = new Map<string, JogoPokerDB[]>()
  for (const linha of (jogos.data || []) as any[]) {
    const lista = jogosPorSessao.get(linha.sessao_id) || []
    lista.push({ ...linha, movimentos: movimentosPorJogo.get(linha.id) || [] })
    jogosPorSessao.set(linha.sessao_id, lista)
  }
  return ((sessoes.data || []) as any[])
    .map((linha) => ({ ...linha, jogos: jogosPorSessao.get(linha.id) || [] }) as SessaoClubePokerDB)
    .sort((a, b) => b.data.localeCompare(a.data) || b.iniciada_em.localeCompare(a.iniciada_em))
}

export async function criarSessaoClubePoker(dados: { data: string; mes_base: string; local: string }): Promise<string> {
  const usuarioId = await usuarioAtual()
  const { data, error } = await (supabase as any)
    .from('poker_sessoes_clube')
    .insert({ usuario_id: usuarioId, data: dados.data, mes_base: dados.mes_base, local: dados.local, status: 'ativa', origem: 'app' })
    .select('id')
  if (error) {
    if (String(error.message || '').includes('uma_ativa')) throw new Error('Já existe uma sessão ativa. Encerre-a antes de abrir outra.')
    throw new Error(error.message || 'Não foi possível abrir a sessão.')
  }
  const id = data?.[0]?.id
  if (!id) throw new Error('O banco não confirmou a nova sessão.')
  return id
}

export async function encerrarSessaoClubePoker(sessaoId: string) {
  const agora = new Date().toISOString()
  const { error: erroJogos } = await (supabase as any)
    .from('poker_jogos').update({ status: 'finalizado', finalizado_em: agora })
    .eq('sessao_id', sessaoId).eq('status', 'ativo').select('id')
  if (erroJogos) throw new Error(erroJogos.message || 'Não foi possível finalizar os jogos da sessão.')
  const { error } = await (supabase as any)
    .from('poker_sessoes_clube').update({ status: 'encerrada', encerrada_em: agora })
    .eq('id', sessaoId).select('id')
  if (error) throw new Error(error.message || 'Não foi possível encerrar a sessão.')
}

export async function excluirSessaoClubePoker(sessaoId: string) {
  const { error } = await (supabase as any).from('poker_sessoes_clube').delete().eq('id', sessaoId).select('id')
  if (error) throw new Error(error.message || 'Não foi possível excluir a sessão.')
}

export async function criarJogoPoker(dados: {
  sessao_id: string
  modalidade: 'cash' | 'torneio'
  variante?: 'texas' | 'omaha'
  torneio_id?: string | number
  torneio_nome?: string
  torneio_hora?: string
  valores?: ValoresTorneioSessao & { double_late?: number }
  ordem: number
}): Promise<string> {
  const usuarioId = await usuarioAtual()
  const { data, error } = await (supabase as any)
    .from('poker_jogos')
    .insert({
      usuario_id: usuarioId,
      sessao_id: dados.sessao_id,
      modalidade: dados.modalidade,
      variante: dados.variante ?? null,
      torneio_id: dados.torneio_id == null ? null : String(dados.torneio_id),
      torneio_nome: dados.torneio_nome ?? null,
      torneio_hora: dados.torneio_hora ?? null,
      valor_buyin: dados.valores?.buyin ?? null,
      valor_addon: dados.valores?.addon ?? null,
      valor_rebuy: dados.valores?.rebuy ?? null,
      valor_taxa: dados.valores?.taxa ?? null,
      valor_double_late: dados.valores?.double_late ?? null,
      status: 'ativo',
      ordem: dados.ordem
    })
    .select('id')
  if (error) throw new Error(error.message || 'Não foi possível criar o jogo.')
  const id = data?.[0]?.id
  if (!id) throw new Error('O banco não confirmou o novo jogo.')
  return id
}

export async function finalizarJogoPoker(jogoId: string, itm: boolean | null) {
  const { error } = await (supabase as any)
    .from('poker_jogos').update({ status: 'finalizado', itm, finalizado_em: new Date().toISOString() })
    .eq('id', jogoId).select('id')
  if (error) throw new Error(error.message || 'Não foi possível finalizar o jogo.')
}

export async function inserirMovimentoPoker(dados: {
  jogo_id: string
  tipo: 'entrada' | 'cashout'
  subtipo: SubtipoEntradaPoker | SubtipoCashoutPoker
  descricao: string
  valor: number
  taxa_cartao?: number
  forma_pagamento?: 'debito' | 'credito' | 'pix'
  cartao_nome?: string
  mes_base?: string
}) {
  const usuarioId = await usuarioAtual()
  const { data, error } = await (supabase as any)
    .from('poker_movimentos')
    .insert({
      usuario_id: usuarioId,
      jogo_id: dados.jogo_id,
      tipo: dados.tipo,
      subtipo: dados.subtipo,
      descricao: dados.descricao,
      valor: Math.round(dados.valor * 100) / 100,
      taxa_cartao: Math.round((dados.taxa_cartao || 0) * 100) / 100,
      forma_pagamento: dados.forma_pagamento ?? null,
      cartao_nome: dados.cartao_nome ?? null,
      mes_base: dados.mes_base ?? null
    })
    .select('id')
  if (error) throw new Error(error.message || 'Não foi possível salvar o movimento.')
  if (!data?.[0]?.id) throw new Error('O banco não confirmou o movimento.')
}

// ---------- Conversões para as telas ----------

/** Torneio que entrou no Late (ou Double late) não aceita Rebuy/Add-on: só o Double late, se existir e ainda não foi usado. */
export function reentradaTorneio(jogo: JogoSessaoPokerAtiva): 'rebuy' | 'double_late' | null {
  const subtipos = jogo.subtipos_entrada || []
  const entrouNoLate = subtipos.includes('late') || subtipos.includes('double_late')
  if (!entrouNoLate) return 'rebuy'
  return !subtipos.includes('double_late') && (jogo.torneio_double_late || 0) > 0 ? 'double_late' : null
}

/** Subtipo da entrada a partir da descrição do assistente ("Late + rebuy" → late). */
export function subtipoDaDescricao(modalidade: 'cash' | 'torneio', descricao: string, rebuyDoJogo: boolean): SubtipoEntradaPoker {
  const texto = descricao.toLowerCase()
  if (modalidade === 'cash') return rebuyDoJogo ? 'fichas' : 'buyin'
  if (texto.startsWith('double')) return 'double_late'
  if (texto.startsWith('late')) return 'late'
  if (texto.startsWith('add-on')) return 'addon'
  if (texto.startsWith('rebuy')) return 'rebuy'
  return 'buyin'
}

const TIPO_CASHOUT: Record<string, 'parcial' | 'final' | 'itm' | 'ajuste'> = { cashout_parcial: 'parcial', cashout_final: 'final', premio_itm: 'itm', ajuste: 'ajuste', legado: 'final' }

/** Entradas do jogo no formato antigo de lançamento (usado nos totais, gráficos e no modal do jogo). */
export function lancamentosDoJogoDB(jogo: JogoPokerDB, sessao: SessaoClubePokerDB): LancamentoPoker[] {
  return jogo.movimentos.filter((mov) => mov.tipo === 'entrada').map((mov) => ({
    id: mov.id,
    ordem: Math.floor(new Date(mov.ocorrido_em).getTime() / 1000),
    mes_base: mov.mes_base || sessao.mes_base || sessao.data.slice(0, 7),
    data_cartao: sessao.data,
    cartao_nome: mov.cartao_nome || '',
    local: sessao.local,
    valor: mov.valor,
    taxa: mov.taxa_cartao
  }) as LancamentoPoker)
}

export function jogoParaVisao(jogo: JogoPokerDB, sessao: SessaoClubePokerDB): JogoSessaoPokerAtiva {
  const entradas = jogo.movimentos.filter((mov) => mov.tipo === 'entrada')
  return {
    id: jogo.id,
    tipo: jogo.modalidade === 'torneio' ? 'torneio' : 'cash',
    local: sessao.local,
    variante: jogo.variante ?? undefined,
    torneio_id: jogo.torneio_id ?? undefined,
    torneio_nome: jogo.torneio_nome ?? undefined,
    torneio_hora: jogo.torneio_hora ?? undefined,
    torneio_valores: jogo.modalidade === 'torneio'
      ? { buyin: num(jogo.valor_buyin), addon: num(jogo.valor_addon), rebuy: num(jogo.valor_rebuy), taxa: num(jogo.valor_taxa) }
      : undefined,
    subtipos_entrada: entradas.map((mov) => mov.subtipo),
    torneio_double_late: num(jogo.valor_double_late) || undefined,
    lancamento_ids: entradas.map((mov) => mov.id),
    descricoes: Object.fromEntries(entradas.map((mov) => [mov.id, mov.descricao])),
    cashouts: jogo.movimentos.filter((mov) => mov.tipo === 'cashout').map((mov) => ({
      id: mov.id, valor: mov.valor, tipo: TIPO_CASHOUT[mov.subtipo] || 'final', criado_em: mov.ocorrido_em
    })),
    finalizado_em: jogo.status === 'finalizado' ? jogo.finalizado_em || jogo.iniciado_em : undefined,
    itm: jogo.itm ?? undefined,
    criado_em: jogo.iniciado_em
  }
}

export function sessaoParaVisao(sessao: SessaoClubePokerDB): SessaoPokerAtiva {
  return {
    id: sessao.id,
    data_cartao: sessao.data,
    mes_base: sessao.mes_base || sessao.data.slice(0, 7),
    local: sessao.local,
    iniciada_em: sessao.iniciada_em,
    jogos: sessao.jogos.map((jogo) => jogoParaVisao(jogo, sessao))
  }
}

/** Totais de uma sessão: investido inclui a taxa do cartão; resultado = cashouts − investido. */
export function totaisSessaoDB(sessao: SessaoClubePokerDB) {
  let buyin = 0
  let taxas = 0
  let cashout = 0
  for (const jogo of sessao.jogos) {
    for (const mov of jogo.movimentos) {
      if (mov.tipo === 'entrada') { buyin += mov.valor; taxas += mov.taxa_cartao } else cashout += mov.valor
    }
  }
  return { buyin, taxas, cashout, resultado: cashout - buyin - taxas }
}

/** Lançamentos e cashouts no formato antigo, para os KPIs e gráficos existentes. */
export function derivarFormatoAntigo(sessoes: SessaoClubePokerDB[]): { lancamentos: LancamentoPoker[]; cashouts: CashoutsPokerMap } {
  const lancamentos: LancamentoPoker[] = []
  const cashouts: CashoutsPokerMap = {}
  for (const sessao of sessoes) {
    const chave = `${sessao.data.slice(0, 7)}|${sessao.data}`
    for (const jogo of sessao.jogos) {
      lancamentos.push(...lancamentosDoJogoDB(jogo, sessao))
      const totalCashout = jogo.movimentos.filter((mov) => mov.tipo === 'cashout').reduce((total, mov) => total + mov.valor, 0)
      if (totalCashout > 0) {
        const mapa = cashouts[chave] || {}
        mapa[sessao.local] = Math.round(((Number(mapa[sessao.local]) || 0) + totalCashout) * 100) / 100
        cashouts[chave] = mapa
      }
    }
  }
  return { lancamentos, cashouts }
}

export async function excluirJogoPoker(jogoId: string) {
  const { error } = await (supabase as any).from('poker_jogos').delete().eq('id', jogoId).select('id')
  if (error) throw new Error(error.message || 'Não foi possível excluir o jogo.')
}

/** Há sessão de Poker ativa? Usado para abrir o app direto na tela da sessão (falha ou demora → false). */
export async function existeSessaoPokerAtiva(limiteMs = 4000): Promise<boolean> {
  const consulta = (async () => {
    const { data, error } = await (supabase as any).from('poker_sessoes_clube').select('id').eq('status', 'ativa').limit(1)
    return !error && Array.isArray(data) && data.length > 0
  })().catch(() => false)
  const limite = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), limiteMs))
  return Promise.race([consulta, limite])
}

/** Edita valores de movimentos e exclui os marcados (tela de detalhes do jogo finalizado). */
export async function editarMovimentosPoker(alteracoes: { id: string; valor: number; taxa_cartao?: number }[], excluidos: string[]) {
  for (const alteracao of alteracoes) {
    const campos: Record<string, number> = { valor: Math.round(alteracao.valor * 100) / 100 }
    if (alteracao.taxa_cartao !== undefined) campos.taxa_cartao = Math.round(alteracao.taxa_cartao * 100) / 100
    const { error } = await (supabase as any).from('poker_movimentos').update(campos).eq('id', alteracao.id).select('id')
    if (error) throw new Error(error.message || 'Não foi possível salvar a alteração.')
  }
  if (excluidos.length > 0) {
    const { error } = await (supabase as any).from('poker_movimentos').delete().in('id', excluidos).select('id')
    if (error) throw new Error(error.message || 'Não foi possível excluir o lançamento.')
  }
}
