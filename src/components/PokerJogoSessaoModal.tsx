import { useEffect, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import type { JogoSessaoPokerAtiva } from '../services/planilhasService'
import type { LancamentoPoker } from '../types'

// ==========================================
// Jogo da sessão ativa: detalhes das movimentações, cashout parcial (cash)
// e finalização (cash: cashout final · torneio: ITM ou não).
// ==========================================

export type ModoJogoSessao = 'detalhes' | 'parcial' | 'finalizar'

type Props = {
  visible: boolean
  modo: ModoJogoSessao
  jogo: JogoSessaoPokerAtiva | null
  titulo: string
  lancamentos: LancamentoPoker[]
  onTrocarModo: (modo: ModoJogoSessao) => void
  onFechar: () => void
  onAdicionarCashoutParcial: (valor: number) => Promise<void>
  onFinalizar: (dados: { itm?: boolean; valor: number }) => Promise<void>
}

const arredondar = (valor: number) => Math.round(valor * 100) / 100
const formatarValor = (valor: number) => {
  const arredondado = arredondar(Number(valor) || 0)
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: Number.isInteger(arredondado) ? 0 : 2, maximumFractionDigits: 2 }).format(arredondado)
}
const moeda = (valor: number) => `${valor < 0 ? '- ' : ''}R$ ${formatarValor(Math.abs(valor))}`
const parseValor = (texto: string) => {
  const limpo = String(texto || '').replace(/[^\d,.-]/g, '')
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const n = Number(normalizado)
  return Number.isFinite(n) ? arredondar(n) : 0
}
const horaDe = (data: Date) => `${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`
const corResultado = (valor: number) => valor > 0.004 ? '#15803D' : valor < -0.004 ? '#DC2626' : colors.text

export function totaisJogoSessao(jogo: JogoSessaoPokerAtiva, lancamentos: LancamentoPoker[]) {
  const investido = lancamentos.reduce((total, item) => total + (Number(item.valor) || 0) + (Number(item.taxa) || 0), 0)
  const cashouts = (jogo.cashouts || []).reduce((total, item) => total + (Number(item.valor) || 0), 0)
  const parciais = (jogo.cashouts || []).filter((item) => item.tipo === 'parcial')
  return { investido, cashouts, parciais, totalParciais: parciais.reduce((total, item) => total + item.valor, 0), resultado: cashouts - investido }
}

