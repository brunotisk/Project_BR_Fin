import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { supabase } from '../services/supabase'
import { databaseProvider } from '../services/databaseProvider'
import { useLayoutMode } from '../services/LayoutModeProvider'
import { colors } from '../theme'
import type { RootStackParamList } from '../navigation/AppNavigator'

type Props = NativeStackScreenProps<RootStackParamList, 'DetalheTorneio'>
type CampoTorneio = { chave: string; rotulo: string; tipo: 'text' | 'dt' | 'dec' | 'int' | 'area' }

const camposDetalhe: CampoTorneio[] = [
  { chave: 'fim_inscricao', rotulo: 'Fim da inscrição', tipo: 'dt' },
  { chave: 'buyin_valor', rotulo: 'Buy-in (R$)', tipo: 'dec' },
  { chave: 'buyin_pontos', rotulo: 'Buy-in em pontos', tipo: 'int' },
  { chave: 'serie', rotulo: 'Série', tipo: 'text' },
  { chave: 'flight', rotulo: 'Flight', tipo: 'text' },
  { chave: 'formato', rotulo: 'Formato', tipo: 'text' },
  { chave: 'nivel_late_reg', rotulo: 'Late reg. até o nível', tipo: 'int' },
  { chave: 'duracao_nivel_min', rotulo: 'Nível (min)', tipo: 'int' },
  { chave: 'duracao_nivel_txt', rotulo: 'Nível (texto)', tipo: 'text' },
  { chave: 'buyin_fichas', rotulo: 'Buy-in: fichas', tipo: 'int' },
  { chave: 'buyin_promo_valor', rotulo: 'Buy-in promo (R$)', tipo: 'dec' },
  { chave: 'rebuy_valor', rotulo: 'Rebuy (R$)', tipo: 'dec' },
  { chave: 'rebuy_fichas', rotulo: 'Rebuy: fichas', tipo: 'int' },
  { chave: 'rebuy_promo_valor', rotulo: 'Rebuy promo (R$)', tipo: 'dec' },
  { chave: 'addon_valor', rotulo: 'Add-on (R$)', tipo: 'dec' },
  { chave: 'addon_fichas', rotulo: 'Add-on: fichas', tipo: 'int' },
  { chave: 'taxa_valor', rotulo: 'Taxa (R$)', tipo: 'dec' },
  { chave: 'taxa_fichas', rotulo: 'Taxa: fichas', tipo: 'int' },
  { chave: 'bonus_rd_fichas', rotulo: 'Bônus RD: fichas', tipo: 'int' },
  { chave: 'time_chip_fichas', rotulo: 'Time chip: fichas', tipo: 'int' },
  { chave: 'bonus_chip_valor', rotulo: 'Bônus chip (R$)', tipo: 'dec' },
  { chave: 'bonus_chip_fichas', rotulo: 'Bônus chip: fichas', tipo: 'int' },
  { chave: 'bonus_chip_beneficio', rotulo: 'Benefícios do bônus chip', tipo: 'area' },
  { chave: 'rabbit', rotulo: 'Rabbit', tipo: 'text' },
  { chave: 'nivel_ultimo_rebuy', rotulo: 'Último nível de rebuy', tipo: 'int' },
  { chave: 'url_origem', rotulo: 'Link de origem', tipo: 'text' },
  { chave: 'observacoes', rotulo: 'Observações', tipo: 'area' }
]

