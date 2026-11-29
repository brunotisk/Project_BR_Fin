import { supabase } from './supabase'
import type { Categoria, GrupoCategoria } from '../types'

/** Categorias exibidas na tela de categorias (receitas ficam no banco, só não aparecem aqui). */
export const TIPO_CATEGORIA_TELA = 'despesa' as const

export type CarregamentoGrupos = {
  grupos: GrupoCategoria[]
  /** false quando a migration de grupos ainda não foi aplicada (tabela ou coluna inexistente/não exposta). */
  disponivel: boolean
}

/**
 * Lista os grupos do usuário e confirma que a coluna categorias.grupo_id existe.
 * Qualquer erro aqui é tratado como "grupos indisponíveis", para a tela continuar funcionando.
 */
export async function carregarGruposCategorias(): Promise<CarregamentoGrupos> {
  try {
    const [resGrupos, resColuna] = await Promise.all([
      supabase.from('grupos_categorias').select('*').order('ordem', { ascending: true }).order('nome', { ascending: true }),
      supabase.from('categorias').select('id, grupo_id').limit(1)
    ])
    if (resGrupos.error || resColuna.error) {
      console.warn('Grupos de categorias indisponíveis:', (resGrupos.error || resColuna.error)?.message)
      return { grupos: [], disponivel: false }
    }
    return { grupos: (resGrupos.data as GrupoCategoria[]) || [], disponivel: true }
  } catch (erro) {
    console.warn('Grupos de categorias indisponíveis:', erro)
    return { grupos: [], disponivel: false }
  }
}

async function usuarioAtualId() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  const id = data?.user?.id
  if (!id) throw new Error('Faça login para gerenciar os grupos.')
  return id
}

export async function criarGrupoCategoria(nome: string, ordem = 0): Promise<GrupoCategoria> {
  const usuarioId = await usuarioAtualId()
  const { data, error } = await supabase
    .from('grupos_categorias')
    .insert({ usuario_id: usuarioId, nome: nome.trim(), ordem })
    .select('*')
    .single()
  if (error) throw error
  return data as GrupoCategoria
}

export async function renomearGrupoCategoria(id: string, nome: string): Promise<void> {
  const { error } = await supabase.from('grupos_categorias').update({ nome: nome.trim() }).eq('id', id)
  if (error) throw error
}

/** Exclui o grupo; as categorias dele ficam sem grupo (FK on delete set null). */
export async function excluirGrupoCategoria(id: string): Promise<void> {
  const { error } = await supabase.from('grupos_categorias').delete().eq('id', id)
  if (error) throw error
}

export async function carregarCategoria(id: string): Promise<Categoria | null> {
  const { data, error } = await supabase.from('categorias').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return (data as Categoria) || null
}

type DadosCategoria = { nome: string; icone: string; cor: string; grupo_id?: string | null }

/**
 * Cria ou atualiza uma categoria de despesa.
 * `comGrupo` = false quando a migration de grupos não foi aplicada: grupo_id não é enviado.
 */
export async function salvarCategoria(dados: DadosCategoria, opcoes: { id?: string; comGrupo: boolean }): Promise<void> {
  const registro: { nome: string; icone: string; cor: string; grupo_id?: string | null } = { nome: dados.nome.trim(), icone: dados.icone, cor: dados.cor }
  if (opcoes.comGrupo) registro.grupo_id = dados.grupo_id ?? null
  if (opcoes.id) {
    const { error } = await supabase.from('categorias').update(registro).eq('id', opcoes.id)
    if (error) throw error
    return
  }
  const { error } = await supabase.from('categorias').insert({ ...registro, nome: dados.nome.trim(), tipo: TIPO_CATEGORIA_TELA })
  if (error) throw error
}
