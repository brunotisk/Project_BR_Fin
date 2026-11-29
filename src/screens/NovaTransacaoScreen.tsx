import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../services/supabase'
import { carregarGruposCategorias, TIPO_CATEGORIA_TELA } from '../services/categoriasService'
import { Categoria, CartaoCredito, GrupoCategoria } from '../types'
import { colors } from '../theme'
import { formatarData, hojeISO } from '../utils/datas'
import { Input } from '../components/Input'
import { Button } from '../components/Button'
import { Toggle } from '../components/Toggle'
import { CategoriaIcone } from '../components/CategoriaIcone'
import { confirmar, notify } from '../utils/notify'
import { useLayoutMode } from '../services/LayoutModeProvider'
import { atualizarTransacao, carregarTransacaoParaEdicao, excluirTransacao } from '../services/transacoesService'
import type { TransacaoParaEdicao } from '../services/transacoesService'
import type { RootStackParamList } from '../navigation/AppNavigator'

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
type FiltroGrupo = 'todos' | 'sem-grupo' | string

// Último cartão usado num lançamento, guardado no aparelho (mesmo padrão de localStorage do app).
const CHAVE_ULTIMO_CARTAO = '@fin_ultimo_cartao_lancamento'
function lerUltimoCartao(): string | null {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(CHAVE_ULTIMO_CARTAO) : null } catch { return null }
}
function salvarUltimoCartao(id: string) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_ULTIMO_CARTAO, id) } catch { /* ignora */ }
}
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export function NovaTransacaoScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>()
  const hoje = hojeISO()
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [dataTransacao, setDataTransacao] = useState(hoje)
  const [mesCalendario, setMesCalendario] = useState(hoje.slice(0, 7))
  const [calendarioAberto, setCalendarioAberto] = useState(false)
  const [cartaoId, setCartaoId] = useState('')
  const [categoriaId, setCategoriaId] = useState<string | null>(null)
  const [observacao, setObservacao] = useState('')
  // "Mais opções" começa fechado, a não ser que já exista observação.
  const [maisOpcoesAberto, setMaisOpcoesAberto] = useState(() => Boolean(observacao.trim()))
  const insets = useSafeAreaInsets()
  const desktop = useLayoutMode().modo === 'desktop'

  const [isParcelado, setIsParcelado] = useState(false)
  const [totalParcelas, setTotalParcelas] = useState('2')
  const [primeiroVencimento, setPrimeiroVencimento] = useState(hoje)

  const [cartoes, setCartoes] = useState<CartaoCredito[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [grupos, setGrupos] = useState<GrupoCategoria[]>([])
  const [gruposDisponiveis, setGruposDisponiveis] = useState(false)
  // Último grupo escolhido fica guardado enquanto a tela estiver aberta.
  const [grupoFiltro, setGrupoFiltro] = useState<FiltroGrupo>('todos')
  const [loading, setLoading] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [seletorCartaoAberto, setSeletorCartaoAberto] = useState(true)
  const [erros, setErros] = useState<{ [key: string]: string }>({})

  // Modo edição: aberto pela lista de lançamentos com o id da transação.
  const route = useRoute<RouteProp<RootStackParamList, 'NovaTransacao'>>()
  const transacaoId = route.params?.transacaoId
  const editando = Boolean(transacaoId)
  const [original, setOriginal] = useState<TransacaoParaEdicao | null>(null)
  const [categoriasCarregadas, setCategoriasCarregadas] = useState(false)
  // Na criação não há grupo inicial a escolher; na edição, espera o lançamento carregar.
  const [prefillGrupoFeito, setPrefillGrupoFeito] = useState(!editando)
  const parceladoExistente = (original?.totalParcelas ?? 0) > 0
  const receitaExistente = original?.transacao.tipo === 'receita'

  const diasCalendario = useMemo(() => {
    const [ano, mes] = mesCalendario.split('-').map(Number)
    const primeiroDia = new Date(ano, mes - 1, 1).getDay()
    const totalDias = new Date(ano, mes, 0).getDate()
    return [...Array.from({ length: primeiroDia }, () => 0), ...Array.from({ length: totalDias }, (_, indice) => indice + 1)]
  }, [mesCalendario])

  useEffect(() => {
    async function carregarCartoes() {
      const resCartoes = await supabase.from('cartoes_credito').select('*').eq('ativo', true).order('criado_em', { ascending: true })
      if (resCartoes.error) console.warn('Não foi possível carregar cartões:', resCartoes.error.message)
      if (resCartoes.data) {
        const lista = resCartoes.data as CartaoCredito[]
        setCartoes(lista)
        // Na edição vale o cartão do lançamento. Ao criar, usa o último cartão lembrado
        // (se ainda existir e estiver ativo) com o seletor fechado; senão, sugere o primeiro com o seletor aberto.
        if (lista.length && !editando) {
          const ultimo = lerUltimoCartao()
          if (ultimo && lista.some((cartao) => cartao.id === ultimo)) {
            setCartaoId(ultimo)
            setSeletorCartaoAberto(false)
          } else {
            setCartaoId((atual) => atual || lista[0].id)
          }
        }
      }
    }
    void carregarCartoes()
  }, [editando])

  const cartaoSelecionado = cartoes.find((cartao) => cartao.id === cartaoId)
  // Escolha feita pelo usuário: fecha o seletor e lembra o cartão para os próximos lançamentos.
  const escolherCartao = (id: string) => {
    setCartaoId(id)
    setSeletorCartaoAberto(false)
    salvarUltimoCartao(id)
  }
  // Calendário e seletor de cartões abrem embaixo da mesma linha; abrir um fecha o outro.
  const alternarCalendario = () => {
    if (!calendarioAberto) setSeletorCartaoAberto(false)
    setCalendarioAberto((aberto) => !aberto)
  }
  const alternarSeletorCartao = () => {
    if (!seletorCartaoAberto) setCalendarioAberto(false)
    setSeletorCartaoAberto((aberto) => !aberto)
  }

  // Edição: carrega o lançamento e preenche os campos.
  useEffect(() => {
    if (!transacaoId) return
    navigation.setOptions({ title: 'Editar lançamento' })
    let ativo = true
    carregarTransacaoParaEdicao(transacaoId)
      .then((resultado) => {
        if (!ativo) return
        if (!resultado) {
          notify('Lançamento não encontrado', 'Ele pode ter sido excluído.')
          navigation.goBack()
          return
        }
        const { transacao } = resultado
        setOriginal(resultado)
        setDescricao(transacao.descricao)
        setValor(String(transacao.valor).replace('.', ','))
        setDataTransacao(transacao.data)
        setMesCalendario(transacao.data.slice(0, 7))
        setCartaoId(transacao.cartao_id || '')
        // Com cartão, abre recolhido; sem cartão (lançamento antigo de conta), mostra o seletor.
        setSeletorCartaoAberto(!transacao.cartao_id)
        setCategoriaId(transacao.categoria_id)
        setObservacao(transacao.observacao || '')
        if (transacao.observacao?.trim()) setMaisOpcoesAberto(true)
      })
      .catch((err: any) => {
        if (!ativo) return
        notify('Erro ao carregar lançamento', err?.message || 'Não foi possível abrir o lançamento.')
        navigation.goBack()
      })
    return () => { ativo = false }
  }, [transacaoId, navigation])

  // Categorias e grupos recarregam ao voltar para a tela (ex.: depois de criar uma categoria).
  useFocusEffect(useCallback(() => {
    let ativo = true
    async function carregarCategorias() {
      const [resCategorias, resGrupos] = await Promise.all([
        supabase.from('categorias').select('*').eq('tipo', TIPO_CATEGORIA_TELA).order('nome'),
        carregarGruposCategorias()
      ])
      if (!ativo) return
      if (resCategorias.error) console.warn('Não foi possível carregar categorias:', resCategorias.error.message)
      if (resCategorias.data) setCategorias(resCategorias.data as Categoria[])
      setGrupos(resGrupos.grupos)
      setGruposDisponiveis(resGrupos.disponivel)
      setCategoriasCarregadas(true)
    }
    void carregarCategorias()
    return () => { ativo = false }
  }, []))

  // Filtro por grupo: só aparece com a migration aplicada e pelo menos um grupo.
  const idsGrupos = useMemo(() => new Set(grupos.map((grupo) => grupo.id)), [grupos])
  const semGrupoDe = (categoria: Categoria) => !categoria.grupo_id || !idsGrupos.has(categoria.grupo_id)
  const mostrarFiltroGrupos = gruposDisponiveis && grupos.length > 0
  const quantidadeSemGrupo = categorias.filter(semGrupoDe).length
  // Sem "Todos": vale o último grupo escolhido, se ainda existir; senão o primeiro grupo (ordem, nome).
  const primeiroGrupo = [...grupos].sort((a, b) => (a.ordem - b.ordem) || a.nome.localeCompare(b.nome))[0]
  const filtroEfetivo: FiltroGrupo = !mostrarFiltroGrupos
    ? 'todos'
    : idsGrupos.has(grupoFiltro) || (grupoFiltro === 'sem-grupo' && quantidadeSemGrupo > 0) ? grupoFiltro : primeiroGrupo.id
  const nomeFiltro = filtroEfetivo === 'sem-grupo' ? 'Sem grupo' : grupos.find((grupo) => grupo.id === filtroEfetivo)?.nome
  const pertenceAoFiltro = (categoria: Categoria) => filtroEfetivo === 'todos'
    || (filtroEfetivo === 'sem-grupo' ? semGrupoDe(categoria) : categoria.grupo_id === filtroEfetivo)
  const categoriasVisiveis = categorias.filter(pertenceAoFiltro)

  // Troca de grupo pelo usuário limpa a categoria escolhida; tocar no grupo já ativo não faz nada.
  const selecionarGrupo = (chave: FiltroGrupo) => {
    if (chave === filtroEfetivo) return
    setGrupoFiltro(chave)
    setCategoriaId(null)
  }

  // Edição: depois que lançamento e categorias carregam, seleciona o grupo da categoria do lançamento.
  useEffect(() => {
    if (prefillGrupoFeito || !original || !categoriasCarregadas) return
    const categoriaOriginal = categorias.find((categoria) => categoria.id === original.transacao.categoria_id)
    if (categoriaOriginal) setGrupoFiltro(semGrupoDe(categoriaOriginal) ? 'sem-grupo' : categoriaOriginal.grupo_id as string)
    setPrefillGrupoFeito(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, categoriasCarregadas, categorias, prefillGrupoFeito])

  // Troca automática (ex.: o grupo escolhido sumiu e voltou para o primeiro): só limpa
  // a categoria se ela não pertencer ao grupo novo. Na edição, espera o grupo inicial ser escolhido.
  useEffect(() => {
    if (!prefillGrupoFeito) return
    if (!categoriaId) return
    const escolhida = categorias.find((categoria) => categoria.id === categoriaId)
    if (escolhida && !pertenceAoFiltro(escolhida)) setCategoriaId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroEfetivo, categorias, idsGrupos, prefillGrupoFeito])
  const opcoesFiltro: { chave: FiltroGrupo; nome: string; quantidade: number }[] = [
    ...grupos.map((grupo) => ({ chave: grupo.id as FiltroGrupo, nome: grupo.nome, quantidade: categorias.filter((categoria) => categoria.grupo_id === grupo.id).length })),
    ...(quantidadeSemGrupo > 0 ? [{ chave: 'sem-grupo' as FiltroGrupo, nome: 'Sem grupo', quantidade: quantidadeSemGrupo }] : [])
  ]
  // Categoria é opcional: tocar de novo na categoria escolhida desmarca (fica sem categoria).
  const alternarCategoria = (id: string) => setCategoriaId((atual) => atual === id ? null : id)

  const deslocarMesCalendario = (passo: number) => {
    const [ano, mes] = mesCalendario.split('-').map(Number)
    const indice = ano * 12 + mes - 1 + passo
    const novoAno = Math.floor(indice / 12)
    const novoMes = (indice % 12) + 1
    setMesCalendario(`${novoAno}-${String(novoMes).padStart(2, '0')}`)
  }

  const selecionarDia = (dia: number) => {
    const [ano, mes] = mesCalendario.split('-')
    setDataTransacao(`${ano}-${mes}-${String(dia).padStart(2, '0')}`)
    setCalendarioAberto(false)
  }

  async function handleSalvar() {
    const novosErros: { [key: string]: string } = {}
    if (!descricao.trim()) novosErros.descricao = 'Informe uma descrição'

    const valorNum = Number(valor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) novosErros.valor = 'Informe um valor maior que zero'
    // Lançamentos antigos ligados a uma conta (sem cartão) podem continuar sem cartão na edição.
    const cartaoObrigatorio = !editando || Boolean(original?.transacao.cartao_id)
    if (!cartaoId && cartaoObrigatorio) novosErros.cartaoId = 'Selecione um cartão'
    if (!dataTransacao.trim()) novosErros.data = 'Selecione a data do lançamento'

    if (editando) {
      if (Object.keys(novosErros).length > 0) {
        setErros(novosErros)
        return
      }
      if (!transacaoId) return
      setLoading(true)
      setErros({})
      try {
        await atualizarTransacao(transacaoId, {
          descricao: descricao.trim(),
          data: dataTransacao,
          observacao: observacao.trim() || null,
          ...(cartaoId ? { cartao_id: cartaoId } : {}),
          // Receitas mantêm a categoria original (a tela só lista categorias de despesa).
          ...(receitaExistente ? {} : { categoria_id: categoriaId }),
          // Compra parcelada: o valor total não muda, porque as parcelas já foram geradas.
          ...(parceladoExistente ? {} : { valor: valorNum })
        })
        notify('Lançamento atualizado', parceladoExistente ? 'As alterações valem para a compra; as parcelas continuam as mesmas.' : 'As alterações foram salvas.')
        navigation.goBack()
      } catch (err: any) {
        notify('Erro ao salvar', err?.message || 'Falha ao atualizar o lançamento.')
      } finally {
        setLoading(false)
      }
      return
    }

    if (isParcelado) {
      const numParcelas = parseInt(totalParcelas, 10)
      if (isNaN(numParcelas) || numParcelas < 2) novosErros.parcelas = 'Informe no mínimo 2 parcelas'
      if (!primeiroVencimento.trim()) novosErros.vencimento = 'Informe a data do 1º vencimento'
    }

    if (Object.keys(novosErros).length > 0) {
      setErros(novosErros)
      return
    }

    setLoading(true)
    setErros({})

    try {
      if (isParcelado) {
        const { data: transacaoId, error } = await supabase.rpc('criar_transacao_parcelada_cartao', {
          p_cartao_id: cartaoId,
          p_categoria_id: categoriaId,
          p_descricao: descricao.trim(),
          p_valor_total: valorNum,
          p_total_parcelas: parseInt(totalParcelas, 10),
          p_primeiro_vencimento: primeiroVencimento,
          p_data: dataTransacao,
          p_observacao: observacao.trim() || null
        })
        if (error) throw error
        if (!transacaoId) throw new Error('A compra foi criada sem retornar o identificador para as parcelas.')
        notify('Sucesso!', 'Compra parcelada no cartão criada com todas as parcelas calculadas!')
      } else {
        const { error } = await supabase.from('transacoes').insert({
          conta_id: null,
          cartao_id: cartaoId,
          categoria_id: categoriaId,
          tipo: 'despesa',
          descricao: descricao.trim(),
          valor: valorNum,
          data: dataTransacao,
          observacao: observacao.trim() || null
        })
        if (error) throw error
        notify('Sucesso!', 'Despesa registrada com sucesso!')
      }
      // O próximo lançamento já começa com o mesmo cartão.
      salvarUltimoCartao(cartaoId)
      navigation.goBack()
    } catch (err: any) {
      notify('Erro ao salvar', err?.message || 'Falha ao registrar a transação.')
    } finally {
      setLoading(false)
    }
  }

  async function handleExcluir() {
    if (!transacaoId || excluindo) return
    const detalhe = parceladoExistente
      ? `A compra e as ${original?.totalParcelas} parcelas dela serão apagadas. Esta ação não pode ser desfeita.`
      : 'Esta ação não pode ser desfeita.'
    const ok = await confirmar('Excluir lançamento?', detalhe, 'Excluir', true)
    if (!ok) return
    setExcluindo(true)
    try {
      await excluirTransacao(transacaoId)
      navigation.goBack()
    } catch (err: any) {
      notify('Erro ao excluir', err?.message || 'Não foi possível excluir o lançamento.')
    } finally {
      setExcluindo(false)
    }
  }

  if (editando && !original) {
    return <View style={[styles.tela, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>
  }

  return (
    <View style={styles.tela}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.form}>
        {/* Descrição e valor lado a lado. */}
        <View style={styles.linhaCampos}>
          <View style={styles.campoDescricao}>
            <Input
              label="Descrição *"
              placeholder="Ex: Supermercado"
              value={descricao}
              onChangeText={setDescricao}
              error={erros.descricao}
            />
          </View>
          {/* Valor com caixa própria (compacta), sem alterar o Input compartilhado. */}
          <View style={[styles.campoValor, { width: desktop ? 180 : 140 }]}>
            <Text style={styles.label}>Valor *</Text>
            <View style={[styles.valorCaixa, !!erros.valor && styles.valorCaixaErro]}>
              <Text style={styles.valorPrefixo}>R$</Text>
              <TextInput
                accessibilityLabel="Valor"
                placeholder="0,00"
                placeholderTextColor={colors.muted}
                keyboardType="numeric"
                value={valor}
                onChangeText={setValor}
                editable={!parceladoExistente}
                style={[styles.valorInput, parceladoExistente && { color: colors.muted }]}
              />
            </View>
            {erros.valor ? <Text style={styles.errorText}>{erros.valor}</Text> : null}
          </View>
        </View>
        {parceladoExistente && (
          <Text style={styles.notaEdicao}>
            Compra parcelada em {original?.totalParcelas}x: dá para alterar descrição, data, cartão, categoria e observação. O valor e as parcelas não mudam — para isso, exclua e lance de novo.
          </Text>
        )}

        {/* Data e cartão na mesma linha; o calendário ou o seletor de cartões abre embaixo, na largura toda (um de cada vez). */}
        <View style={styles.section}>
          <View style={styles.linhaDataCartao}>
            <View style={styles.colunaData}>
              <Text style={styles.label}>Data *</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Escolher data da despesa" accessibilityState={{ expanded: calendarioAberto }} style={styles.dateButton} onPress={alternarCalendario}>
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                <Text numberOfLines={1} style={styles.dateButtonText}>{formatarData(dataTransacao)}</Text>
                <Ionicons name={calendarioAberto ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
              </TouchableOpacity>
            </View>
            <View style={styles.colunaCartao}>
              <Text style={styles.label}>Cartão *</Text>
              {cartoes.length === 0 ? (
                <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('LimitesCartoes')} style={styles.cartaoSlot}>
                  <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
                  <Text numberOfLines={1} style={styles.cartaoPlaceholder}>Cadastrar cartão</Text>
                </TouchableOpacity>
              ) : cartaoSelecionado ? (
                // Cartão escolhido: resumo compacto (mini cartão + nome) e botão "Trocar".
                <View style={[styles.cartaoSlot, seletorCartaoAberto && styles.cartaoSlotAberto]}>
                  <View style={[styles.cartaoMini, { backgroundColor: cartaoSelecionado.cor || colors.primary }]}>
                    <View style={styles.cartaoMiniOrb} />
                    <Ionicons name="hardware-chip-outline" size={14} color="#fff" />
                  </View>
                  <View style={styles.cartaoResumoTexto}>
                    <Text numberOfLines={1} style={styles.cartaoResumoNome}>{cartaoSelecionado.nome}</Text>
                    <Text numberOfLines={1} style={styles.cartaoResumoBandeira}>{cartaoSelecionado.bandeira.toUpperCase()}</Text>
                  </View>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Trocar cartão" accessibilityState={{ expanded: seletorCartaoAberto }} hitSlop={6} onPress={alternarSeletorCartao} style={styles.trocarCartao}>
                    <Ionicons name={seletorCartaoAberto ? 'chevron-up' : 'swap-horizontal-outline'} size={15} color={colors.primary} />
                    <Text style={styles.trocarCartaoTexto}>{seletorCartaoAberto ? 'Fechar' : 'Trocar'}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Escolher cartão" accessibilityState={{ expanded: seletorCartaoAberto }} onPress={alternarSeletorCartao} style={[styles.cartaoSlot, seletorCartaoAberto && styles.cartaoSlotAberto]}>
                  <Ionicons name="card-outline" size={18} color={colors.primary} />
                  <Text numberOfLines={1} style={styles.cartaoPlaceholder}>Escolher cartão</Text>
                  <Ionicons name={seletorCartaoAberto ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                </TouchableOpacity>
              )}
            </View>
          </View>
          {erros.data ? <Text style={styles.errorText}>{erros.data}</Text> : null}
          {erros.cartaoId ? <Text style={styles.errorText}>{erros.cartaoId}</Text> : null}
          {calendarioAberto && <View style={styles.calendarPanel}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity accessibilityLabel="Mês anterior" style={styles.calendarNav} onPress={() => deslocarMesCalendario(-1)}><Ionicons name="chevron-back" size={18} color={colors.primary} /></TouchableOpacity>
              <Text style={styles.calendarTitle}>{MESES[Number(mesCalendario.slice(5, 7)) - 1]} {mesCalendario.slice(0, 4)}</Text>
              <TouchableOpacity accessibilityLabel="Próximo mês" style={styles.calendarNav} onPress={() => deslocarMesCalendario(1)}><Ionicons name="chevron-forward" size={18} color={colors.primary} /></TouchableOpacity>
            </View>
            <View style={styles.calendarGrid}>
              {DIAS_SEMANA.map((dia, indice) => <Text key={`semana-${indice}`} style={styles.calendarWeekday}>{dia}</Text>)}
              {diasCalendario.map((dia, indice) => {
                if (!dia) return <View key={`vazio-${indice}`} style={styles.calendarDayEmpty} />
                const selecionado = dataTransacao === `${mesCalendario}-${String(dia).padStart(2, '0')}`
                return <TouchableOpacity key={dia} accessibilityRole="button" accessibilityState={{ selected: selecionado }} style={[styles.calendarDay, selecionado && styles.calendarDaySelected]} onPress={() => selecionarDia(dia)}><Text style={[styles.calendarDayText, selecionado && styles.calendarDayTextSelected]}>{dia}</Text></TouchableOpacity>
              })}
            </View>
            <TouchableOpacity style={styles.todayButton} onPress={() => { const dataHoje = hojeISO(); setDataTransacao(dataHoje); setMesCalendario(dataHoje.slice(0, 7)); setCalendarioAberto(false) }}>
              <Text style={styles.todayButtonText}>Usar hoje</Text>
            </TouchableOpacity>
          </View>}
          {seletorCartaoAberto && !calendarioAberto && cartoes.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardsScroll}>
              {cartoes.map((cartao) => {
                const selecionado = cartao.id === cartaoId
                const cor = cartao.cor || colors.primary
                return <TouchableOpacity key={cartao.id} accessibilityRole="button" accessibilityState={{ selected: selecionado }} accessibilityLabel={`Selecionar cartão ${cartao.nome}`} onPress={() => escolherCartao(cartao.id)} style={[styles.cardOption, { backgroundColor: cor }, selecionado && styles.cardOptionSelected]}>
                  <View style={styles.cardOrb} />
                  <View style={styles.cardTop}><Ionicons name="hardware-chip-outline" size={25} color="#fff" /><Text style={styles.cardBrand}>{cartao.bandeira.toUpperCase()}</Text></View>
                  <View style={styles.cardBottom}>
                    <View style={{ flex: 1 }}><Text style={styles.cardEyebrow}>CARTÃO DE CRÉDITO</Text><Text numberOfLines={1} style={styles.cardName}>{cartao.nome}</Text></View>
                    {selecionado && <Ionicons name="checkmark-circle" size={21} color="#fff" />}
                  </View>
                </TouchableOpacity>
              })}
            </ScrollView>
          )}
        </View>

        {/* Categorias como chips compactos que quebram linha (receitas antigas mantêm a categoria e não mostram esta seção). */}
        {!receitaExistente && <View style={styles.section}>
          {/* Com grupos, o título fica "Grupo"; sem grupos, a seção mostra direto as categorias. */}
          <Text style={styles.label}>{mostrarFiltroGrupos ? 'Grupo' : 'Categoria'}</Text>
          {/* Filtro por grupo (contornado, numa linha que rola), acima das categorias. */}
          {mostrarFiltroGrupos && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gruposLinha}>
              {opcoesFiltro.map((opcao) => {
                const ativo = filtroEfetivo === opcao.chave
                return (
                  <TouchableOpacity
                    key={opcao.chave}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    accessibilityLabel={`Filtrar categorias: ${opcao.nome}, ${opcao.quantidade}`}
                    onPress={() => selecionarGrupo(opcao.chave)}
                    style={[styles.grupoChip, ativo && styles.grupoChipAtivo]}
                  >
                    <Ionicons name={opcao.chave === 'todos' ? 'apps-outline' : opcao.chave === 'sem-grupo' ? 'albums-outline' : 'folder-open-outline'} size={13} color={ativo ? colors.primary : colors.muted} />
                    <Text numberOfLines={1} style={[styles.grupoChipTexto, ativo && styles.grupoChipTextoAtivo]}>{opcao.nome}</Text>
                    <Text style={[styles.grupoChipContagem, ativo && styles.grupoChipContagemAtiva]}>{opcao.quantidade}</Text>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>
          )}
          {mostrarFiltroGrupos && <>
            <View style={styles.divisorGrupos} />
            <Text style={styles.rotuloCategoriasGrupo}>{filtroEfetivo === 'sem-grupo' ? 'Categorias sem grupo' : `Categorias de ${nomeFiltro ?? ''}`}</Text>
          </>}
          <View style={styles.categoriesGrid}>
            {categoriasVisiveis.length === 0 && <Text style={styles.semCategorias}>Nenhuma categoria neste grupo.</Text>}
            {categoriasVisiveis.map((cat) => {
              const selecionada = cat.id === categoriaId
              return <TouchableOpacity
                key={cat.id}
                accessibilityRole="button"
                accessibilityState={{ selected: selecionada }}
                accessibilityLabel={selecionada ? `Categoria ${cat.nome} selecionada; toque para remover` : `Selecionar categoria ${cat.nome}`}
                onPress={() => alternarCategoria(cat.id)}
                style={[styles.categoryChip, selecionada && styles.categoryChipSelected]}
              >
                <CategoriaIcone icone={cat.icone} cor={cat.cor} invertido={selecionada} />
                <Text numberOfLines={1} style={[styles.categoryChipText, selecionada && styles.categoryChipTextSelected]}>{cat.nome}</Text>
              </TouchableOpacity>
            })}
          </View>
        </View>}

        {/* Parcelamento: só na criação (não dá para parcelar/desparcelar um lançamento existente). */}
        {!editando && <View style={styles.parcelamentoCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.parcelamentoTitulo}>Parcelar compra</Text>
            <Toggle accessibilityLabel="Compra parcelada" value={isParcelado} onValueChange={setIsParcelado} />
          </View>
          {isParcelado && <View style={styles.linhaCampos}>
            <View style={styles.campoParcelas}>
              <Input label="Parcelas" placeholder="Ex: 3" keyboardType="numeric" value={totalParcelas} onChangeText={setTotalParcelas} error={erros.parcelas} />
            </View>
            <View style={styles.campoVencimento}>
              <Input label="1º vencimento" placeholder="AAAA-MM-DD" value={primeiroVencimento} onChangeText={setPrimeiroVencimento} error={erros.vencimento} />
            </View>
          </View>}
        </View>}

        {/* Campos opcionais recolhidos. */}
        <View style={styles.section}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: maisOpcoesAberto }}
            hitSlop={6}
            onPress={() => setMaisOpcoesAberto((aberto) => !aberto)}
            style={styles.maisOpcoes}
          >
            <Ionicons name={maisOpcoesAberto ? 'chevron-up' : 'chevron-down'} size={15} color={colors.primary} />
            <Text style={styles.linkTexto}>Mais opções</Text>
            {!maisOpcoesAberto && observacao.trim() ? <Text style={styles.maisOpcoesResumo}>· observação preenchida</Text> : null}
          </TouchableOpacity>
          {maisOpcoesAberto && <Input label="Observação" placeholder="Opcional" value={observacao} onChangeText={setObservacao} multiline numberOfLines={2} />}
        </View>
      </View>
    </ScrollView>

    {/* Rodapé fixo: Salvar sempre visível. */}
    <View style={[styles.rodape, { paddingBottom: 12 + insets.bottom }]}>
      <View style={styles.rodapeConteudo}>
        {editando && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Excluir lançamento"
            disabled={excluindo || loading}
            onPress={() => void handleExcluir()}
            style={[styles.botaoExcluir, (excluindo || loading) && { opacity: 0.6 }]}
          >
            {excluindo ? <ActivityIndicator size="small" color="#DC2626" /> : <Ionicons name="trash-outline" size={18} color="#DC2626" />}
            {desktop && <Text style={styles.botaoExcluirTexto}>Excluir lançamento</Text>}
          </TouchableOpacity>
        )}
        <View style={styles.rodapeCancelar}><Button title="Cancelar" onPress={() => navigation.goBack()} variant="secondary" /></View>
        <View style={styles.rodapeSalvar}><Button title={editando ? 'Salvar alterações' : 'Salvar Despesa'} onPress={handleSalvar} loading={loading} disabled={excluindo} /></View>
      </View>
    </View>
    </View>
  )
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  container: { padding: 12, paddingBottom: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  form: { backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 12 },
  section: { gap: 6 },
  // Campos curtos lado a lado; quebram para baixo só se faltar largura.
  linhaCampos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  campoDescricao: { flexGrow: 1, flexShrink: 1, flexBasis: 170, minWidth: 0 },
  // Largura fixa (140 no celular, 180 no computador); a descrição fica com o resto.
  campoValor: { flexGrow: 0, flexShrink: 0, gap: 6, marginBottom: 4 },
  // Mesma altura do Input da descrição (48), com prefixo pequeno e valor em destaque.
  valorCaixa: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  valorCaixaErro: { borderColor: colors.expense },
  valorPrefixo: { fontSize: 13, fontWeight: '600', color: colors.muted },
  valorInput: { flex: 1, minWidth: 0, paddingVertical: 8, fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'right' },
  campoParcelas: { flexGrow: 1, flexBasis: 90, minWidth: 0 },
  campoVencimento: { flexGrow: 2, flexBasis: 150, minWidth: 0 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  rowJustify: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkTexto: { fontSize: 13, fontWeight: '600', color: colors.primary },
  dateButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  dateButtonText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  calendarPanel: { padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 5 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  calendarNav: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: colors.primaryLight },
  calendarTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarWeekday: { width: '14.2857%', paddingVertical: 5, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '700' },
  calendarDayEmpty: { width: '14.2857%', height: 36 },
  calendarDay: { width: '14.2857%', height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  calendarDaySelected: { backgroundColor: colors.primary },
  calendarDayText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  calendarDayTextSelected: { color: '#fff', fontWeight: '800' },
  todayButton: { alignSelf: 'center', padding: 7 },
  todayButtonText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  cardsScroll: { gap: 10, paddingVertical: 3 },
  // Data + cartão na mesma linha; abaixo de ~340px de tela os dois empilham (flexBasis somam ~290).
  linhaDataCartao: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colunaData: { flexGrow: 1, flexBasis: 130, minWidth: 0, gap: 6 },
  colunaCartao: { flexGrow: 1.2, flexBasis: 150, minWidth: 0, gap: 6 },
  // Caixa do cartão com a mesma altura do botão de data (48).
  cartaoSlot: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  cartaoSlotAberto: { borderColor: colors.primary },
  cartaoPlaceholder: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600', color: colors.primary },
  cartaoMini: { width: 40, height: 28, borderRadius: 6, paddingHorizontal: 5, justifyContent: 'center', overflow: 'hidden' },
  cartaoMiniOrb: { position: 'absolute', width: 32, height: 32, borderRadius: 16, right: -11, top: -9, backgroundColor: 'rgba(255,255,255,0.14)' },
  cartaoResumoTexto: { flex: 1, minWidth: 0 },
  cartaoResumoNome: { fontSize: 13, fontWeight: '700', color: colors.text },
  cartaoResumoBandeira: { fontSize: 9, fontWeight: '700', color: colors.muted, letterSpacing: 0.6 },
  trocarCartao: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 6 },
  trocarCartaoTexto: { fontSize: 12, fontWeight: '700', color: colors.primary },
  cardOption: { width: 210, minHeight: 112, padding: 13, borderRadius: 13, justifyContent: 'space-between', overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  cardOptionSelected: { borderColor: '#fff', elevation: 4 },
  cardOrb: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -42, top: -25, backgroundColor: 'rgba(255,255,255,0.12)' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardBrand: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  cardBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 9 },
  cardEyebrow: { color: 'rgba(255,255,255,0.72)', fontSize: 8, fontWeight: '700', letterSpacing: 0.8 },
  cardName: { color: '#fff', fontSize: 14, fontWeight: '700', marginTop: 3 },
  categoriesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // Botões de grupo: contornados (sem preenchimento) para não confundir com as categorias.
  gruposLinha: { flexDirection: 'row', gap: 6, paddingVertical: 1 },
  grupoChip: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  grupoChipAtivo: { borderColor: colors.primary, borderWidth: 1.5, backgroundColor: colors.primaryLight },
  grupoChipTexto: { maxWidth: 140, fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  grupoChipTextoAtivo: { color: colors.primary, fontWeight: '700' },
  grupoChipContagem: { fontSize: 10.5, fontWeight: '700', color: colors.muted, paddingHorizontal: 5, borderRadius: 999, backgroundColor: colors.surfaceHover, overflow: 'hidden' },
  grupoChipContagemAtiva: { color: colors.primary, backgroundColor: colors.surface },
  divisorGrupos: { height: 1, backgroundColor: colors.border, marginVertical: 2 },
  rotuloCategoriasGrupo: { fontSize: 11, color: colors.muted },
  semCategorias: { fontSize: 12, color: colors.muted },
  // Chips de altura fixa; o ícone fica num círculo de 22px (CategoriaIcone), então todos alinham.
  categoryChip: { height: 32, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  // Selecionado igual ao dia escolhido no calendário: fundo na cor principal e texto branco.
  categoryChipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  categoryChipText: { flexShrink: 1, color: colors.textSecondary, fontSize: 12.5, fontWeight: '600' },
  categoryChipTextSelected: { color: '#FFFFFF' },
  alerta: { padding: 12, backgroundColor: colors.warningLight, borderRadius: 8, borderWidth: 1, borderColor: colors.warning, gap: 6 },
  alertaTexto: { fontSize: 13, color: colors.text },
  parcelamentoCard: { backgroundColor: colors.background, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  parcelamentoTitulo: { fontSize: 14, fontWeight: '600', color: colors.text },
  maisOpcoes: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 2 },
  maisOpcoesResumo: { fontSize: 12, color: colors.muted },
  errorText: { fontSize: 12, color: colors.expense },
  rodape: { paddingTop: 10, paddingHorizontal: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  rodapeConteudo: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', gap: 10 },
  rodapeCancelar: { flex: 1 },
  // Excluir (só na edição): contorno vermelho; no celular fica só o ícone para caber na linha.
  botaoExcluir: { minHeight: 50, minWidth: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: colors.surface },
  botaoExcluirTexto: { color: '#DC2626', fontSize: 14, fontWeight: '700' },
  notaEdicao: { fontSize: 12, color: colors.muted, marginTop: -4 },
  rodapeSalvar: { flex: 2 }
})