const relacaoUnica = (value: any) => Array.isArray(value) ? value[0] : value
const valorMoeda = (value: any) => value === null || value === undefined || value === ''
  ? '—'
  : Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function TorneioDetalheScreen({ route }: Props) {
  const { modo } = useLayoutMode()
  const desktop = modo === 'desktop'
  const { torneioId } = route.params
  const [torneio, setTorneio] = useState<Record<string, any> | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [tentativa, setTentativa] = useState(0)

  const carregar = useCallback(async () => {
    if (databaseProvider !== 'nhost') throw new Error('Os detalhes dos torneios estão disponíveis no banco NHOST_FIN.')
    const { data, error } = await (supabase as any)
      .from('torneio_resumo')
      .select('*, poker_clubes(nome, cor), torneio_detalhe(*)')
      .eq('id', torneioId)
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error('Torneio não encontrado.')
    const clube = relacaoUnica(data.poker_clubes)
    const detalhe = relacaoUnica(data.torneio_detalhe) || {}
    setTorneio({
      ...data,
      ...detalhe,
      clube_nome: clube?.nome || '—',
      clube_cor: clube?.cor || colors.primary,
      buyin_total: data.buyin_total ?? ((Number(detalhe.buyin_valor) || 0) + (Number(detalhe.addon_valor) || 0) || null)
    })
  }, [torneioId])

  useEffect(() => {
    let ativa = true
    setCarregando(true)
    setErro('')
    carregar().catch((error: any) => {
      if (ativa) setErro(error?.message || 'Não foi possível carregar os detalhes do torneio.')
    }).finally(() => {
      if (ativa) setCarregando(false)
    })
    return () => { ativa = false }
  }, [carregar, tentativa])

  const dataFormatada = useMemo(() => {
    if (!torneio?.data) return '—'
    const [ano, mes, dia] = String(torneio.data).slice(0, 10).split('-')
    return dia && mes && ano ? `${dia}/${mes}/${ano}` : String(torneio.data)
  }, [torneio?.data])

  if (carregando) return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /><Text style={styles.muted}>Carregando detalhes do torneio…</Text></View>
  if (erro || !torneio) return <View style={styles.center}><Ionicons name="alert-circle-outline" size={30} color="#B42318" /><Text style={styles.error}>{erro || 'Torneio não encontrado.'}</Text><TouchableOpacity onPress={() => setTentativa((valor) => valor + 1)} style={styles.retryButton}><Text style={styles.retryText}>Tentar novamente</Text></TouchableOpacity></View>

  const camposPreenchidos = camposDetalhe
    .map((campo) => ({ ...campo, valor: torneio[campo.chave] }))
    .filter((campo) => campo.valor !== null && campo.valor !== undefined && campo.valor !== '')
  const linhasDetalhe = montarLinhasDetalhe(torneio)
  const camposLongos = camposPreenchidos.filter((campo) => campo.tipo === 'area')
  const cor = /^#[\da-fA-F]{6}$/.test(String(torneio.clube_cor)) ? String(torneio.clube_cor) : colors.primary
  const corTexto = corClara(cor) ? '#1F2622' : '#FFFFFF'
  const corSuave = corClara(cor) ? 'rgba(31, 38, 34, 0.7)' : 'rgba(255, 255, 255, 0.8)'

  return <ScrollView style={styles.screen} contentContainerStyle={[styles.content, desktop && styles.contentDesktop]}>
    <View style={styles.hero}>
      <View style={[styles.heroLate, desktop && styles.heroLateDesktop, { backgroundColor: cor }]}>
        <Text style={[styles.heroLateTag, { color: corSuave }]}>LATE</Text>
        <Text style={[styles.heroLateValue, desktop && styles.heroLateValueDesktop, { color: corTexto }]}>{horaCurta(torneio.hora_late)}</Text>
        <Text style={[styles.heroStart, { color: corSuave }]}>Início {horaCurta(torneio.hora_inicio)}</Text>
      </View>
      <View style={styles.heroMain}>
        <Text style={[styles.title, desktop && styles.titleDesktop]}>{torneio.nome}</Text>
        <View style={styles.heroMeta}>
          <View style={[styles.clubChip, { backgroundColor: cor }]}><Text numberOfLines={1} style={[styles.clubChipText, { color: corTexto }]}>{torneio.clube_nome}</Text></View>
          <View style={styles.dateChip}><Ionicons name="calendar-outline" size={12} color={colors.muted} /><Text style={styles.dateChipText}>{dataFormatada}</Text></View>
        </View>
      </View>
    </View>

    <View style={styles.statsRow}>
      <View style={[styles.statBox, styles.statBoxStrong]}>
        <Text style={styles.statLabel}>Garantido</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.statValueStrong}>{valorMoedaSemCentavos(torneio.garantido)}</Text>
      </View>
      <View style={styles.statBox}>
        <Text style={styles.statLabel}>Buy-in + Add-on</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.statValue}>{valorMoeda(torneio.buyin_total)}</Text>
      </View>
    </View>

    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Detalhes</Text>
      <View style={[styles.detailList, desktop && styles.detailListDesktop]}>
        {linhasDetalhe.map((linha) => <View key={linha.rotulo} style={[styles.detailRow, desktop && styles.detailRowDesktop]}>
          <Text style={styles.detailLabel}>{linha.rotulo}{linha.fichas ? <Text style={styles.detailChips}> ({linha.fichas} fichas)</Text> : null}</Text>
          {linha.link
            ? <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL(linha.link!)} style={styles.linkButton}><Text style={styles.link}>Abrir página</Text><Ionicons name="open-outline" size={13} color={colors.primary} /></TouchableOpacity>
            : <Text selectable style={styles.detailValue}>{linha.valor}</Text>}
        </View>)}
      </View>
    </View>

    {camposLongos.map((campo) => <View key={campo.chave} style={styles.section}>
      <Text style={styles.sectionTitle}>{campo.rotulo}</Text>
      <Text selectable style={styles.longText}>{String(campo.valor)}</Text>
    </View>)}
  </ScrollView>
}

const preenchido = (valor: any) => valor !== null && valor !== undefined && valor !== ''
const fichas = (valor: any) => preenchido(valor) && Number(valor) ? Number(valor).toLocaleString('pt-BR') : ''

type LinhaDetalhe = { rotulo: string; valor: string; fichas?: string; link?: string }