export function PokerJogoSessaoModal({ visible, modo, jogo, titulo, lancamentos, onTrocarModo, onFechar, onAdicionarCashoutParcial, onFinalizar }: Props) {
  const [valorTexto, setValorTexto] = useState('')
  const [itm, setItm] = useState<boolean | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    setValorTexto('')
    setItm(null)
    setSalvando(false)
  }, [visible, modo, jogo?.id])

  if (!jogo) return null
  const torneio = jogo.tipo === 'torneio'
  const finalizado = Boolean(jogo.finalizado_em)
  const { investido, cashouts, parciais, totalParciais, resultado } = totaisJogoSessao(jogo, lancamentos)
  const valor = parseValor(valorTexto)

  const executar = async (acao: () => Promise<void>) => {
    if (salvando) return
    setSalvando(true)
    try {
      await acao()
      setValorTexto('')
    } catch {
      // O PokerScreen já avisa o erro.
    } finally {
      setSalvando(false)
    }
  }

  const campoValor = (rotulo: string, placeholder = '0') => <View>
    <Text style={st.rotulo}>{rotulo}</Text>
    <View style={st.campoValor}>
      <Text style={st.campoValorPrefixo}>R$</Text>
      <TextInput accessibilityLabel={rotulo} style={st.campoValorInput} value={valorTexto} onChangeText={setValorTexto} keyboardType="decimal-pad" placeholder={placeholder} placeholderTextColor={colors.muted} selectTextOnFocus autoFocus={Platform.OS === 'web'} />
    </View>
  </View>

  const linhaTotais = <View style={st.totais}>
    <View style={st.totalItem}><Text style={st.totalRotulo}>Investido</Text><Text style={st.totalValor}>{moeda(investido)}</Text></View>
    <View style={st.totalItem}><Text style={st.totalRotulo}>Cashout</Text><Text style={st.totalValor}>{moeda(cashouts)}</Text></View>
    <View style={st.totalItem}><Text style={st.totalRotulo}>Resultado</Text><Text style={[st.totalValor, { color: corResultado(resultado) }]}>{moeda(resultado)}</Text></View>
  </View>

  // ---------- Detalhes ----------
  const renderDetalhes = () => {
    const movimentos = [
      ...lancamentos.map((item) => ({
        id: item.id,
        quando: new Date((Number(item.ordem) || 0) * 1000),
        rotulo: jogo.descricoes?.[item.id] || 'Entrada',
        sub: [item.cartao_nome, Number(item.taxa) > 0 ? `taxa R$ ${formatarValor(Number(item.taxa))}` : ''].filter(Boolean).join(' · '),
        valor: -((Number(item.valor) || 0) + (Number(item.taxa) || 0))
      })),
      ...(jogo.cashouts || []).map((item) => ({
        id: item.id,
        quando: new Date(item.criado_em),
        rotulo: item.tipo === 'parcial' ? 'Cashout parcial' : item.tipo === 'itm' ? 'Prêmio (ITM)' : 'Cashout final',
        sub: '',
        valor: item.valor
      }))
    ].sort((a, b) => a.quando.getTime() - b.quando.getTime())
    return <View style={{ gap: 12 }}>
      <View style={st.status}>
        <View style={[st.led, finalizado ? st.ledApagado : st.ledAceso]} />
        <Text style={st.statusTexto}>{finalizado
          ? `Finalizado${torneio ? (jogo.itm ? ' · ITM' : ' · sem ITM') : ''} às ${horaDe(new Date(jogo.finalizado_em as string))}`
          : 'Em andamento'}</Text>
      </View>
      {linhaTotais}
      <Text style={st.rotulo}>Movimentações</Text>
      <View style={{ gap: 6 }}>
        {movimentos.map((mov) => <View key={mov.id} style={st.movimento}>
          <Text style={st.movimentoHora}>{Number.isNaN(mov.quando.getTime()) || mov.quando.getTime() === 0 ? '—' : horaDe(mov.quando)}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={st.movimentoRotulo}>{mov.rotulo}</Text>
            {mov.sub !== '' && <Text numberOfLines={1} style={st.movimentoSub}>{mov.sub}</Text>}
          </View>
          <Text style={[st.movimentoValor, { color: mov.valor >= 0 ? '#15803D' : colors.text }]}>{mov.valor >= 0 ? `+ ${moeda(mov.valor)}` : moeda(mov.valor)}</Text>
        </View>)}
        {movimentos.length === 0 && <Text style={st.ajuda}>Nenhuma movimentação ainda.</Text>}
      </View>
      {!finalizado && <View style={st.botoesLinha}>
        {!torneio && <TouchableOpacity accessibilityRole="button" style={st.botaoSecundario} onPress={() => onTrocarModo('parcial')}><Text style={st.botaoSecundarioTexto}>Cashout parcial</Text></TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" style={st.botaoPrimario} onPress={() => onTrocarModo('finalizar')}><Text style={st.botaoPrimarioTexto}>Finalizar</Text></TouchableOpacity>
      </View>}
    </View>
  }

  // ---------- Cashout parcial (cash) ----------
  const renderParcial = () => <View style={{ gap: 12 }}>
    <Text style={st.rotulo}>{`Histórico · ${moeda(totalParciais)}`}</Text>
    <View style={{ gap: 6 }}>
      {parciais.map((item) => <View key={item.id} style={st.movimento}>
        <Text style={st.movimentoHora}>{horaDe(new Date(item.criado_em))}</Text>
        <Text style={[st.movimentoRotulo, { flex: 1 }]}>Cashout parcial</Text>
        <Text style={[st.movimentoValor, { color: '#15803D' }]}>{`+ ${moeda(item.valor)}`}</Text>
      </View>)}
      {parciais.length === 0 && <Text style={st.ajuda}>Nenhum cashout parcial ainda.</Text>}
    </View>
    {campoValor('Valor do cashout parcial')}
    <View style={st.botoesLinha}>
      {[100, 500, 1000].map((incremento) => <TouchableOpacity key={incremento} accessibilityRole="button" accessibilityLabel={`Somar ${incremento} reais`} style={st.botaoIncremento} onPress={() => setValorTexto(String(arredondar(valor + incremento)).replace('.', ','))}>
        <Text style={st.botaoIncrementoTexto}>{`+${formatarValor(incremento)}`}</Text>
      </TouchableOpacity>)}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Zerar valor" style={st.botaoZerar} onPress={() => setValorTexto('')}>
        <Ionicons name="refresh" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
    <TouchableOpacity accessibilityRole="button" disabled={valor <= 0 || salvando} style={[st.botaoPrimario, (valor <= 0 || salvando) && st.desativado]} onPress={() => void executar(() => onAdicionarCashoutParcial(valor))}>
      {salvando ? <ActivityIndicator color="#fff" /> : <Text style={st.botaoPrimarioTexto}>Adicionar cashout parcial</Text>}
    </TouchableOpacity>
  </View>

  // ---------- Finalizar ----------
  const renderFinalizar = () => {
    if (torneio) return <View style={{ gap: 12 }}>
      <Text style={st.rotulo}>Ficou no ITM?</Text>
      <View style={st.botoesLinha}>
        {([true, false] as const).map((opcao) => {
          const ativo = itm === opcao
          return <TouchableOpacity key={String(opcao)} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[st.opcaoItm, ativo && st.opcaoItmAtiva]} disabled={salvando} onPress={() => {
            setItm(opcao)
            setValorTexto('')
            // Sem ITM: encerra o torneio na hora, com cashout zero.
            if (!opcao) void executar(() => onFinalizar({ itm: false, valor: 0 }))
          }}>
            <Ionicons name={opcao ? 'trophy' : 'close-circle-outline'} size={20} color={ativo ? '#fff' : colors.primary} />
            <Text style={[st.opcaoItmTexto, ativo && { color: '#fff' }]}>{opcao ? 'Sim, ITM' : 'Não'}</Text>
          </TouchableOpacity>
        })}
      </View>
      {itm === true && campoValor('Valor do prêmio')}
      {itm === false && salvando && <ActivityIndicator color={colors.primary} />}
      {itm === true && <TouchableOpacity accessibilityRole="button" disabled={salvando || valor <= 0} style={[st.botaoPrimario, (salvando || valor <= 0) && st.desativado]} onPress={() => void executar(() => onFinalizar({ itm: true, valor }))}>
        {salvando ? <ActivityIndicator color="#fff" /> : <Text style={st.botaoPrimarioTexto}>Finalizar torneio</Text>}
      </TouchableOpacity>}
    </View>

    return <View style={{ gap: 12 }}>
      {campoValor('Cashout final', '0')}
      <View style={st.resumo}>
        <Text style={st.resumoLinha}>{`Cashouts parciais: ${moeda(totalParciais)}`}</Text>
        <Text style={st.resumoLinha}>{`Cashout final: ${moeda(valor)}`}</Text>
        <Text style={st.resumoTotal}>{`Cashout total: ${moeda(totalParciais + valor)}`}</Text>
        <Text style={[st.resumoLinha, { color: corResultado(totalParciais + valor - investido) }]}>{`Resultado: ${moeda(totalParciais + valor - investido)}`}</Text>
      </View>
      <TouchableOpacity accessibilityRole="button" disabled={salvando} style={[st.botaoPrimario, salvando && st.desativado]} onPress={() => void executar(() => onFinalizar({ valor }))}>
        {salvando ? <ActivityIndicator color="#fff" /> : <Text style={st.botaoPrimarioTexto}>OK, finalizar cash</Text>}
      </TouchableOpacity>
    </View>
  }

  const subtitulo = modo === 'parcial' ? 'Cashout parcial' : modo === 'finalizar' ? 'Finalizar jogo' : 'Detalhes do jogo'
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onFechar}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fundo}>
      <View style={st.card}>
        <View style={st.cabecalho}>
          {modo !== 'detalhes' && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver detalhes do jogo" onPress={() => onTrocarModo('detalhes')} style={st.voltar}><Ionicons name="chevron-back" size={20} color={colors.primary} /></TouchableOpacity>}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={st.titulo}>{titulo}</Text>
            <Text style={st.sub}>{subtitulo}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={onFechar}><Ionicons name="close" size={22} color={colors.muted} /></TouchableOpacity>
        </View>
        <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
          {modo === 'detalhes' ? renderDetalhes() : modo === 'parcial' ? renderParcial() : renderFinalizar()}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>
}

