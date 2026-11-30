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

function formatarData(valor: any) {
  if (!valor) return '—'
  const texto = String(valor)
  const correspondencia = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/)
  if (correspondencia) return `${correspondencia[3]}/${correspondencia[2]}/${correspondencia[1]}${correspondencia[4] ? ` ${correspondencia[4]}` : ''}`
  return texto
}

function exibirCampo(campo: CampoTorneio, valor: any) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (campo.tipo === 'dec') return valorMoeda(valor)
  if (campo.tipo === 'dt') return formatarData(valor)
  if (campo.tipo === 'int') return Number(valor).toLocaleString('pt-BR')
  return String(valor)
}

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

  const camposVisiveis = camposDetalhe.map((campo) => ({ ...campo, valor: torneio[campo.chave] }))
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Text style={styles.title}>{torneio.nome}</Text>
    <Text style={styles.subtitle}>Registro publicado no banco de torneios.</Text>

    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Resumo</Text>
      <View style={[styles.summaryGrid, desktop && styles.summaryGridDesktop]}>
        <ResumoItem label="Clube" value={torneio.clube_nome} color={torneio.clube_cor} />
        <ResumoItem label="Data" value={dataFormatada} />
        <ResumoItem label="Início" value={String(torneio.hora_inicio || '—').slice(0, 5)} />
        <ResumoItem label="Late até" value={String(torneio.hora_late || '—').slice(0, 5)} />
        <ResumoItem label="Garantido" value={valorMoeda(torneio.garantido)} />
        <ResumoItem label="Buy-in + addon" value={valorMoeda(torneio.buyin_total)} />
      </View>
    </View>

    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Detalhes</Text>
      <View style={[styles.detailGrid, desktop && styles.detailGridDesktop]}>
        {camposVisiveis.map((campo) => <View key={campo.chave} style={styles.detailItem}>
          <Text style={styles.detailLabel}>{campo.rotulo}</Text>
          {campo.chave === 'url_origem' && campo.valor
            ? <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL(String(campo.valor))}><Text style={styles.link}>Abrir página</Text></TouchableOpacity>
            : <Text selectable style={[styles.detailValue, campo.tipo === 'area' && styles.multilineValue]}>{exibirCampo(campo, campo.valor)}</Text>}
        </View>)}
      </View>
    </View>
  </ScrollView>
}

function ResumoItem({ label, value, color }: { label: string; value: string; color?: string }) {
  return <View style={styles.summaryItem}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={[styles.summaryValue, color ? { color } : null]}>{value}</Text>
  </View>
}

const styles = {
  screen: { flex: 1, backgroundColor: colors.background } as const,
  content: { width: '100%', maxWidth: 1100, alignSelf: 'center', padding: 18, paddingBottom: 36, gap: 8 } as const,
  center: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.background } as const,
  title: { color: colors.text, fontSize: 23, lineHeight: 29, fontWeight: '800' as const },
  subtitle: { color: colors.muted, fontSize: 13, marginBottom: 8 },
  section: { gap: 12, marginTop: 12, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface },
  sectionTitle: { margin: 0, color: colors.text, fontSize: 18, fontWeight: '800' as const },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } as const,
  summaryGridDesktop: { gap: 12 } as const,
  summaryItem: { flexGrow: 1, flexBasis: '30%', minWidth: 140, padding: 12, borderRadius: 9, backgroundColor: colors.background } as const,
  summaryValue: { marginTop: 4, color: '#000', fontSize: 15, fontWeight: '700' as const },
  detailGrid: { gap: 12 } as const,
  detailGridDesktop: { flexDirection: 'row', flexWrap: 'wrap' } as const,
  detailItem: { flexGrow: 1, flexBasis: '30%', minWidth: 230, paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  detailLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' as const },
  detailValue: { marginTop: 4, color: colors.text, fontSize: 14, lineHeight: 20 },
  multilineValue: { minHeight: 24 },
  link: { marginTop: 4, color: colors.primary, fontSize: 14, fontWeight: '700' as const, textDecorationLine: 'underline' as const },
  muted: { color: colors.muted, fontSize: 13 },
  error: { maxWidth: 520, color: '#B42318', fontSize: 14, textAlign: 'center' as const },
  retryButton: { marginTop: 4, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
  retryText: { color: '#fff', fontSize: 13, fontWeight: '700' as const }
}
