import { useCallback, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../services/supabase'
import { carregarGruposCategorias, criarGrupoCategoria, excluirGrupoCategoria, renomearGrupoCategoria, TIPO_CATEGORIA_TELA } from '../services/categoriasService'
import { Categoria, GrupoCategoria } from '../types'
import { colors } from '../theme'
import { Button } from '../components/Button'
import { IconeCategoria } from '../components/CategoriaIcone'
import { confirmar, notify } from '../utils/notify'

export function CategoriasScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>()
  const insets = useSafeAreaInsets()
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [grupos, setGrupos] = useState<GrupoCategoria[]>([])
  const [gruposDisponiveis, setGruposDisponiveis] = useState(true)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [criandoGrupo, setCriandoGrupo] = useState(false)
  const [nomeNovoGrupo, setNomeNovoGrupo] = useState('')
  const [grupoEditandoId, setGrupoEditandoId] = useState<string | null>(null)
  const [nomeGrupoEditando, setNomeGrupoEditando] = useState('')
  const [salvandoGrupo, setSalvandoGrupo] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const [resCategorias, resGrupos] = await Promise.all([
        // Só categorias de despesa; as de receita continuam no banco, apenas não aparecem aqui.
        supabase.from('categorias').select('*').eq('tipo', TIPO_CATEGORIA_TELA).order('nome', { ascending: true }),
        carregarGruposCategorias()
      ])
      if (resCategorias.error) throw resCategorias.error
      setCategorias((resCategorias.data as Categoria[]) || [])
      setGrupos(resGrupos.grupos)
      setGruposDisponiveis(resGrupos.disponivel)
    } catch (err) {
      console.error('Erro ao buscar categorias:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void carregar()
    }, [carregar])
  )

  const novaCategoria = (grupoId?: string | null) => navigation.navigate('NovaCategoria', grupoId ? { grupoId } : undefined)
  const editarCategoria = (categoria: Categoria) => navigation.navigate('NovaCategoria', { categoriaId: categoria.id })

  async function handleExcluirCategoria(categoria: Categoria) {
    const ok = await confirmar('Excluir categoria', `Deseja realmente excluir a categoria "${categoria.nome}"?`, 'Excluir', true)
    if (!ok) return
    try {
      const { error } = await supabase.from('categorias').delete().eq('id', categoria.id)
      if (error) {
        notify('Não foi possível excluir', 'Esta categoria pode estar vinculada a lançamentos existentes.')
      } else {
        void carregar()
      }
    } catch (err: any) {
      notify('Erro ao excluir', err?.message)
    }
  }

  async function handleCriarGrupo() {
    const nome = nomeNovoGrupo.trim()
    if (!nome || salvandoGrupo) return
    if (grupos.some((grupo) => grupo.nome.toLowerCase() === nome.toLowerCase())) {
      notify('Grupo já existe', `Já existe um grupo chamado "${nome}".`)
      return
    }
    setSalvandoGrupo(true)
    try {
      await criarGrupoCategoria(nome, grupos.length)
      setNomeNovoGrupo('')
      setCriandoGrupo(false)
      await carregar()
    } catch (err: any) {
      notify('Erro ao criar grupo', err?.message || 'Não foi possível criar o grupo.')
    } finally {
      setSalvandoGrupo(false)
    }
  }

  async function handleRenomearGrupo(grupo: GrupoCategoria) {
    const nome = nomeGrupoEditando.trim()
    if (!nome || salvandoGrupo) return
    if (nome === grupo.nome) { setGrupoEditandoId(null); return }
    setSalvandoGrupo(true)
    try {
      await renomearGrupoCategoria(grupo.id, nome)
      setGrupoEditandoId(null)
      await carregar()
    } catch (err: any) {
      notify('Erro ao renomear grupo', err?.message || 'Não foi possível renomear o grupo.')
    } finally {
      setSalvandoGrupo(false)
    }
  }

  async function handleExcluirGrupo(grupo: GrupoCategoria, quantidade: number) {
    const detalhe = quantidade > 0
      ? `As ${quantidade} categoria(s) dele vão para "Sem grupo". Nenhuma categoria é apagada.`
      : 'O grupo está vazio.'
    const ok = await confirmar(`Excluir o grupo "${grupo.nome}"?`, detalhe, 'Excluir', true)
    if (!ok) return
    try {
      await excluirGrupoCategoria(grupo.id)
      await carregar()
    } catch (err: any) {
      notify('Erro ao excluir grupo', err?.message || 'Não foi possível excluir o grupo.')
    }
  }

  const idsGrupos = new Set(grupos.map((grupo) => grupo.id))
  const categoriasDoGrupo = (grupoId: string) => categorias.filter((categoria) => categoria.grupo_id === grupoId)
  // Sem grupo: sem grupo_id, ou apontando para um grupo que não existe mais.
  const semGrupo = categorias.filter((categoria) => !categoria.grupo_id || !idsGrupos.has(categoria.grupo_id))
  const mostrarSecoes = gruposDisponiveis && grupos.length > 0

  const renderCategoria = (item: Categoria) => {
    const corItem = item.cor || colors.expense
    return (
      <TouchableOpacity
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={`Editar categoria ${item.nome}`}
        activeOpacity={0.7}
        onPress={() => editarCategoria(item)}
        style={styles.categoriaCard}
      >
        <View style={[styles.iconeBox, { backgroundColor: corItem + '20' }]}>
          <IconeCategoria icone={item.icone} padrao="cart-outline" size={18} color={corItem} />
        </View>
        <Text numberOfLines={1} style={styles.categoriaNome}>{item.nome}</Text>
        <Ionicons name="create-outline" size={16} color={colors.muted} />
        <TouchableOpacity
          onPress={() => void handleExcluirCategoria(item)}
          style={styles.excluirBtn}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Excluir categoria ${item.nome}`}
        >
          <Ionicons name="trash-outline" size={16} color={colors.expense} />
        </TouchableOpacity>
      </TouchableOpacity>
    )
  }

  const renderSecaoGrupo = (grupo: GrupoCategoria) => {
    const itens = categoriasDoGrupo(grupo.id)
    const editando = grupoEditandoId === grupo.id
    return (
      <View key={grupo.id} style={styles.secao}>
        <View style={styles.secaoHeader}>
          {editando ? (
            <>
              <TextInput
                accessibilityLabel={`Novo nome do grupo ${grupo.nome}`}
                autoFocus
                value={nomeGrupoEditando}
                onChangeText={setNomeGrupoEditando}
                onSubmitEditing={() => void handleRenomearGrupo(grupo)}
                style={[styles.inputGrupo, { flex: 1 }]}
                placeholder="Nome do grupo"
                placeholderTextColor={colors.muted}
              />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Salvar nome do grupo" hitSlop={6} style={styles.acaoGrupo} onPress={() => void handleRenomearGrupo(grupo)}>
                <Ionicons name="checkmark" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancelar renomear" hitSlop={6} style={styles.acaoGrupo} onPress={() => setGrupoEditandoId(null)}>
                <Ionicons name="close" size={18} color={colors.muted} />
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Ionicons name="folder-open-outline" size={16} color={colors.primary} />
              <Text numberOfLines={1} style={styles.secaoTitulo}>{grupo.nome}</Text>
              <Text style={styles.secaoContagem}>{itens.length}</Text>
              <View style={{ flex: 1 }} />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Nova categoria no grupo ${grupo.nome}`} hitSlop={6} style={styles.acaoGrupo} onPress={() => novaCategoria(grupo.id)}>
                <Ionicons name="add" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Renomear grupo ${grupo.nome}`} hitSlop={6} style={styles.acaoGrupo} onPress={() => { setGrupoEditandoId(grupo.id); setNomeGrupoEditando(grupo.nome) }}>
                <Ionicons name="pencil-outline" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Excluir grupo ${grupo.nome}`} hitSlop={6} style={styles.acaoGrupo} onPress={() => void handleExcluirGrupo(grupo, itens.length)}>
                <Ionicons name="trash-outline" size={16} color={colors.expense} />
              </TouchableOpacity>
            </>
          )}
        </View>
        {itens.length === 0
          ? <Text style={styles.secaoVazia}>Nenhuma categoria neste grupo.</Text>
          : <View style={styles.listaCategorias}>{itens.map(renderCategoria)}</View>}
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* Cabeçalho: o botão não encolhe e o título quebra se faltar espaço. */}
      <View style={styles.header}>
        <View style={styles.headerTexto}>
          <Text style={styles.title}>Categorias de despesa</Text>
          <Text style={styles.subtitle}>Toque numa categoria para editar ou mudar de grupo.</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Nova categoria" onPress={() => novaCategoria()} style={styles.botaoNova}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.botaoNovaTexto}>Nova categoria</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void carregar() }} />}
        contentContainerStyle={[styles.list, { paddingBottom: 24 + insets.bottom }]}
      >
        {!gruposDisponiveis && (
          <View style={styles.aviso}>
            <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
            <Text style={styles.avisoTexto}>Rode a migração de grupos para habilitar os grupos de categorias.</Text>
          </View>
        )}

        {gruposDisponiveis && (
          criandoGrupo ? (
            <View style={styles.novoGrupoLinha}>
              <TextInput
                accessibilityLabel="Nome do novo grupo"
                autoFocus
                value={nomeNovoGrupo}
                onChangeText={setNomeNovoGrupo}
                onSubmitEditing={() => void handleCriarGrupo()}
                style={[styles.inputGrupo, { flex: 1 }]}
                placeholder="Nome do grupo (ex: Casa, Lazer)"
                placeholderTextColor={colors.muted}
              />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Criar grupo" disabled={!nomeNovoGrupo.trim() || salvandoGrupo} style={[styles.botaoCriarGrupo, (!nomeNovoGrupo.trim() || salvandoGrupo) && { opacity: 0.5 }]} onPress={() => void handleCriarGrupo()}>
                {salvandoGrupo ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.botaoCriarGrupoTexto}>Criar</Text>}
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancelar novo grupo" hitSlop={6} style={styles.acaoGrupo} onPress={() => { setCriandoGrupo(false); setNomeNovoGrupo('') }}>
                <Ionicons name="close" size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity accessibilityRole="button" onPress={() => setCriandoGrupo(true)} style={styles.botaoNovoGrupo}>
              <Ionicons name="folder-outline" size={16} color={colors.primary} />
              <Text style={styles.botaoNovoGrupoTexto}>Novo grupo</Text>
            </TouchableOpacity>
          )
        )}

        {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : categorias.length === 0 && !mostrarSecoes ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="grid-outline" size={44} color={colors.muted} />
            <Text style={styles.emptyTitle}>Nenhuma categoria cadastrada</Text>
            <Text style={styles.emptyText}>Cadastre suas categorias de despesa (ex: Mercado, Combustível, Assinaturas).</Text>
            <View style={{ marginTop: 14 }}>
              <Button title="Cadastrar primeira categoria" onPress={() => novaCategoria()} />
            </View>
          </View>
        ) : mostrarSecoes ? (
          <>
            {grupos.map(renderSecaoGrupo)}
            <View style={styles.secao}>
              <View style={styles.secaoHeader}>
                <Ionicons name="albums-outline" size={16} color={colors.muted} />
                <Text style={[styles.secaoTitulo, { color: colors.textSecondary }]}>Sem grupo</Text>
                <Text style={styles.secaoContagem}>{semGrupo.length}</Text>
                <View style={{ flex: 1 }} />
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Nova categoria sem grupo" hitSlop={6} style={styles.acaoGrupo} onPress={() => novaCategoria()}>
                  <Ionicons name="add" size={18} color={colors.primary} />
                </TouchableOpacity>
              </View>
              {semGrupo.length === 0
                ? <Text style={styles.secaoVazia}>Todas as categorias estão em grupos.</Text>
                : <View style={styles.listaCategorias}>{semGrupo.map(renderCategoria)}</View>}
            </View>
          </>
        ) : (
          <View style={styles.listaCategorias}>{categorias.map(renderCategoria)}</View>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16, paddingTop: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  headerTexto: { flex: 1, minWidth: 0 },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 12, color: colors.muted, marginTop: 2 },
  botaoNova: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.primary },
  botaoNovaTexto: { color: '#fff', fontSize: 13, fontWeight: '700' },
  list: { gap: 14 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.warning, backgroundColor: colors.warningLight },
  avisoTexto: { flex: 1, fontSize: 12, color: colors.text },
  botaoNovoGrupo: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  botaoNovoGrupoTexto: { fontSize: 13, fontWeight: '700', color: colors.primary },
  novoGrupoLinha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputGrupo: { minHeight: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontSize: 14 },
  botaoCriarGrupo: { minHeight: 38, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: colors.primary },
  botaoCriarGrupoTexto: { color: '#fff', fontSize: 13, fontWeight: '700' },
  secao: { gap: 6 },
  secaoHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  secaoTitulo: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: colors.text },
  secaoContagem: { fontSize: 11, fontWeight: '700', color: colors.muted, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.surfaceHover },
  secaoVazia: { fontSize: 12, color: colors.muted, paddingLeft: 22 },
  acaoGrupo: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  listaCategorias: { gap: 6 },
  categoriaCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  iconeBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  categoriaNome: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: colors.text },
  excluirBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: colors.expenseLight },
  emptyContainer: { backgroundColor: colors.surface, padding: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', marginTop: 8, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 18, maxWidth: 300 }
})
