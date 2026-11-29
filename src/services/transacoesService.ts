import { supabase } from './supabase'
import type { Transacao } from '../types'

export type TransacaoParaEdicao = {
  transacao: Transacao
  /** Quantidade de parcelas ligadas (0 = compra à vista). */
  totalParcelas: number
}

/**
 * Carrega um lançamento para edição. Uma compra parcelada é UMA linha em `transacoes`
 * (com o valor total) e N linhas em `parcelas` ligadas por transacao_id.
 */
export async function carregarTransacaoParaEdicao(id: string): Promise<TransacaoParaEdicao | null> {
  const [resTransacao, resParcelas] = await Promise.all([
    supabase.from('transacoes').select('*').eq('id', id).maybeSingle(),
    supabase.from('parcelas').select('id').eq('transacao_id', id)
  ])
  if (resTransacao.error) throw resTransacao.error
  if (!resTransacao.data) return null
  if (resParcelas.error) console.warn('Não foi possível verificar as parcelas do lançamento:', resParcelas.error.message)
  return { transacao: resTransacao.data as unknown as Transacao, totalParcelas: resParcelas.data?.length ?? 0 }
}

export type AlteracoesTransacao = {
  descricao: string
  data: string
  observacao: string | null
  cartao_id?: string
  categoria_id?: string | null
  /** Só para lançamentos à vista; numa compra parcelada o valor não muda (as parcelas já foram geradas). */
  valor?: number
}

/** Atualiza um lançamento existente (mesmas colunas usadas na criação). */
export async function atualizarTransacao(id: string, alteracoes: AlteracoesTransacao): Promise<void> {
  const { error } = await supabase.from('transacoes').update(alteracoes).eq('id', id)
  if (error) throw error
}

/** Exclui o lançamento; as parcelas ligadas são apagadas junto (FK on delete cascade). */
export async function excluirTransacao(id: string): Promise<void> {
  const { error } = await supabase.from('transacoes').delete().eq('id', id)
  if (error) throw error
}