function montarLinhasDetalhe(torneio: Record<string, any>): LinhaDetalhe[] {
  const nivel = preenchido(torneio.duracao_nivel_txt) ? String(torneio.duracao_nivel_txt) : preenchido(torneio.duracao_nivel_min) ? `${torneio.duracao_nivel_min} min` : '—'
  const linhas: LinhaDetalhe[] = [
    // No lugar do antigo "Fim da inscrição": o buy-in promocional, só quando existir.
    ...(preenchido(torneio.buyin_promo_valor) ? [{ rotulo: 'Buy-in promo', valor: valorMoeda(torneio.buyin_promo_valor) }] : []),
    { rotulo: 'Nível', valor: nivel },
    { rotulo: 'Buy-in', valor: valorMoeda(torneio.buyin_valor), fichas: fichas(torneio.buyin_fichas) },
    { rotulo: 'Rebuy', valor: valorMoeda(torneio.rebuy_valor), fichas: fichas(torneio.rebuy_fichas) },
    { rotulo: 'Add-on', valor: valorMoeda(torneio.addon_valor), fichas: fichas(torneio.addon_fichas) },
    { rotulo: 'Bônus chip', valor: valorMoeda(torneio.bonus_chip_valor), fichas: fichas(torneio.bonus_chip_fichas) },
    { rotulo: 'DoubleLate', valor: valorMoeda(torneio.double_late_valor), fichas: fichas(torneio.double_late_fichas) },
    { rotulo: 'KO', valor: valorMoeda(torneio.ko_valor), fichas: fichas(torneio.ko_fichas) }
  ]
  if (preenchido(torneio.url_origem)) linhas.push({ rotulo: 'Link de origem', valor: '', link: String(torneio.url_origem) })
  return linhas
}

// Valor sem ",00" quando for inteiro (ex.: R$ 50.000 em vez de R$ 50.000,00).
function valorMoedaSemCentavos(valor: any) {
  const numero = Number(valor)
  if (valor === null || valor === undefined || valor === '' || !Number.isFinite(numero)) return valorMoeda(valor)
  return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(numero) ? 0 : 2, maximumFractionDigits: 2 })
}

function horaCurta(valor: any) {
  return valor ? String(valor).slice(0, 5) : '—'
}

function corClara(cor: string) {
  const hex = cor.replace('#', '')
  if (!/^[\da-fA-F]{6}$/.test(hex)) return false
  const canal = (inicio: number) => parseInt(hex.slice(inicio, inicio + 2), 16) / 255
  return 0.299 * canal(0) + 0.587 * canal(2) + 0.114 * canal(4) > 0.6
}

const styles = {
  screen: { flex: 1, backgroundColor: colors.background } as const,
  content: { width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 12, paddingBottom: 36, gap: 10 } as const,
  contentDesktop: { padding: 20, gap: 12 } as const,
  center: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background } as const,
  hero: { flexDirection: 'row', alignItems: 'stretch', borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface, overflow: 'hidden' } as const,
  heroLate: { width: 88, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 14, paddingHorizontal: 4 } as const,
  heroLateDesktop: { width: 120 } as const,
  heroLateTag: { fontSize: 9, fontWeight: '800' as const, letterSpacing: 1.2 },
  heroLateValue: { fontSize: 24, fontWeight: '800' as const },
  heroLateValueDesktop: { fontSize: 32 } as const,
  heroStart: { fontSize: 11, fontWeight: '700' as const },
  heroMain: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 8, padding: 14 } as const,
  title: { color: colors.text, fontSize: 18, lineHeight: 23, fontWeight: '800' as const },
  titleDesktop: { fontSize: 24, lineHeight: 30 } as const,
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 } as const,
  clubChip: { maxWidth: 200, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20 } as const,
  clubChipText: { fontSize: 11, fontWeight: '800' as const, letterSpacing: 0.3 },
  dateChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: colors.background } as const,
  dateChipText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' as const },
  statsRow: { flexDirection: 'row', gap: 10 } as const,
  statBox: { flex: 1, minWidth: 0, gap: 3, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#FAF8F1' } as const,
  statBoxStrong: { backgroundColor: colors.surface } as const,
  statLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  statValueStrong: { color: colors.primary, fontSize: 22, fontWeight: '800' as const },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '800' as const },
  section: { gap: 8, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface } as const,
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '800' as const },
  detailList: { gap: 0 } as const,
  detailListDesktop: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 } as const,
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border } as const,
  detailRowDesktop: { width: '47%' } as const,
  detailLabel: { flexShrink: 1, color: colors.muted, fontSize: 12, fontWeight: '600' as const },
  detailChips: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' as const },
  detailValue: { flexShrink: 1, color: colors.text, fontSize: 13, fontWeight: '700' as const, textAlign: 'right' as const },
  longText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 4 } as const,
  link: { color: colors.primary, fontSize: 13, fontWeight: '700' as const },
  muted: { color: colors.muted, fontSize: 13 },
  error: { maxWidth: 520, color: '#B42318', fontSize: 14, textAlign: 'center' as const },
  retryButton: { marginTop: 4, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
  retryText: { color: '#fff', fontSize: 13, fontWeight: '700' as const }
}