const st = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(23,63,53,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  card: { width: '100%', maxWidth: 440, maxHeight: '90%', backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 14 },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  voltar: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontSize: 17, fontWeight: '900', color: colors.text },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  rotulo: { fontSize: 12, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  ajuda: { fontSize: 12, color: colors.textSecondary },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusTexto: { fontSize: 13, fontWeight: '700', color: colors.text },
  led: { width: 10, height: 10, borderRadius: 5 },
  ledAceso: { backgroundColor: '#22C55E', shadowColor: '#22C55E', shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  ledApagado: { backgroundColor: '#CBD5E1' },
  totais: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.background },
  totalItem: { flex: 1, minWidth: 0, gap: 2 },
  totalRotulo: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  totalValor: { fontSize: 15, fontWeight: '900', color: colors.text },
  movimento: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  movimentoHora: { width: 42, fontSize: 12, fontWeight: '800', color: colors.textSecondary },
  movimentoRotulo: { fontSize: 14, fontWeight: '800', color: colors.text },
  movimentoSub: { fontSize: 12, color: colors.textSecondary },
  movimentoValor: { fontSize: 14, fontWeight: '900' },
  campoValor: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 14, marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFBEB' },
  campoValorPrefixo: { fontSize: 18, fontWeight: '800', color: colors.textSecondary },
  campoValorInput: { flex: 1, minWidth: 0, fontSize: 26, fontWeight: '900', color: colors.text, paddingVertical: 6 },
  botoesLinha: { flexDirection: 'row', gap: 8 },
  botaoPrimario: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary, paddingHorizontal: 14 },
  botaoPrimarioTexto: { fontSize: 15, fontWeight: '900', color: '#fff' },
  botaoSecundario: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14 },
  botaoSecundarioTexto: { fontSize: 15, fontWeight: '800', color: colors.primary },
  desativado: { opacity: 0.4 },
  botaoIncremento: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EEF5F1', borderWidth: 1, borderColor: '#CFE3D8' },
  botaoIncrementoTexto: { fontSize: 16, fontWeight: '900', color: colors.primary },
  botaoZerar: { width: 46, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  opcaoItm: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  opcaoItmAtiva: { backgroundColor: colors.primary, borderColor: colors.primary },
  opcaoItmTexto: { fontSize: 15, fontWeight: '900', color: colors.text },
  resumo: { padding: 12, borderRadius: 12, backgroundColor: colors.background, gap: 3 },
  resumoLinha: { fontSize: 14, color: colors.text },
  resumoTotal: { fontSize: 16, fontWeight: '900', color: colors.text, marginTop: 2 }
})
