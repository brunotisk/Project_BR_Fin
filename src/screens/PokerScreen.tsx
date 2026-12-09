import { useCallback, useMemo, useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import {
  KeyboardAvoidingView,
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../services/supabase'
import { colors } from '../theme'
import { formatCurrency } from '../utils/formatCurrency'
import { notify } from '../utils/notify'
import { hojeISO } from '../utils/datas'
import { useLayoutMode } from '../services/LayoutModeProvider'
import {
  carregarLocaisPoker,
  carregarConfiguracoesLocaisPoker,
  sincronizarConfiguracoesLocaisPoker,
  carregarTaxaPadraoPoker,
  carregarFormatoNegativoPoker,
  salvarSessaoPokerAtiva,
  SessaoPoker,
  CashoutsPokerMap,
  LANCAMENTOS_POKER_INICIAIS,
  obterTotalCashoutSessao,
  obterCashoutPokerSessao,
  carregarMetadadosContagemFotosPoker,
  carregarFotosPoker,
  carregarUrlOriginalFotoPoker,
  adicionarFotoPoker,
  excluirFotoPoker
} from '../services/planilhasService'
import type { FormatoNegativoPoker, LocalPokerConfig, FotoPoker, MetadadoContagemFotoPoker, SessaoPokerAtiva, JogoSessaoPokerAtiva } from '../services/planilhasService'
import { CartaoCredito, LancamentoPoker } from '../types'
import { PloCalculator } from '../components/PloCalculator'
import { PokerLearn } from '../components/PokerLearn'
import { PokerAgenda, consumirRetornoDaAgenda } from '../components/PokerAgenda'
import { Toggle } from '../components/Toggle'
import { PokerSessaoWizard, rotuloVarianteCash } from '../components/PokerSessaoWizard'
import type { ContextoWizardSessao, ResultadoWizardSessao } from '../components/PokerSessaoWizard'
import { PokerJogoSessaoModal, totaisJogoSessao } from '../components/PokerJogoSessaoModal'
import type { ModoJogoSessao } from '../components/PokerJogoSessaoModal'
import {
  carregarHierarquiaPoker,
  criarJogoPoker,
  criarSessaoClubePoker,
  derivarFormatoAntigo,
  editarMovimentosPoker,
  encerrarSessaoClubePoker,
  excluirJogoPoker,
  excluirSessaoClubePoker,
  finalizarJogoPoker,
  inserirMovimentoPoker,
  jogoParaVisao,
  lancamentosDoJogoDB,
  reentradaTorneio,
  sessaoParaVisao,
  totaisSessaoDB
} from '../services/pokerSessoesService'
import type { SessaoClubePokerDB } from '../services/pokerSessoesService'

const MESES_ABREVIADOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const formatValorKpi = (value: number) => {
  const arredondado = Math.round((Number(value) || 0) * 100) / 100
  const temCentavos = !Number.isInteger(arredondado)
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: temCentavos ? 2 : 0, maximumFractionDigits: 2 }).format(arredondado)
}
const formatarResultadoPoker = (value: number, formatoNegativo: FormatoNegativoPoker, inteiro = false) => {
  const absoluto = Math.abs(Number(value) || 0)
  const numero = inteiro
    ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(absoluto)
    : formatValorKpi(absoluto)
  const valor = `R$ ${numero}`
  if (value >= 0) return valor
  return formatoNegativo === 'parenteses' ? `(${valor})` : `- ${valor}`
}
const LOGOS_CLUBES: Record<string, number> = {
  h2: require('../../assets/logo-h2.png'),
  montecarlo: require('../../assets/logo-montecarlo.png')
}
const MES_NUMERO: Record<string, number> = { jan: 1, janeiro: 1, fev: 2, fevereiro: 2, mar: 3, março: 3, abr: 4, abril: 4, mai: 5, maio: 5, jun: 6, junho: 6, jul: 7, julho: 7, ago: 8, agosto: 8, set: 9, setembro: 9, out: 10, outubro: 10, nov: 11, novembro: 11, dez: 12, dezembro: 12 }

function chaveMesSessao(data: string, mesFatura = '') {
  const valor = data.trim().toLowerCase()
  const iso = valor.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}`
  const match = valor.match(/^(\d{1,2})[\/-]([a-zç]+|\d{1,2})(?:[\/-](\d{2,4}))?$/i)
  if (!match) return normalizarMesBase(mesFatura) || mesBaseHojeKey()
  const mes = /^\d+$/.test(match[2]) ? Number(match[2]) : MES_NUMERO[match[2]] || 0
  if (!mes || mes > 12) return normalizarMesBase(mesFatura) || mesBaseHojeKey()
  const base = normalizarMesBase(mesFatura)
  const anoBase = Number(base?.slice(0, 4) || hojeISO().slice(0, 4))
  const mesBaseNumero = Number(base?.slice(5, 7) || mes)
  const ano = match[3]
    ? Number(match[3].length === 2 ? `20${match[3]}` : match[3])
    : anoBase - (mes > mesBaseNumero ? 1 : 0)
  return `${ano}-${String(mes).padStart(2, '0')}`
}

function dataSessaoCanonica(data: string, mesFatura = '') {
  const valor = data.trim().toLowerCase()
  const iso = valor.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const match = valor.match(/^(\d{1,2})[\/-]([a-zç]+|\d{1,2})(?:[\/-](\d{2,4}))?$/i)
  if (!match) return valor
  const mesKey = chaveMesSessao(data, mesFatura)
  const ano = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : Number(mesKey.slice(0, 4))
  const mes = /^\d+$/.test(match[2]) ? Number(match[2]) : MES_NUMERO[match[2]] || 0
  return mes ? `${ano}-${String(mes).padStart(2, '0')}-${match[1].padStart(2, '0')}` : valor
}

function dataPokerOrdenacao(data: string, mesFatura = '') {
  const canonica = dataSessaoCanonica(data, mesFatura)
  const iso = canonica.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return iso ? Number(`${iso[1]}${iso[2]}${iso[3]}`) : 0
}

function dataSessaoOrdenacao(data: string, mesBase: string) {
  return dataPokerOrdenacao(data, mesBase)
}

function compararLancamentosRecentes(a: LancamentoPoker, b: LancamentoPoker) {
  const porData = dataPokerOrdenacao(b.data_cartao, b.mes_base) - dataPokerOrdenacao(a.data_cartao, a.mes_base)
  if (porData) return porData
  const porOrdem = (Number(b.ordem) || 0) - (Number(a.ordem) || 0)
  return porOrdem || String(b.criado_em || b.id).localeCompare(String(a.criado_em || a.id))
}

function dataPokerHoje() {
  const [ano, mes, dia] = hojeISO().split('-').map(Number)
  return `${dia}/${MESES_ABREVIADOS[mes - 1]}/${ano}`
}

function chaveMesDaDataCartao(data: string, mesBase: string) {
  return chaveMesSessao(data, mesBase)
}

function deslocarMes(valor: string, deslocamento: number) {
  const [ano, mes] = valor.split('-').map(Number)
  const indice = ano * 12 + mes - 1 + deslocamento
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`
}

function dataCartaoSelecionada(dia: number, mesKey: string) {
  const [, mes] = mesKey.split('-').map(Number)
  const ano = Number(mesKey.slice(0, 4))
  return `${dia}/${MESES_ABREVIADOS[mes - 1]}/${ano}`
}

function formatarDataPoker(data: string | null | undefined, mesBase?: string) {
  if (!data) return ''
  const valor = data.trim().toLowerCase()
  const iso = valor.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[3].padStart(2, '0')}/${MESES_ABREVIADOS[Number(iso[2]) - 1]}/${iso[1]}`

  const match = valor.match(/^(\d{1,2})[\/-]([a-zç]+|\d{1,2})(?:[\/-](\d{2,4}))?$/i)
  if (!match) return data
  const dia = Number(match[1])
  const mes = /^\d+$/.test(match[2]) ? Number(match[2]) : MES_NUMERO[match[2]]
  if (!mes || mes < 1 || mes > 12) return data
  const mesSessao = chaveMesSessao(data, mesBase || '')
  const ano = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : Number(mesSessao.slice(0, 4))
  return `${String(dia).padStart(2, '0')}/${MESES_ABREVIADOS[mes - 1]}/${ano}`
}

function formatarDataPokerCurta(data: string | null | undefined, mesBase?: string) {
  return formatarDataPoker(data, mesBase).replace(/\/(\d{4})$/, (_match, ano: string) => `/${ano.slice(-2)}`)
}

function nomeLocalCanonico(nome: string, configuracoes: LocalPokerConfig[]) {
  return configuracoes.find((config) => config.nome.toLowerCase() === nome.toLowerCase() || config.aliases?.some((alias) => alias.toLowerCase() === nome.toLowerCase()))?.nome || nome
}

function ordenarLocaisPorCadastro(nomes: string[], configuracoes: LocalPokerConfig[]) {
  const unicos = Array.from(new Set(nomes.filter(Boolean)))
  return unicos.sort((a, b) => {
    const configA = configuracoes.find((config) => config.nome.toLowerCase() === a.toLowerCase())
    const configB = configuracoes.find((config) => config.nome.toLowerCase() === b.toLowerCase())
    return (configA?.ordem_exibicao ?? Number.MAX_SAFE_INTEGER) - (configB?.ordem_exibicao ?? Number.MAX_SAFE_INTEGER)
  })
}

function mesBaseHojeKey() {
  return hojeISO().slice(0, 7)
}

function proximoMesBaseKey() {
  const [ano, mes] = hojeISO().slice(0, 7).split('-').map(Number)
  const indice = ano * 12 + mes
  const anoSeguinte = Math.floor(indice / 12)
  const mesSeguinte = (indice % 12) + 1
  return `${anoSeguinte}-${String(mesSeguinte).padStart(2, '0')}`
}

function sugerirMesFatura(diaFechamento: number | string | null | undefined) {
  const diaHoje = Number(hojeISO().slice(8, 10))
  const fechamento = Number(diaFechamento)
  return fechamento > 0 && diaHoje > fechamento ? proximoMesBaseKey() : mesBaseHojeKey()
}

function decomporMesBase(valor: string): { ano: number | null; mes: number } | null {
  const normalizado = valor.trim().toLowerCase()
  const iso = normalizado.match(/^(\d{4})-(\d{1,2})$/)
  if (iso) return { ano: Number(iso[1]), mes: Number(iso[2]) }
  const texto = normalizado.match(/^([a-zç]+)(?:\s+(?:de\s+)?(\d{4}))?$/i)
  if (!texto) return null
  const mes = MES_NUMERO[texto[1]]
  return mes ? { ano: texto[2] ? Number(texto[2]) : null, mes } : null
}

function normalizarMesBase(valor: string): string | null {
  const partes = decomporMesBase(valor)
  if (!partes) return null
  let ano = partes.ano
  if (!ano) {
    const [anoAtual, mesAtual] = mesBaseHojeKey().split('-').map(Number)
    ano = partes.mes > mesAtual ? anoAtual - 1 : anoAtual
  }
  return `${ano}-${String(partes.mes).padStart(2, '0')}`
}

function rotuloMesBase(valor: string) {
  const chave = normalizarMesBase(valor)
  if (!chave) return valor
  const [ano, mes] = chave.split('-').map(Number)
  const rotulo = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(ano, mes - 1, 1))
  return rotulo.charAt(0).toLocaleUpperCase('pt-BR') + rotulo.slice(1)
}

function rotuloMesBaseCurto(valor: string) {
  const chave = normalizarMesBase(valor)
  if (!chave) return valor
  const [ano, mes] = chave.split('-').map(Number)
  return `${MESES_ABREVIADOS[mes - 1]}/${String(ano).slice(-2)}`
}

function formatarValorPokerCompacto(valor: number) {
  const absoluto = Math.abs(Number(valor) || 0)
  const abreviado = absoluto >= 1000
    ? `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: absoluto >= 100000 ? 0 : 1, maximumFractionDigits: absoluto >= 100000 ? 0 : 1 }).format(absoluto / 1000)}K`
    : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(absoluto)
  return valor < 0 ? `(${abreviado})` : abreviado
}

// ==========================================
// ABA SESSÕES: helpers de formatação e logo do clube
// ==========================================
const DIAS_SEMANA_ABREVIADOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
type IconeIonicons = ComponentProps<typeof Ionicons>['name']
type AcaoMenuPoker = { rotulo: string; icone: IconeIonicons; perigo?: boolean; onPress: () => void }

function parseValorBR(texto: string) {
  const limpo = (texto || '').replace(/[^\d,.-]/g, '')
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const numero = parseFloat(normalizado)
  return Number.isFinite(numero) ? numero : 0
}

function formatarValorCampo(valor: number) {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor) || 0)
}

function corResultadoPoker(valor: number) {
  if (valor > 0.004) return '#15803D'
  if (valor < -0.004) return '#DC2626'
  return colors.muted
}

function diaDaSemanaPoker(data: string, mesBase: string) {
  const iso = dataSessaoCanonica(data, mesBase).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!iso) return ''
  return DIAS_SEMANA_ABREVIADOS[new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])).getDay()]
}

function LogoClube({ nome, cor, logo, tamanho }: { nome: string; cor: string; logo?: ImageSourcePropType; tamanho: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: tamanho, height: tamanho, borderRadius: Math.round(tamanho / 4), backgroundColor: cor, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {logo
      ? <Image source={logo} resizeMode="contain" style={{ width: Math.round(tamanho * 0.82), height: Math.round(tamanho * 0.82) }} />
      : <Text style={{ color: '#fff', fontWeight: '800', fontSize: Math.round(tamanho * 0.38) }}>{nome.slice(0, 2).toUpperCase()}</Text>}
  </View>
}

// Navegação do Poker em dois níveis: três menus principais e, dentro de cada um, as sub-abas.
type VisualizacaoPoker = 'resumido' | 'graficos' | 'sessoes' | 'calc' | 'quiz' | 'agenda'
type GrupoPoker = 'sessoes' | 'ferramentas' | 'agenda'
type IconePoker = ComponentProps<typeof Ionicons>['name']

const MENUS_POKER: { grupo: GrupoPoker; label: string; icone: IconePoker; abas: { valor: VisualizacaoPoker; label: string; icone: IconePoker }[] }[] = [
  { grupo: 'sessoes', label: 'Sessões', icone: 'list-outline', abas: [
    { valor: 'resumido', label: 'Sessões', icone: 'list-outline' },
    { valor: 'graficos', label: 'Gráficos', icone: 'stats-chart-outline' }
  ] },
  { grupo: 'ferramentas', label: 'Ferramentas', icone: 'construct-outline', abas: [
    { valor: 'calc', label: 'Calculadora', icone: 'calculator-outline' },
    { valor: 'quiz', label: 'Learn', icone: 'school-outline' }
  ] },
  { grupo: 'agenda', label: 'Agenda', icone: 'calendar-outline', abas: [
    { valor: 'agenda', label: 'Agenda', icone: 'calendar-outline' }
  ] }
]

const grupoDaVisualizacao = (v: VisualizacaoPoker): GrupoPoker =>
  MENUS_POKER.find((menu) => menu.abas.some((aba) => aba.valor === v))?.grupo ?? 'sessoes'

export function PokerScreen() {
  const desktop = useLayoutMode().modo === 'desktop'
  const [visualizacaoSessoes, setVisualizacaoSessoes] = useState<VisualizacaoPoker>('resumido')
  // Última sub-aba aberta em cada menu, para voltar nela ao trocar de menu.
  const ultimaAbaPorGrupo = useRef<Record<GrupoPoker, VisualizacaoPoker>>({ sessoes: 'resumido', ferramentas: 'calc', agenda: 'agenda' })
  const abrirVisualizacao = (v: VisualizacaoPoker) => {
    ultimaAbaPorGrupo.current[grupoDaVisualizacao(v)] = v
    setVisualizacaoSessoes(v)
  }
  const grupoAtivo = grupoDaVisualizacao(visualizacaoSessoes)
  const menuAtivo = MENUS_POKER.find((menu) => menu.grupo === grupoAtivo) ?? MENUS_POKER[0]
  const [focoLearn, setFocoLearn] = useState(false)
  // Aba única de sessões: cada dia abre (detalhe) ou fecha (resumo). Sem escolha manual, dia aberto começa expandido e dia travado começa recolhido.
  // Texto digitado nos campos com cara de texto (buy-in, taxa, cashout) até salvar ao sair do campo.
  const [menuAcoes, setMenuAcoes] = useState<{ titulo: string; acoes: AcaoMenuPoker[] } | null>(null)
  const [ordenacaoResultadoGrafico, setOrdenacaoResultadoGrafico] = useState<'data_desc' | 'data_asc' | 'resultado_desc' | 'resultado_asc'>('data_desc')
  const [lancamentos, setLancamentos] = useState<LancamentoPoker[]>(LANCAMENTOS_POKER_INICIAIS)
  const [cashouts, setCashouts] = useState<CashoutsPokerMap>({})
  const [diasBloqueados, setDiasBloqueados] = useState<Record<string, boolean>>({})
  const [taxaPadraoPercentual, setTaxaPadraoPercentual] = useState<number>(5)
  const [formatoNegativoPoker, setFormatoNegativoPoker] = useState<FormatoNegativoPoker>(carregarFormatoNegativoPoker())
  const [locaisCadastrados, setLocaisCadastrados] = useState<string[]>(['MonteCarlo', 'H2'])
  const [configuracoesLocais, setConfiguracoesLocais] = useState<LocalPokerConfig[]>(carregarConfiguracoesLocaisPoker())
  const [sessoesSalvas, setSessoesSalvas] = useState<SessaoPoker[]>([])
  const [fotosPoker, setFotosPoker] = useState<FotoPoker[]>([])
  const [metadadosContagemFotos, setMetadadosContagemFotos] = useState<MetadadoContagemFotoPoker[]>([])
  const [menusFotosAbertos, setMenusFotosAbertos] = useState<Record<string, boolean>>({})
  const [fotosCarregando, setFotosCarregando] = useState<Record<string, boolean>>({})
  const fotosLocaisCarregadas = useRef(new Set<string>())
  const fotosLocaisEmCarregamento = useRef(new Set<string>())
  const [fotoVisualizando, setFotoVisualizando] = useState<FotoPoker | null>(null)
  const [fotoExcluirConfirmar, setFotoExcluirConfirmar] = useState<FotoPoker | null>(null)
  const [enviandoFotosLocal, setEnviandoFotosLocal] = useState<string | null>(null)
  const [cartoesCredito, setCartoesCredito] = useState<CartaoCredito[]>([])

  const [mesFiltro, setMesFiltro] = useState<string>('Todos')
  const [filtroMesAberto, setFiltroMesAberto] = useState(false)
  const [mesGraficoFiltro, setMesGraficoFiltro] = useState('Todos')
  const [filtroMesGraficoAberto, setFiltroMesGraficoAberto] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Modal Nova sessão (data e clube)
  const [modalNovaSessaoVisible, setModalNovaSessaoVisible] = useState(false)

  // Formulário da Nova sessão
  const [formMesBase, setFormMesBase] = useState(mesBaseHojeKey())
  const [formDataCartao, setFormDataCartao] = useState(dataPokerHoje())
  const [calendarioAberto, setCalendarioAberto] = useState(false)
  const [mesCalendario, setMesCalendario] = useState(mesBaseHojeKey())
  const [formLocal, setFormLocal] = useState('MonteCarlo')

  // Sessões gravadas no banco (Sessão → Jogos → Movimentos).
  const [sessoesDB, setSessoesDB] = useState<SessaoClubePokerDB[]>([])
  const [sessaoDBExcluir, setSessaoDBExcluir] = useState<SessaoClubePokerDB | null>(null)
  const [sessoesExpandidas, setSessoesExpandidas] = useState<Record<string, boolean>>({})
  // "Encerrar clube": fecha o clube atual e abre outro na mesma sessão (mesmo dia).
  const [trocaClubeAberta, setTrocaClubeAberta] = useState(false)
  const [novoClubeSessao, setNovoClubeSessao] = useState('')
  const [trocandoClube, setTrocandoClube] = useState(false)
  // Sessão ativa: só uma por vez (o banco também garante). Enquanto existir, a aba Sessões mostra apenas ela.
  const sessaoAtivaDB = useMemo(() => sessoesDB.find((sessao) => sessao.status === 'ativa') || null, [sessoesDB])
  const sessaoAtiva = useMemo<SessaoPokerAtiva | null>(() => sessaoAtivaDB ? sessaoParaVisao(sessaoAtivaDB) : null, [sessaoAtivaDB])
  const aplicarHierarquia = (hierarquia: SessaoClubePokerDB[]) => {
    setSessoesDB(hierarquia)
    const derivado = derivarFormatoAntigo(hierarquia)
    setLancamentos(derivado.lancamentos)
    setCashouts(derivado.cashouts)
  }
  const recarregarSessoesPoker = async () => aplicarHierarquia(await carregarHierarquiaPoker())
  // Assistente de 4 etapas (modalidade, jogo, buy-in, pagamento) da sessão ativa.
  const [wizardContexto, setWizardContexto] = useState<ContextoWizardSessao | null>(null)
  // Jogo aberto no modal de detalhes / cashout parcial / finalizar.
  const [modalJogo, setModalJogo] = useState<{ jogoId: string; modo: ModoJogoSessao } | null>(null)
  const [encerrarSessaoConfirmar, setEncerrarSessaoConfirmar] = useState(false)

  const carregar = useCallback(async () => {
    try {
      aplicarHierarquia(await carregarHierarquiaPoker())
      // A sessão ativa agora fica no banco; limpa a cópia antiga do aparelho.
      salvarSessaoPokerAtiva(null)
      setDiasBloqueados({})
      setTaxaPadraoPercentual(carregarTaxaPadraoPoker())
      setFormatoNegativoPoker(carregarFormatoNegativoPoker())
      const configuracoesSincronizadas = await sincronizarConfiguracoesLocaisPoker().catch(() => carregarConfiguracoesLocaisPoker())
      setConfiguracoesLocais(configuracoesSincronizadas)
      setLocaisCadastrados(ordenarLocaisPorCadastro(carregarLocaisPoker(), configuracoesSincronizadas))
      const { data: cartoesCreditoSalvos, error: erroCartoesCredito } = await supabase
        .from('cartoes_credito')
        .select('*')
        .eq('ativo', true)
        .order('criado_em', { ascending: true })
      if (erroCartoesCredito) {
        console.warn('Não foi possível carregar cartões de crédito para o Poker:', erroCartoesCredito.message)
      } else {
        setCartoesCredito((cartoesCreditoSalvos as CartaoCredito[]) || [])
      }
      setSessoesSalvas([])
      try {
        setMetadadosContagemFotos(await carregarMetadadosContagemFotosPoker())
      } catch (erro) {
        console.warn('Não foi possível carregar a contagem de fotos do Poker:', erro)
        setMetadadosContagemFotos([])
      }
    } catch (err) {
      console.warn('Erro ao carregar Poker:', err)
      setLancamentos([])
      setSessoesSalvas([])
      notify('Não foi possível sincronizar o Poker', 'Confira sua conexão e atualize a tela para buscar a versão do banco.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      // Ao voltar do detalhe de um torneio, mantém a aba Agenda (e seus filtros) aberta.
      if (!consumirRetornoDaAgenda()) setVisualizacaoSessoes('resumido')
      carregar()
    }, [carregar])
  )

  const alternarMenuFotos = async (mesBase: string, dataCartao: string, local: string, nomesLocais: string[]) => {
    const chave = `${mesBase}|${dataCartao}|${local}`
    const abrir = !menusFotosAbertos[chave]
    setMenusFotosAbertos((atuais) => ({ ...atuais, [chave]: abrir }))
    if (!abrir || fotosLocaisCarregadas.current.has(chave) || fotosLocaisEmCarregamento.current.has(chave)) return

    fotosLocaisEmCarregamento.current.add(chave)
    setFotosCarregando((atuais) => ({ ...atuais, [chave]: true }))
    try {
      const fotos = await carregarFotosPoker({ dataCartao, locais: nomesLocais })
      setFotosPoker((atuais) => {
        const idsNovos = new Set(fotos.map((foto) => foto.id))
        return [...atuais.filter((foto) => !idsNovos.has(foto.id)), ...fotos]
      })
      fotosLocaisCarregadas.current.add(chave)
    } catch (erro: any) {
      setMenusFotosAbertos((atuais) => ({ ...atuais, [chave]: false }))
      notify('Não foi possível carregar as fotos', erro?.message || 'Verifique sua conexão e tente novamente.')
    } finally {
      fotosLocaisEmCarregamento.current.delete(chave)
      setFotosCarregando((atuais) => ({ ...atuais, [chave]: false }))
    }
  }

  // Filtrar lançamentos por mês
  const lancamentosFiltrados = useMemo(() => {
    return lancamentos.filter((item) => {
      if (mesFiltro === 'Todos') return true
      return chaveMesSessao(item.data_cartao, item.mes_base) === normalizarMesBase(mesFiltro)
    })
  }, [lancamentos, mesFiltro])

  const opcoesFiltroMesBase = useMemo(() => Array.from(new Set([
    ...lancamentos.map((item) => chaveMesSessao(item.data_cartao, item.mes_base)),
    ...sessoesSalvas.map((sessao) => chaveMesSessao(sessao.data_cartao, sessao.mes_base))
  ].filter((valor): valor is string => Boolean(valor)))).sort((a, b) => b.localeCompare(a)).map((valor) => ({ valor, label: rotuloMesBase(valor) })), [lancamentos, sessoesSalvas])
  const opcoesFiltroMesGrafico = useMemo(() => [
    { valor: 'Todos', label: 'Todos os meses' },
    ...Array.from(new Set([mesBaseHojeKey(), ...opcoesFiltroMesBase.map((opcao) => opcao.valor)]))
      .sort((a, b) => b.localeCompare(a))
      .map((valor) => ({ valor, label: rotuloMesBase(valor) }))
  ], [opcoesFiltroMesBase])
  const diasCalendario = useMemo(() => {
    const [ano, mes] = mesCalendario.split('-').map(Number)
    const primeiroDia = new Date(ano, mes - 1, 1).getDay()
    const totalDias = new Date(ano, mes, 0).getDate()
    return [...Array.from({ length: primeiroDia }, () => 0), ...Array.from({ length: totalDias }, (_, i) => i + 1)]
  }, [mesCalendario])

  // Agrupar por data da sessão (ex: '31/out', '30/out', '28/out')
  const sessoesAgrupadasTodas = useMemo(() => {
    const map = new Map<string, { data: string; mesBase: string; itens: LancamentoPoker[]; locais: string[] }>()
    lancamentos.forEach((item) => {
      const data = item.data_cartao || 'Sem Data'
      const dataChave = dataSessaoCanonica(data, item.mes_base)
      const mesBase = dataChave.slice(0, 7)
      const key = dataChave
      if (!map.has(key)) map.set(key, { data, mesBase, itens: [], locais: [] })
      map.get(key)!.itens.push(item)
      if (item.local && !map.get(key)!.locais.includes(item.local)) map.get(key)!.locais.push(item.local)
    })
    sessoesSalvas.forEach((sessao) => {
      const dataChave = dataSessaoCanonica(sessao.data_cartao, sessao.mes_base)
      const mesBase = dataChave.slice(0, 7)
      const key = dataChave
      if (!map.has(key)) map.set(key, { data: sessao.data_cartao, mesBase, itens: [], locais: [] })
      sessao.locais.forEach((local) => { if (!map.get(key)!.locais.includes(local)) map.get(key)!.locais.push(local) })
    })
    return Array.from(map.values()).map((s) => ({ ...s, itens: s.itens.sort(compararLancamentosRecentes), locais: s.locais }))
      .sort((a, b) => (dataSessaoOrdenacao(b.data, b.mesBase) - dataSessaoOrdenacao(a.data, a.mesBase)) || b.mesBase.localeCompare(a.mesBase))
  }, [lancamentos, sessoesSalvas])
  const sessoesAgrupadas = useMemo(() => mesFiltro === 'Todos'
    ? sessoesAgrupadasTodas
    : sessoesAgrupadasTodas.filter((sessao) => sessao.mesBase === normalizarMesBase(mesFiltro)), [sessoesAgrupadasTodas, mesFiltro])

  const totalSacadoGeral = useMemo(() => lancamentosFiltrados.reduce((acc, it) => acc + (Number(it.valor) || 0), 0), [lancamentosFiltrados])
  const totalTaxaGeral = useMemo(() => lancamentosFiltrados.reduce((acc, it) => acc + (Number(it.taxa) || 0), 0), [lancamentosFiltrados])
  const totalCashoutGeral = useMemo(() => sessoesAgrupadas.reduce((acc, sessao) => acc + obterTotalCashoutSessao(obterCashoutPokerSessao(cashouts, sessao.data, sessao.mesBase)), 0), [sessoesAgrupadas, cashouts])
  const totalNetGeral = totalCashoutGeral - totalSacadoGeral - totalTaxaGeral
  const hintResultadoGeral = mesFiltro === 'Todos' ? 'Result. Geral' : (() => {
    const partes = mesFiltro.match(/^(\d{4})-(\d{2})$/)
    return partes ? `Result. ${MESES_ABREVIADOS[Number(partes[2]) - 1]}/${partes[1].slice(-2)}` : `Result. ${rotuloMesBase(mesFiltro)}`
  })()

  // Gráficos mensais independentes do filtro aplicado à lista de sessões.
  const dadosGraficosMensais = useMemo(() => {
    const sessoes = new Map<string, { mesBase: string; data: string; buyIn: number; taxas: number }>()
    const garantirSessao = (data: string, mesFatura: string) => {
      const dataCanonica = dataSessaoCanonica(data, mesFatura)
      const mesBase = dataCanonica.slice(0, 7)
      const chave = dataCanonica
      if (!sessoes.has(chave)) sessoes.set(chave, { mesBase, data, buyIn: 0, taxas: 0 })
      return sessoes.get(chave)!
    }
    lancamentos.forEach((item) => {
      const sessao = garantirSessao(item.data_cartao || 'Sem Data', item.mes_base)
      sessao.buyIn += Number(item.valor) || 0
      sessao.taxas += Number(item.taxa) || 0
    })
    sessoesSalvas.forEach((sessao) => garantirSessao(sessao.data_cartao, sessao.mes_base))
    const meses = new Map<string, { quantidade: number; buyIn: number; lucro: number }>()
    sessoes.forEach((sessao) => {
      const atual = meses.get(sessao.mesBase) || { quantidade: 0, buyIn: 0, lucro: 0 }
      atual.quantidade += 1
      atual.buyIn += sessao.buyIn
      atual.lucro += obterTotalCashoutSessao(obterCashoutPokerSessao(cashouts, sessao.data, sessao.mesBase)) - sessao.buyIn - sessao.taxas
      meses.set(sessao.mesBase, atual)
    })
    return Array.from(meses.entries()).map(([mesBase, valores]) => ({ mesBase, label: rotuloMesBaseCurto(mesBase), ...valores }))
      .sort((a, b) => b.mesBase.localeCompare(a.mesBase))
  }, [lancamentos, sessoesSalvas, cashouts])
  const dadosGraficosMensaisSelecionados = useMemo(() => mesGraficoFiltro === 'Todos'
    ? dadosGraficosMensais
    : dadosGraficosMensais.filter((mes) => mes.mesBase === mesGraficoFiltro), [dadosGraficosMensais, mesGraficoFiltro])
  const sessoesGraficosSelecionadas = useMemo(() => mesGraficoFiltro === 'Todos'
    ? sessoesAgrupadasTodas
    : sessoesAgrupadasTodas.filter((sessao) => sessao.mesBase === mesGraficoFiltro), [sessoesAgrupadasTodas, mesGraficoFiltro])
  const maiorContagemSessoesMes = Math.max(1, ...dadosGraficosMensaisSelecionados.map((item) => item.quantidade))
  const maiorFluxoMensal = Math.max(1, ...dadosGraficosMensaisSelecionados.map((item) => item.buyIn + Math.abs(item.lucro)))

  const dadosGraficosSessoes = useMemo(() => sessoesGraficosSelecionadas.map((sessao) => {
    const buyIn = sessao.itens.reduce((total, item) => total + (Number(item.valor) || 0), 0)
    const taxas = sessao.itens.reduce((total, item) => total + (Number(item.taxa) || 0), 0)
    const cashout = obterTotalCashoutSessao(obterCashoutPokerSessao(cashouts, sessao.data, sessao.mesBase))
    return { data: sessao.data, mesBase: sessao.mesBase, buyIn, cashout, net: cashout - buyIn - taxas }
  }), [sessoesGraficosSelecionadas, cashouts])
  const dadosResultadoOrdenados = useMemo(() => [...dadosGraficosSessoes].sort((a, b) => {
    if (ordenacaoResultadoGrafico === 'data_asc') return dataSessaoOrdenacao(a.data, a.mesBase) - dataSessaoOrdenacao(b.data, b.mesBase)
    if (ordenacaoResultadoGrafico === 'resultado_asc') return a.net - b.net
    if (ordenacaoResultadoGrafico === 'resultado_desc') return b.net - a.net
    return dataSessaoOrdenacao(b.data, b.mesBase) - dataSessaoOrdenacao(a.data, a.mesBase)
  }), [dadosGraficosSessoes, ordenacaoResultadoGrafico])
  const dadosGraficosLocais = useMemo(() => {
    const porLocal = new Map<string, { buyIn: number; taxas: number; cashout: number }>()
    sessoesGraficosSelecionadas.forEach((sessao) => {
      sessao.itens.forEach((item) => {
        const nome = nomeLocalCanonico(item.local, configuracoesLocais)
        const atual = porLocal.get(nome) || { buyIn: 0, taxas: 0, cashout: 0 }
        atual.buyIn += Number(item.valor) || 0
        atual.taxas += Number(item.taxa) || 0
        porLocal.set(nome, atual)
      })
      const cashoutSessao = obterCashoutPokerSessao(cashouts, sessao.data, sessao.mesBase) || {}
      const chavesPorLocal = Object.keys(cashoutSessao).filter((local) => local !== 'Total' && local !== '__formas')
      // Registros antigos salvavam apenas o total. Se a sessão teve um único clube,
      // é possível atribuir o valor; em sessões multi-clube, preservamos o total
      // em uma categoria explícita para não inventar a divisão entre os clubes.
      if (chavesPorLocal.length === 0 && cashoutSessao.Total !== undefined) {
        const clubesDaSessao = Array.from(new Set(sessao.itens.map((item) => nomeLocalCanonico(item.local, configuracoesLocais))))
        const clube = clubesDaSessao.length === 1 ? clubesDaSessao[0] : 'Cashout sem clube'
        const atual = porLocal.get(clube) || { buyIn: 0, taxas: 0, cashout: 0 }
        atual.cashout += Number(cashoutSessao.Total) || 0
        porLocal.set(clube, atual)
      }
      Object.entries(cashoutSessao).forEach(([local, valor]) => {
        if (local === 'Total' || local === '__formas') return
        const nome = nomeLocalCanonico(local, configuracoesLocais)
        const atual = porLocal.get(nome) || { buyIn: 0, taxas: 0, cashout: 0 }
        atual.cashout += Number(valor) || 0
        porLocal.set(nome, atual)
      })
    })
    return ordenarLocaisPorCadastro(Array.from(porLocal.keys()), configuracoesLocais).map((local) => {
      const dados = porLocal.get(local) || { buyIn: 0, taxas: 0, cashout: 0 }
      return { local, ...dados, net: dados.cashout - dados.buyIn - dados.taxas }
    })
  }, [sessoesGraficosSelecionadas, cashouts, configuracoesLocais])
  const maiorResultadoGraficos = Math.max(1, ...dadosGraficosSessoes.map((sessao) => Math.abs(sessao.net)))
  const maiorResultadoLocalGraficos = Math.max(1, ...dadosGraficosLocais.map((local) => Math.abs(local.net)))

  // Soma automática dos inputs em tempo real no modal
  const abrirNovaSessao = () => {
    if (sessaoAtiva) {
      notify('Sessão ativa', 'Já existe uma sessão ativa. Encerre-a antes de abrir outra.')
      return
    }
    setFormMesBase(mesBaseHojeKey())
    setFormDataCartao(dataPokerHoje())
    setMesCalendario(mesBaseHojeKey())
    setCalendarioAberto(false)
    setFormLocal(locaisCadastrados[0] || 'MonteCarlo')
    setModalNovaSessaoVisible(true)
  }

  const confirmarNovaSessao = async () => {
    if (sessaoAtiva) {
      setModalNovaSessaoVisible(false)
      notify('Sessão ativa', 'Já existe uma sessão ativa. Encerre-a antes de abrir outra.')
      return
    }
    if (!formLocal.trim()) {
      notify('Atenção', 'Escolha o clube da sessão.')
      return
    }
    const dataISO = dataSessaoCanonica(formDataCartao, mesBaseHojeKey())
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO)) {
      notify('Atenção', 'Escolha uma data válida para a sessão.')
      return
    }
    try {
      const id = await criarSessaoClubePoker({ data: dataISO, mes_base: dataISO.slice(0, 7), local: formLocal })
      await recarregarSessoesPoker()
      setModalNovaSessaoVisible(false)
      const nova: SessaoPokerAtiva = { id, data_cartao: dataISO, mes_base: dataISO.slice(0, 7), local: formLocal, iniciada_em: new Date().toISOString(), jogos: [] }
      // Logo após abrir a sessão, já pergunta o que vai ser jogado.
      setTimeout(() => abrirWizardSessao(nova), 250)
    } catch (erro: any) {
      notify('Sessão não aberta', erro?.message || 'Não foi possível salvar no banco. Tente novamente.')
    }
  }

  const chaveSessaoAtiva = sessaoAtiva ? sessaoAtiva.data_cartao : ''
  // Clube escolhido ao abrir a sessão.
  const clubeSessaoAtiva = (sessao: SessaoPokerAtiva) => sessao.local || locaisCadastrados[0] || 'MonteCarlo'

  const abrirWizardSessao = (sessao: SessaoPokerAtiva | null = sessaoAtiva, jogoExistente?: JogoSessaoPokerAtiva) => {
    if (!sessao) { abrirNovaSessao(); return }
    const dataISO = dataSessaoCanonica(sessao.data_cartao, sessao.mes_base)
    setWizardContexto({
      dataISO,
      dataTexto: formatarDataPoker(sessao.data_cartao, sessao.mes_base),
      mesSessao: dataISO.slice(0, 7),
      local: clubeSessaoAtiva(sessao),
      jogoExistente
    })
  }

  // Grava a entrada do assistente (buy-in, late, rebuy, add-on ou fichas) no jogo da sessão ativa.
  const confirmarWizardSessao = async (resultado: ResultadoWizardSessao) => {
    const sessao = sessaoAtiva
    if (!sessao?.id) { setWizardContexto(null); return }
    let jogoCriado: string | null = null
    try {
      let jogoId = resultado.jogoExistenteId
      if (!jogoId) {
        jogoId = await criarJogoPoker({
          sessao_id: sessao.id,
          modalidade: resultado.modalidade,
          variante: resultado.variante,
          torneio_id: resultado.torneio_id,
          torneio_nome: resultado.torneio_nome,
          torneio_hora: resultado.torneio_hora,
          valores: resultado.torneio_valores ? { ...resultado.torneio_valores, double_late: resultado.torneio_double_late } : undefined,
          ordem: sessao.jogos.length
        })
        jogoCriado = jogoId
      }
      await inserirMovimentoPoker({
        jogo_id: jogoId,
        tipo: 'entrada',
        subtipo: resultado.subtipo,
        descricao: resultado.descricao,
        valor: resultado.valor,
        taxa_cartao: resultado.taxaCartao,
        forma_pagamento: resultado.forma,
        cartao_nome: resultado.cartao_nome,
        mes_base: resultado.mes_base
      })
      await recarregarSessoesPoker()
      setWizardContexto(null)
      notify('Lançado na sessão', `${resultado.descricao} de R$ ${formatValorKpi(resultado.valor)} em ${dadosVisuaisLocal(resultado.local).nome}.`)
    } catch (erro: any) {
      // Não deixa um jogo vazio para trás se a entrada não foi gravada.
      if (jogoCriado) await excluirJogoPoker(jogoCriado).catch(() => undefined)
      notify('Lançamento não salvo', erro?.message || 'Não foi possível sincronizar com o banco. Tente novamente.')
      throw erro
    }
  }

  const encerrarSessaoAtiva = async () => {
    const atual = sessaoAtiva
    if (atual?.jogos.some((jogo) => !jogo.finalizado_em && lancamentosDoJogo(jogo).length > 0)) return
    setEncerrarSessaoConfirmar(false)
    if (!atual?.id) return
    try {
      await encerrarSessaoClubePoker(atual.id)
      await recarregarSessoesPoker()
      // Volta para o mês da sessão, já com o resultado dela somado ao KPI.
      setMesFiltro(chaveSessaoAtiva ? chaveSessaoAtiva.slice(0, 7) : mesBaseHojeKey())
      notify('Sessão encerrada', 'O resultado do mês e as sessões anteriores voltaram a aparecer.')
    } catch (erro: any) {
      notify('Sessão não encerrada', erro?.message || 'Confira sua conexão e tente novamente.')
    }
  }

  // Clubes já encerrados no mesmo dia da sessão ativa.
  const clubesEncerradosDaSessao = sessaoAtiva
    ? sessoesDB.filter((sessao) => sessao.status === 'encerrada' && sessao.data === sessaoAtiva.data_cartao)
      .sort((a, b) => a.iniciada_em.localeCompare(b.iniciada_em))
    : []

  const abrirTrocaClube = () => {
    if (!sessaoAtiva) return
    const atual = nomeLocalCanonico(clubeSessaoAtiva(sessaoAtiva), configuracoesLocais)
    setNovoClubeSessao(locaisCadastrados.find((local) => nomeLocalCanonico(local, configuracoesLocais) !== atual) || '')
    setTrocaClubeAberta(true)
  }

  const confirmarTrocaClube = async () => {
    const atual = sessaoAtiva
    if (!atual?.id || !novoClubeSessao || trocandoClube) return
    const jogosAbertos = atual.jogos.filter((jogo) => !jogo.finalizado_em && lancamentosDoJogo(jogo).length > 0).length
    if (jogosAbertos > 0) {
      notify('Jogos em andamento', `Finalize ${jogosAbertos === 1 ? 'o jogo ativo' : `os ${jogosAbertos} jogos ativos`} deste clube antes de trocar de clube.`)
      return
    }
    setTrocandoClube(true)
    try {
      await encerrarSessaoClubePoker(atual.id)
      const id = await criarSessaoClubePoker({ data: atual.data_cartao, mes_base: atual.mes_base, local: novoClubeSessao })
      await recarregarSessoesPoker()
      setTrocaClubeAberta(false)
      const nova: SessaoPokerAtiva = { id, data_cartao: atual.data_cartao, mes_base: atual.mes_base, local: novoClubeSessao, iniciada_em: new Date().toISOString(), jogos: [] }
      setTimeout(() => abrirWizardSessao(nova), 250)
    } catch (erro: any) {
      await recarregarSessoesPoker().catch(() => undefined)
      notify('Clube não trocado', erro?.message || 'Confira sua conexão e tente novamente.')
    } finally {
      setTrocandoClube(false)
    }
  }

  const confirmarExclusaoSessaoDB = async () => {
    const alvo = sessaoDBExcluir
    setSessaoDBExcluir(null)
    if (!alvo) return
    try {
      await excluirSessaoClubePoker(alvo.id)
      await recarregarSessoesPoker()
    } catch (erro: any) {
      notify('Sessão não excluída', erro?.message || 'Confira sua conexão e tente novamente.')
    }
  }

  const rotuloJogoSessao = (jogo: JogoSessaoPokerAtiva) => {
    const clube = dadosVisuaisLocal(jogo.local).nome
    if (jogo.tipo === 'cash') return `Cash ${rotuloVarianteCash(jogo.variante)} · ${clube}`.replace('  ', ' ')
    const nome = jogo.torneio_nome || 'Torneio'
    return `${jogo.torneio_hora ? `${jogo.torneio_hora} ` : ''}${nome} · ${clube}`
  }
  const lancamentosDoJogo = (jogo: JogoSessaoPokerAtiva) => {
    const ids = new Set([jogo.lancamento_id, ...(jogo.lancamento_ids || [])].filter(Boolean))
    return lancamentos.filter((item) => ids.has(item.id))
  }

  const adicionarCashoutParcialJogo = async (jogoId: string, valor: number) => {
    const jogo = sessaoAtiva?.jogos.find((item) => item.id === jogoId)
    if (!jogo || valor <= 0) return
    try {
      await inserirMovimentoPoker({ jogo_id: jogoId, tipo: 'cashout', subtipo: 'cashout_parcial', descricao: 'Cashout parcial', valor, mes_base: sessaoAtiva?.mes_base })
      await recarregarSessoesPoker()
      setModalJogo(null)
      notify('Cashout parcial salvo', `R$ ${formatValorKpi(valor)} salvos em ${dadosVisuaisLocal(jogo.local).nome}. O jogo continua ativo.`)
    } catch (erro: any) {
      notify('Cashout não salvo', erro?.message || 'Confira sua conexão e tente novamente.')
      throw erro
    }
  }

  const finalizarJogoSessao = async (jogoId: string, dados: { itm?: boolean; valor: number }) => {
    const jogo = sessaoAtiva?.jogos.find((item) => item.id === jogoId)
    if (!jogo) return
    const torneio = jogo.tipo === 'torneio'
    try {
      if (dados.valor > 0) {
        await inserirMovimentoPoker({
          jogo_id: jogoId,
          tipo: 'cashout',
          subtipo: torneio ? 'premio_itm' : 'cashout_final',
          descricao: torneio ? 'Prêmio (ITM)' : 'Cashout final',
          valor: dados.valor,
          mes_base: sessaoAtiva?.mes_base
        })
      }
      await finalizarJogoPoker(jogoId, torneio ? Boolean(dados.itm) : null)
      await recarregarSessoesPoker()
      setModalJogo(null)
      notify('Jogo finalizado', torneio
        ? (dados.itm ? `ITM de R$ ${formatValorKpi(dados.valor)} lançado no cashout.` : 'Torneio encerrado sem ITM.')
        : `Cashout total do cash: R$ ${formatValorKpi(totaisJogoSessao(jogo, lancamentosDoJogo(jogo)).totalParciais + dados.valor)}.`)
    } catch (erro: any) {
      notify('Não foi possível finalizar', erro?.message || 'Confira sua conexão e tente novamente.')
      throw erro
    }
  }

  const anexarFotosLocal = async (mesBase: string, dataCartao: string, local: string) => {
    if (diasBloqueados[dataCartao]) {
      notify('Dia travado', 'Reabra o dia para anexar fotos.')
      return
    }
    const chave = `${mesBase}|${dataCartao}|${local}`
    try {
      const selecao = await DocumentPicker.getDocumentAsync({ type: 'image/*', multiple: true, copyToCacheDirectory: true })
      if (selecao.canceled) return
      setEnviandoFotosLocal(chave)
      let enviadas = 0
      for (const arquivo of selecao.assets) {
        if (arquivo.size && arquivo.size > 20 * 1024 * 1024) {
          notify('Foto muito grande', `${arquivo.name} ultrapassa o limite de 20 MB.`)
          continue
        }
        const foto = await adicionarFotoPoker({
          mesBase, dataCartao, local,
          nomeArquivo: arquivo.name,
          tipoMime: arquivo.mimeType || 'image/jpeg',
          uri: arquivo.uri,
          arquivoWeb: arquivo.file
        })
        setFotosPoker((anteriores) => [...anteriores, foto])
        setMetadadosContagemFotos((anteriores) => [...anteriores, {
          id: foto.id,
          mes_base: foto.mes_base,
          data_cartao: foto.data_cartao,
          local: foto.local
        }])
        enviadas += 1
      }
      if (enviadas > 0) notify('Fotos anexadas', `${enviadas} foto(s) adicionada(s) a ${local}.`)
    } catch (erro: any) {
      notify('Não foi possível anexar as fotos', erro?.message || 'Verifique sua conexão e tente novamente.')
    } finally {
      setEnviandoFotosLocal(null)
    }
  }

  const abrirFotoPoker = async (foto: FotoPoker) => {
    setFotoVisualizando(foto)
    if (foto.url) return
    try {
      const url = await carregarUrlOriginalFotoPoker(foto)
      setFotoVisualizando((atual) => atual?.id === foto.id ? { ...atual, url } : atual)
    } catch (erro: any) {
      setFotoVisualizando((atual) => atual?.id === foto.id ? null : atual)
      notify('Não foi possível abrir a foto', erro?.message || 'Verifique sua conexão e tente novamente.')
    }
  }

  const confirmarExclusaoFoto = async () => {
    const foto = fotoExcluirConfirmar
    if (!foto) return
    if (diasBloqueados[foto.data_cartao]) {
      setFotoExcluirConfirmar(null)
      notify('Dia travado', 'Reabra o dia para excluir esta foto.')
      return
    }
    try {
      await excluirFotoPoker(foto)
      setFotosPoker((anteriores) => anteriores.filter((item) => item.id !== foto.id))
      setMetadadosContagemFotos((anteriores) => anteriores.filter((item) => item.id !== foto.id))
      setFotoExcluirConfirmar(null)
      notify('Foto excluída', 'O anexo foi removido do Supabase Storage.')
    } catch (erro: any) {
      notify('Não foi possível excluir a foto', erro?.message || 'Tente novamente.')
    }
  }

  // ==========================================
  // ABA SESSÕES: edição direta (buy-in, taxa, cashout), menus ⋯ e navegação de mês
  // ==========================================
  const sessoesListadas = useMemo(() => sessoesDB.filter((sessao) => sessao.status === 'encerrada'
    && (mesFiltro === 'Todos' || sessao.data.slice(0, 7) === normalizarMesBase(mesFiltro))), [sessoesDB, mesFiltro])
  // Uma sessão = um dia; cada clube jogado no dia fica dentro dela.
  const diasListados = useMemo(() => {
    const mapa = new Map<string, { data: string; clubes: SessaoClubePokerDB[]; buyin: number; taxas: number; resultado: number }>()
    for (const sessao of sessoesListadas) {
      const dia = mapa.get(sessao.data) || { data: sessao.data, clubes: [], buyin: 0, taxas: 0, resultado: 0 }
      const totais = totaisSessaoDB(sessao)
      dia.clubes.push(sessao)
      dia.buyin += totais.buyin
      dia.taxas += totais.taxas
      dia.resultado += totais.resultado
      mapa.set(sessao.data, dia)
    }
    return Array.from(mapa.values())
      .map((dia) => ({ ...dia, clubes: dia.clubes.sort((a, b) => a.iniciada_em.localeCompare(b.iniciada_em)) }))
      .sort((a, b) => b.data.localeCompare(a.data))
  }, [sessoesListadas])
  const sessoesNoLucro = diasListados.filter((dia) => dia.resultado > 0).length
  const irParaMes = (deslocamento: number) => {
    const base = mesFiltro === 'Todos' ? null : normalizarMesBase(mesFiltro)
    setMesFiltro(base ? deslocarMes(base, deslocamento) : mesBaseHojeKey())
    setFiltroMesAberto(false)
  }

  const dadosVisuaisLocal = (local: string) => {
    const config = configuracoesLocais.find((item) => item.nome.toLowerCase() === local.toLowerCase() || item.aliases?.some((alias) => alias.toLowerCase() === local.toLowerCase()))
    const cor = config?.cor || (local.toLowerCase() === 'h2' ? '#77158D' : local.toLowerCase() === 'montecarlo' ? '#5B120E' : '#475569')
    const logo: ImageSourcePropType | undefined = config?.fotoUrl ? { uri: config.fotoUrl } : LOGOS_CLUBES[local.toLowerCase()]
    return { nome: config?.nome || local, cor, logo, aliases: config?.aliases }
  }

  const executarAcaoMenu = (acao: AcaoMenuPoker) => {
    setMenuAcoes(null)
    // Espera o menu fechar antes de abrir outro modal (evita conflito de modais no iOS).
    setTimeout(acao.onPress, 250)
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, visualizacaoSessoes === 'resumido' && { paddingBottom: 190 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); carregar() }} />}
      >
        {/* Topo / Título & Botão Nova Entrada */}
        {/* No jogo do Learn (Quiz/Ranking) o cabeçalho e os botões somem até clicar em Sair. */}
        {!(visualizacaoSessoes === 'quiz' && focoLearn) && <>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <Text style={styles.title}>Poker</Text>
            <Text style={styles.subtitle}>Controle de resultados e sessões</Text>
          </View>
        </View>
        <View style={styles.viewModeSwitch}>
          {MENUS_POKER.map((menu) => {
            const ativo = grupoAtivo === menu.grupo
            return <TouchableOpacity key={menu.grupo} accessibilityRole="button" accessibilityState={{ selected: ativo }} onPress={() => abrirVisualizacao(ultimaAbaPorGrupo.current[menu.grupo])} style={[styles.viewModeButton, styles.viewModeMenuButton, ativo && styles.viewModeButtonActive]}>
              <Ionicons name={menu.icone} size={15} color={ativo ? '#fff' : colors.primary} />
              <Text style={[styles.viewModeButtonText, styles.viewModeMenuButtonText, ativo && styles.viewModeButtonTextActive]}>{menu.label}</Text>
            </TouchableOpacity>
          })}
        </View>
        {/* Sub-abas do menu ativo (só aparecem quando o menu tem mais de uma tela). */}
        {menuAtivo.abas.length > 1 && <View style={styles.viewModeSubSwitch}>
          {menuAtivo.abas.map((aba) => {
            const ativa = visualizacaoSessoes === aba.valor
            return <TouchableOpacity key={aba.valor} accessibilityRole="button" accessibilityState={{ selected: ativa }} onPress={() => abrirVisualizacao(aba.valor)} style={[styles.viewModeSubButton, ativa && styles.viewModeSubButtonActive]}>
              <Ionicons name={aba.icone} size={13} color={ativa ? colors.primary : colors.textSecondary} />
              <Text style={[styles.viewModeSubButtonText, ativa && styles.viewModeSubButtonTextActive]}>{aba.label}</Text>
            </TouchableOpacity>
          })}
        </View>}
        </>}

        {visualizacaoSessoes === 'graficos' && <View style={[styles.graphScreen, desktop && styles.desktopGrid]}>
          <View style={[styles.graphFilterArea, desktop && { width: '100%' }]}>
            <Text style={styles.inputLabel}>Mês dos gráficos</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: filtroMesGraficoAberto }}
              style={styles.filterMonthButton}
              onPress={() => setFiltroMesGraficoAberto((aberto) => !aberto)}
            >
              <Ionicons name="calendar-outline" size={17} color={colors.primary} />
              <Text style={styles.filterMonthButtonText}>
                {mesGraficoFiltro === 'Todos' ? 'Todos os meses' : rotuloMesBase(mesGraficoFiltro)}
              </Text>
              <Ionicons name={filtroMesGraficoAberto ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
            </TouchableOpacity>
            {filtroMesGraficoAberto && <ScrollView nestedScrollEnabled style={styles.monthOptionsList}>
              {opcoesFiltroMesGrafico.map((opcao) => <TouchableOpacity
                key={opcao.valor}
                style={styles.formDropdownOption}
                onPress={() => { setMesGraficoFiltro(opcao.valor); setFiltroMesGraficoAberto(false) }}
              >
                <Text style={styles.formDropdownOptionText}>{opcao.label}</Text>
              </TouchableOpacity>)}
            </ScrollView>}
          </View>
          <View style={[styles.graphCard, desktop && styles.desktopGridItem]}>
            <Text style={styles.graphTitle}>Sessões por mês</Text>
            {dadosGraficosMensaisSelecionados.length === 0 ? <Text style={styles.graphEmpty}>Sem sessões no período selecionado.</Text> : dadosGraficosMensaisSelecionados.map((mes, index) => <View key={mes.mesBase} style={[styles.graphMonthlySessionRow, index === 0 && { borderTopWidth: 0 }]}>
              <Text numberOfLines={1} style={styles.graphMonthlySessionLabel}>{mes.label}</Text>
              <View style={styles.graphResultTrack}><View style={[styles.graphResultBar, { width: `${Math.max(3, (mes.quantidade / maiorContagemSessoesMes) * 100)}%`, backgroundColor: '#0284C7' }]} /></View>
              <Text style={styles.graphMonthlySessionCount}>{mes.quantidade}</Text>
            </View>)}
          </View>
          <View style={[styles.graphCard, desktop && styles.desktopGridItem]}>
            <Text style={styles.graphTitle}>Buy-in e lucro por mês</Text>
            <View style={styles.graphLegend}>
              <View style={styles.graphLegendItem}><View style={[styles.graphLegendDot, { backgroundColor: '#0284C7' }]} /><Text style={styles.graphLegendText}>Buy-in</Text></View>
              <View style={styles.graphLegendItem}><View style={[styles.graphLegendDot, { backgroundColor: '#15803D' }]} /><Text style={styles.graphLegendText}>Lucro</Text></View>
              <View style={styles.graphLegendItem}><View style={[styles.graphLegendDot, { backgroundColor: '#DC2626' }]} /><Text style={styles.graphLegendText}>Prejuízo</Text></View>
            </View>
            {dadosGraficosMensaisSelecionados.length === 0 ? <Text style={styles.graphEmpty}>Sem dados no período selecionado.</Text> : dadosGraficosMensaisSelecionados.map((mes, index) => {
              const buyInWidth = mes.buyIn > 0 ? Math.max(2, Math.min(100, (mes.buyIn / maiorFluxoMensal) * 100)) : 0
              const lucroWidth = mes.lucro > 0 ? Math.max(2, Math.min(100 - buyInWidth, (mes.lucro / maiorFluxoMensal) * 100)) : 0
              const prejuizoWidth = mes.lucro < 0 ? Math.max(2, Math.min(100 - buyInWidth, (Math.abs(mes.lucro) / maiorFluxoMensal) * 100)) : 0
              return <View key={mes.mesBase} style={[styles.graphMonthlySessionRow, index === 0 && { borderTopWidth: 0 }]}>
                <Text numberOfLines={1} style={[styles.graphMonthlySessionLabel, styles.graphMonthlyFinanceLabel]}>{mes.label}</Text>
                <View style={{ flex: 1 }}>
                  <View style={styles.graphMonthlyTrack}>
                    {prejuizoWidth > 0 && <View style={{ width: `${prejuizoWidth}%`, height: 10, minWidth: 2, flexShrink: 0, backgroundColor: '#DC2626' }} />}
                    {buyInWidth > 0 && <View style={{ width: `${buyInWidth}%`, height: 10, minWidth: 2, flexShrink: 0, backgroundColor: '#0284C7' }} />}
                    {lucroWidth > 0 && <View style={{ width: `${lucroWidth}%`, height: 10, minWidth: 2, flexShrink: 0, backgroundColor: '#15803D' }} />}
                  </View>
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.graphMonthlyValues}>
                  {mes.lucro >= 0 ? <>
                    <Text style={styles.graphMonthlyBuyInValue}>{formatarValorPokerCompacto(mes.buyIn)}</Text>
                    <Text style={styles.graphMonthlyValueSeparator}> | </Text>
                    <Text style={styles.graphMonthlyProfitValue}>{formatarValorPokerCompacto(mes.lucro)}</Text>
                  </> : <>
                    <Text style={styles.graphMonthlyLossValue}>{formatarValorPokerCompacto(mes.lucro)}</Text>
                    <Text style={styles.graphMonthlyValueSeparator}> | </Text>
                    <Text style={styles.graphMonthlyBuyInValue}>{formatarValorPokerCompacto(mes.buyIn)}</Text>
                  </>}
                </Text>
              </View>
            })}
          </View>
          <View style={[styles.graphCard, desktop && styles.desktopGridItem]}>
            <Text style={styles.graphTitle}>Resultado por clube</Text>
            {dadosGraficosLocais.length === 0
              ? <Text style={styles.graphEmpty}>Sem dados no período selecionado.</Text>
              : dadosGraficosLocais.slice(0, 8).map((local, index) => <View key={local.local} style={[styles.graphResultRow, index === 0 && { borderTopWidth: 0 }]}>
              <Text numberOfLines={1} style={styles.graphClubName}>{local.local}</Text>
              <View style={styles.graphResultTrack}><View style={[styles.graphResultBar, { width: `${Math.max(2, (Math.abs(local.net) / maiorResultadoLocalGraficos) * 100)}%`, backgroundColor: local.net >= 0 ? '#15803D' : '#DC2626' }]} /></View>
              <Text style={[styles.graphResultValue, { color: local.net >= 0 ? '#15803D' : '#DC2626' }]}>{formatarResultadoPoker(local.net, formatoNegativoPoker)}</Text>
            </View>)}
          </View>
          <View style={[styles.graphCard, desktop && styles.desktopGridItem]}>
            <Text style={styles.graphTitle}>Resultado por sessão</Text>
            <View style={styles.graphSortControls}>
              {([
                ['data_desc', 'Data ↓'], ['data_asc', 'Data ↑'],
                ['resultado_desc', 'Resultado ↓'], ['resultado_asc', 'Resultado ↑']
              ] as const).map(([valor, rotulo]) => <TouchableOpacity key={valor} accessibilityRole="button" accessibilityState={{ selected: ordenacaoResultadoGrafico === valor }} onPress={() => setOrdenacaoResultadoGrafico(valor)} style={[styles.graphSortButton, ordenacaoResultadoGrafico === valor && styles.graphSortButtonActive]}><Text style={[styles.graphSortText, ordenacaoResultadoGrafico === valor && styles.graphSortTextActive]}>{rotulo}</Text></TouchableOpacity>)}
            </View>
            {dadosResultadoOrdenados.length === 0 && <Text style={styles.graphEmpty}>Sem sessões no período selecionado.</Text>}
            {dadosResultadoOrdenados.map((sessao, index) => <View key={`${sessao.mesBase}|${sessao.data}`} style={[styles.graphResultRow, index === 0 && { borderTopWidth: 0 }]}>
              <Text style={styles.graphDate}>{formatarDataPokerCurta(sessao.data, sessao.mesBase).replace(/\/\d{2}$/, '')}</Text>
              <View style={styles.graphResultTrack}><View style={[styles.graphResultBar, { width: `${Math.max(2, (Math.abs(sessao.net) / maiorResultadoGraficos) * 100)}%`, backgroundColor: sessao.net >= 0 ? '#15803D' : '#DC2626' }]} /></View>
              <Text style={[styles.graphResultValue, { color: sessao.net >= 0 ? '#15803D' : '#DC2626' }]}>{formatarResultadoPoker(sessao.net, formatoNegativoPoker)}</Text>
            </View>)}
          </View>
        </View>}

        {visualizacaoSessoes === 'sessoes' && <View style={[styles.graphCard, { alignItems: 'center', paddingVertical: 34, gap: 9 }]}>
          <Ionicons name="construct-outline" size={30} color={colors.primary} />
          <Text style={styles.graphTitle}>Sessões em construção</Text>
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Esta área estará disponível em breve.</Text>
        </View>}

        {visualizacaoSessoes === 'calc' && <PloCalculator />}
        {visualizacaoSessoes === 'quiz' && <PokerLearn onFocoChange={setFocoLearn} />}
        {visualizacaoSessoes === 'agenda' && <PokerAgenda />}

        {/* ======================================================== */}
        {/* ABA SESSÕES (Resumo + Detalhe unificados)                 */}
        {/* Mês com setas, Líquido em destaque e um dia por linha que  */}
        {/* expande para mostrar os clubes, buy-ins, cashout e fotos.  */}
        {/* ======================================================== */}
        {visualizacaoSessoes === 'resumido' && <>
        {sessaoAtiva && <View style={ss.ativaAlerta} accessibilityRole="alert">
          {(() => {
            const visualAtivo = dadosVisuaisLocal(clubeSessaoAtiva(sessaoAtiva))
            const diaSemanaAtivo = diaDaSemanaPoker(sessaoAtiva.data_cartao, sessaoAtiva.mes_base)
            const investidoClube = sessaoAtiva.jogos.reduce((total, jogo) => total + totaisJogoSessao(jogo, lancamentosDoJogo(jogo)).investido, 0)
            const qtdJogos = sessaoAtiva.jogos.filter((jogo) => lancamentosDoJogo(jogo).length > 0).length
            return <>
              <View style={ss.ativaCabecalho}>
                <View style={ss.ativaSelo}>
                  <View style={[ss.led, ss.ledAceso]} />
                  <Text style={ss.ativaSeloTexto}>Sessão ativa</Text>
                </View>
                <Text style={ss.ativaData}>{`${formatarDataPoker(sessaoAtiva.data_cartao, sessaoAtiva.mes_base)}${diaSemanaAtivo ? ` · ${diaSemanaAtivo}` : ''}`}</Text>
              </View>
              <View style={ss.ativaClube}>
                <LogoClube nome={visualAtivo.nome} cor={visualAtivo.cor} logo={visualAtivo.logo} tamanho={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={ss.ativaClubeNome}>{visualAtivo.nome}</Text>
                  <Text numberOfLines={1} style={ss.ativaClubeSub}>{qtdJogos === 0 ? 'Nenhum jogo ainda' : `${qtdJogos} ${qtdJogos === 1 ? 'jogo' : 'jogos'} · investido R$ ${formatValorKpi(investidoClube)}`}</Text>
                </View>
              </View>
            </>
          })()}
          {(() => {
            const jogosVisiveis = sessaoAtiva.jogos.filter((jogo) => lancamentosDoJogo(jogo).length > 0)
            if (jogosVisiveis.length === 0) return null
            return <View style={ss.ativaJogos}>
              {jogosVisiveis.map((jogo) => {
                const itensJogo = lancamentosDoJogo(jogo)
                const { investido, totalParciais, parciais, resultado } = totaisJogoSessao(jogo, itensJogo)
                const entradasExtras = itensJogo.length - 1
                const finalizado = Boolean(jogo.finalizado_em)
                const resumo = finalizado
                  ? `Investido R$ ${formatValorKpi(investido)}${jogo.tipo === 'torneio' ? (jogo.itm ? ' · ITM' : ' · sem ITM') : ''}`
                  : `Investido R$ ${formatValorKpi(investido)}${entradasExtras > 0 ? ` · ${entradasExtras} ${jogo.tipo === 'torneio' ? (entradasExtras === 1 ? 'rebuy' : 'rebuys') : (entradasExtras === 1 ? 'reposição' : 'reposições')}` : ''}${parciais.length > 0 ? ` · parcial R$ ${formatValorKpi(totalParciais)}` : ''}`
                return <View key={jogo.id} style={[ss.ativaJogoCard, finalizado && ss.ativaJogoCardFinalizado]}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Detalhes de ${rotuloJogoSessao(jogo)}`} style={ss.ativaJogoTopo} onPress={() => setModalJogo({ jogoId: jogo.id, modo: 'detalhes' })}>
                    <View style={[ss.led, finalizado ? ss.ledApagado : ss.ledAceso]} accessibilityLabel={finalizado ? 'Jogo finalizado' : 'Jogo ativo'} />
                    <Ionicons name={jogo.tipo === 'torneio' ? 'trophy-outline' : 'cash-outline'} size={16} color={finalizado ? colors.muted : colors.primary} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={ss.ativaJogoTexto}>{jogo.tipo === 'cash' ? `Cash ${rotuloVarianteCash(jogo.variante)}`.trim() : `${jogo.torneio_hora ? `${jogo.torneio_hora} ` : ''}${jogo.torneio_nome || 'Torneio'}`}</Text>
                      <Text numberOfLines={1} style={ss.ativaJogoSub}>{resumo}</Text>
                    </View>
                    {finalizado && <Text style={[ss.ativaJogoResultado, { color: corResultadoPoker(resultado) }]}>{formatarResultadoPoker(resultado, formatoNegativoPoker, true)}</Text>}
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </TouchableOpacity>
                  {!finalizado && <View style={ss.ativaJogoBotoes}>
                    {(jogo.tipo === 'cash' || reentradaTorneio(jogo)) && <TouchableOpacity accessibilityRole="button" style={ss.ativaJogoAcao} onPress={() => abrirWizardSessao(sessaoAtiva, jogo)}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={ss.ativaJogoAcaoTexto}>{jogo.tipo === 'cash' ? '+ Fichas' : reentradaTorneio(jogo) === 'double_late' ? '+ Double late' : '+ Rebuy'}</Text>
                    </TouchableOpacity>}
                    {jogo.tipo === 'cash' && <TouchableOpacity accessibilityRole="button" style={ss.ativaJogoAcao} onPress={() => setModalJogo({ jogoId: jogo.id, modo: 'parcial' })}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={ss.ativaJogoAcaoTexto}>+ Cashout parcial</Text>
                    </TouchableOpacity>}
                    <TouchableOpacity accessibilityRole="button" style={[ss.ativaJogoAcao, ss.ativaJogoFinalizar]} onPress={() => setModalJogo({ jogoId: jogo.id, modo: 'finalizar' })}>
                      <Ionicons name="flag-outline" size={14} color="#fff" />
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[ss.ativaJogoAcaoTexto, { color: '#fff' }]}>Finalizar</Text>
                    </TouchableOpacity>
                  </View>}
                </View>
              })}
            </View>
          })()}
          <TouchableOpacity accessibilityRole="button" style={ss.ativaAddJogo} onPress={() => abrirWizardSessao(sessaoAtiva)}>
            <Ionicons name="add-circle" size={20} color="#fff" />
            <Text style={ss.ativaAddJogoTexto}>Adicionar jogo</Text>
          </TouchableOpacity>
          {clubesEncerradosDaSessao.length > 0 && (() => {
            const totalEncerrados = clubesEncerradosDaSessao.reduce((total, sessaoClube) => total + totaisSessaoDB(sessaoClube).resultado, 0)
            return <View style={ss.encerradosCaixa}>
              <View style={ss.encerradosTopo}>
                <Text style={ss.clubesEncerradosTitulo}>Clubes encerrados</Text>
                <Text style={[ss.encerradosTotal, { color: corResultadoPoker(totalEncerrados) }]}>{formatarResultadoPoker(totalEncerrados, formatoNegativoPoker, true)}</Text>
              </View>
              {clubesEncerradosDaSessao.map((sessaoClube, indice) => {
                const visual = dadosVisuaisLocal(sessaoClube.local)
                const resultadoClube = totaisSessaoDB(sessaoClube).resultado
                const aberto = Boolean(sessoesExpandidas[`ativa|${sessaoClube.id}`])
                return <View key={sessaoClube.id} style={indice > 0 && ss.clubeEncerradoDivisor}>
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={`${aberto ? 'Recolher' : 'Ver'} resumo de ${visual.nome}`} style={ss.clubeEncerradoLinha} onPress={() => setSessoesExpandidas((atuais) => ({ ...atuais, [`ativa|${sessaoClube.id}`]: !aberto }))}>
                    <LogoClube nome={visual.nome} cor={visual.cor} logo={visual.logo} tamanho={22} />
                    <Text numberOfLines={1} style={ss.clubeEncerradoNome}>{visual.nome}<Text style={ss.clubeEncerradoJogos}>{`  ${sessaoClube.jogos.length} ${sessaoClube.jogos.length === 1 ? 'jogo' : 'jogos'}`}</Text></Text>
                    <Text style={[ss.clubeEncerradoResultado, { color: corResultadoPoker(resultadoClube) }]}>{formatarResultadoPoker(resultadoClube, formatoNegativoPoker, true)}</Text>
                    <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
                  </TouchableOpacity>
                  {aberto && <View style={{ paddingBottom: 6 }}>
                    {sessaoClube.jogos.map((jogoDB) => {
                      const jogo = jogoParaVisao(jogoDB, sessaoClube)
                      const { investido, cashouts: cashoutJogo, resultado } = totaisJogoSessao(jogo, lancamentosDoJogoDB(jogoDB, sessaoClube))
                      return <TouchableOpacity key={jogo.id} accessibilityRole="button" accessibilityLabel={`Movimentações de ${rotuloJogoSessao(jogo)}`} style={ss.jogoLinha} onPress={() => setModalJogo({ jogoId: jogo.id, modo: 'detalhes' })}>
                        <Ionicons name={jogo.tipo === 'torneio' ? 'trophy-outline' : 'cash-outline'} size={15} color={colors.primary} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={ss.ativaJogoTexto}>{jogo.tipo === 'cash' ? `Cash ${rotuloVarianteCash(jogo.variante)}`.trim() : `${jogo.torneio_hora ? `${jogo.torneio_hora} ` : ''}${jogo.torneio_nome || 'Torneio'}`}</Text>
                          <Text numberOfLines={1} style={ss.ativaJogoSub}>{`Investido R$ ${formatValorKpi(investido)} · ${jogo.tipo === 'torneio' ? (jogo.itm ? `ITM R$ ${formatValorKpi(cashoutJogo)}` : 'sem ITM') : `cashout R$ ${formatValorKpi(cashoutJogo)}`}`}</Text>
                        </View>
                        <Text style={[ss.ativaJogoResultado, { color: corResultadoPoker(resultado) }]}>{formatarResultadoPoker(resultado, formatoNegativoPoker, true)}</Text>
                        <Ionicons name="chevron-forward" size={15} color={colors.muted} />
                      </TouchableOpacity>
                    })}
                    {sessaoClube.jogos.length === 0 && <Text style={ss.clubeVazio}>Nenhum jogo neste clube.</Text>}
                  </View>}
                </View>
              })}
            </View>
          })()}
          <View style={ss.ativaRodape}>
            <TouchableOpacity accessibilityRole="button" style={ss.ativaRodapeBotao} onPress={abrirTrocaClube}>
              <Ionicons name="swap-horizontal-outline" size={16} color={colors.primary} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={ss.ativaRodapeTexto}>Encerrar clube</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={ss.ativaRodapeBotao} onPress={() => setEncerrarSessaoConfirmar(true)}>
              <Ionicons name="flag-outline" size={16} color="#B45309" />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[ss.ativaRodapeTexto, { color: '#B45309' }]}>Encerrar sessão</Text>
            </TouchableOpacity>
          </View>
        </View>}

        {!sessaoAtiva && <>
        <View style={ss.mesNav}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mês anterior" style={ss.mesSeta} onPress={() => irParaMes(-1)}>
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Escolher mês" accessibilityState={{ expanded: filtroMesAberto }} style={ss.mesRotulo} onPress={() => setFiltroMesAberto((aberto) => !aberto)}>
            <Text numberOfLines={1} style={ss.mesRotuloTexto}>{mesFiltro === 'Todos' ? 'Todos os meses' : rotuloMesBase(mesFiltro)}</Text>
            <Ionicons name={filtroMesAberto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Próximo mês" style={ss.mesSeta} onPress={() => irParaMes(1)}>
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
        {filtroMesAberto && <ScrollView nestedScrollEnabled style={[styles.monthOptionsList, { marginBottom: 12 }]}>
          <TouchableOpacity style={styles.formDropdownOption} onPress={() => { setMesFiltro('Todos'); setFiltroMesAberto(false) }}><Text style={styles.formDropdownOptionText}>Todos os meses</Text></TouchableOpacity>
          {opcoesFiltroMesBase.map((opcao) => <TouchableOpacity key={opcao.valor} style={styles.formDropdownOption} onPress={() => { setMesFiltro(opcao.valor); setFiltroMesAberto(false) }}><Text style={styles.formDropdownOptionText}>{opcao.label}</Text></TouchableOpacity>)}
        </ScrollView>}

        <View style={ss.hero}>
          <Text style={ss.heroRotulo}>{mesFiltro === 'Todos' ? 'Líquido total' : `Líquido de ${rotuloMesBase(mesFiltro).split(' ')[0].toLocaleLowerCase('pt-BR')}`}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[ss.heroValor, { color: corResultadoPoker(totalNetGeral) }]}>{formatarResultadoPoker(totalNetGeral, formatoNegativoPoker)}</Text>
          <Text style={ss.heroSub}>{diasListados.length === 0 ? 'Sem sessões' : `${diasListados.length} ${diasListados.length === 1 ? 'sessão' : 'sessões'} · ${sessoesNoLucro} no lucro`}</Text>
          <View style={ss.heroLinha}>
            <View style={ss.heroItem}><Text style={ss.heroItemRotulo}>Buy-ins</Text><Text numberOfLines={1} adjustsFontSizeToFit style={ss.heroItemValor}>R$ {formatValorKpi(totalSacadoGeral)}</Text></View>
            <View style={ss.heroItem}><Text style={ss.heroItemRotulo}>Cashout</Text><Text numberOfLines={1} adjustsFontSizeToFit style={ss.heroItemValor}>R$ {formatValorKpi(totalCashoutGeral)}</Text></View>
            <View style={ss.heroItem}><Text style={ss.heroItemRotulo}>Taxas</Text><Text numberOfLines={1} adjustsFontSizeToFit style={ss.heroItemValor}>R$ {formatValorKpi(totalTaxaGeral)}</Text></View>
          </View>
        </View>
        </>}

        {/* Sessões encerradas do mês: um card por dia (a sessão), com os clubes dentro, e em cada clube os jogos. */}
        {/* No computador, as sessões recolhidas ficam em duas colunas e a expandida ocupa a largura toda. */}
        {!sessaoAtiva && <View style={desktop ? styles.desktopGrid : ss.listaDias}>
        {diasListados.map((dia) => {
          const mesBaseDia = dia.data.slice(0, 7)
          const expandida = Boolean(sessoesExpandidas[dia.data])
          const dataFormatada = formatarDataPoker(dia.data, mesBaseDia)
          const [diaNumero = dataFormatada, mesAbreviado = ''] = dataFormatada.split('/')
          const diaSemana = diaDaSemanaPoker(dia.data, mesBaseDia)
          const resultadoTexto = formatarResultadoPoker(dia.resultado, formatoNegativoPoker, true)
          const nomesClubes = dia.clubes.map((sessao) => dadosVisuaisLocal(sessao.local).nome)
          const quantidadeJogos = dia.clubes.reduce((total, sessao) => total + sessao.jogos.length, 0)
          return (
            <View key={dia.data} style={[ss.diaCard, desktop && (expandida ? { width: '100%' } : styles.desktopGridItem)]}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: expandida }}
                accessibilityLabel={`${dataFormatada}, ${nomesClubes.join(' e ')}, resultado ${resultadoTexto}. ${expandida ? 'Recolher' : 'Ver'} clubes e jogos`}
                onPress={() => setSessoesExpandidas((atuais) => ({ ...atuais, [dia.data]: !expandida }))}
                style={ss.diaLinha}
              >
                <View style={ss.diaData}>
                  <Text style={ss.diaNumero}>{diaNumero}</Text>
                  <Text style={ss.diaMes}>{diaSemana ? `${mesAbreviado} · ${diaSemana}` : mesAbreviado}</Text>
                </View>
                <View style={ss.diaMeio}>
                  <View style={ss.diaLogos}>
                    <View style={ss.logosEmpilhados}>
                      {dia.clubes.map((sessao, indice) => {
                        const visual = dadosVisuaisLocal(sessao.local)
                        return <View key={sessao.id} style={[ss.logoEmpilhado, indice > 0 && { marginLeft: -8 }]}><LogoClube nome={visual.nome} cor={visual.cor} logo={visual.logo} tamanho={24} /></View>
                      })}
                    </View>
                    <Text numberOfLines={1} style={ss.sessaoClubeNome}>{nomesClubes.join(' + ')}</Text>
                  </View>
                  <Text numberOfLines={1} style={ss.diaSub}>{`${dia.clubes.length > 1 ? `${dia.clubes.length} clubes · ` : ''}${quantidadeJogos} ${quantidadeJogos === 1 ? 'jogo' : 'jogos'} · buy-in R$ ${formatValorKpi(dia.buyin)}${dia.taxas > 0 ? ` · taxa R$ ${formatValorKpi(dia.taxas)}` : ''}`}</Text>
                </View>
                <Text numberOfLines={1} style={[ss.diaResultado, { color: corResultadoPoker(dia.resultado) }]}>{resultadoTexto}</Text>
                <Ionicons name={expandida ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </TouchableOpacity>

              {expandida && <View style={ss.diaCorpo}>
                {dia.clubes.map((sessao) => {
                  const totais = totaisSessaoDB(sessao)
                  const visual = dadosVisuaisLocal(sessao.local)
                  const localCanonico = nomeLocalCanonico(sessao.local, configuracoesLocais)
                  const chaveFotosLocal = `${mesBaseDia}|${sessao.data}|${localCanonico}`
                  const fotosLocal = fotosPoker.filter((foto) => foto.data_cartao === sessao.data && nomeLocalCanonico(foto.local, configuracoesLocais) === localCanonico)
                  const quantidadeFotosLocal = metadadosContagemFotos.filter((foto) => foto.data_cartao === sessao.data && nomeLocalCanonico(foto.local, configuracoesLocais) === localCanonico).length
                  return <View key={sessao.id} style={[ss.clubeCard, { borderTopColor: visual.cor }]}>
                    <View style={ss.clubeTopo}>
                      <LogoClube nome={visual.nome} cor={visual.cor} logo={visual.logo} tamanho={30} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={ss.clubeNome}>{visual.nome}</Text>
                        <Text numberOfLines={1} style={ss.clubeSub}>{`${sessao.jogos.length} ${sessao.jogos.length === 1 ? 'jogo' : 'jogos'} · buy-in R$ ${formatValorKpi(totais.buyin)} · cashout R$ ${formatValorKpi(totais.cashout)}`}</Text>
                      </View>
                      <Text numberOfLines={1} style={[ss.clubeResultado, { color: corResultadoPoker(totais.resultado) }]}>{formatarResultadoPoker(totais.resultado, formatoNegativoPoker, true)}</Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Mais opções de ${visual.nome}`}
                        style={ss.botaoMais}
                        onPress={() => setMenuAcoes({
                          titulo: `${dataFormatada} · ${visual.nome}`,
                          acoes: [
                            { rotulo: 'Anexar fotos', icone: 'images-outline', onPress: () => void anexarFotosLocal(mesBaseDia, sessao.data, localCanonico) },
                            { rotulo: 'Excluir clube desta sessão', icone: 'trash-outline', perigo: true, onPress: () => setSessaoDBExcluir(sessao) }
                          ]
                        })}
                      >
                        <Ionicons name="ellipsis-horizontal" size={18} color={colors.muted} />
                      </TouchableOpacity>
                    </View>

                    <View style={ss.clubeJogos}>
                      {sessao.jogos.map((jogoDB) => {
                        const jogo = jogoParaVisao(jogoDB, sessao)
                        const itensJogo = lancamentosDoJogoDB(jogoDB, sessao)
                        const { investido, cashouts: cashoutJogo, resultado } = totaisJogoSessao(jogo, itensJogo)
                        const entradasExtras = itensJogo.length - 1
                        const sub = [
                          `Investido R$ ${formatValorKpi(investido)}`,
                          entradasExtras > 0 ? `${entradasExtras} ${jogo.tipo === 'torneio' ? (entradasExtras === 1 ? 'rebuy' : 'rebuys') : (entradasExtras === 1 ? 'reposição' : 'reposições')}` : '',
                          jogo.tipo === 'torneio' ? (jogo.itm ? 'ITM' : 'sem ITM') : `cashout R$ ${formatValorKpi(cashoutJogo)}`
                        ].filter(Boolean).join(' · ')
                        return <TouchableOpacity key={jogo.id} accessibilityRole="button" accessibilityLabel={`Movimentações de ${rotuloJogoSessao(jogo)}`} style={ss.jogoLinha} onPress={() => setModalJogo({ jogoId: jogo.id, modo: 'detalhes' })}>
                          <Ionicons name={jogo.tipo === 'torneio' ? 'trophy-outline' : 'cash-outline'} size={16} color={colors.primary} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text numberOfLines={1} style={ss.ativaJogoTexto}>{jogo.tipo === 'cash' ? `Cash ${rotuloVarianteCash(jogo.variante)}`.trim() : `${jogo.torneio_hora ? `${jogo.torneio_hora} ` : ''}${jogo.torneio_nome || 'Torneio'}`}</Text>
                            <Text numberOfLines={1} style={ss.ativaJogoSub}>{sub}</Text>
                          </View>
                          <Text style={[ss.ativaJogoResultado, { color: corResultadoPoker(resultado) }]}>{formatarResultadoPoker(resultado, formatoNegativoPoker, true)}</Text>
                          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                        </TouchableOpacity>
                      })}
                      {sessao.jogos.length === 0 && <Text style={ss.clubeVazio}>Nenhum jogo neste clube.</Text>}
                    </View>

                    <View style={ss.fotosArea}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityState={{ expanded: Boolean(menusFotosAbertos[chaveFotosLocal]) }}
                        accessibilityLabel={`${menusFotosAbertos[chaveFotosLocal] ? 'Recolher' : 'Mostrar'} fotos de ${visual.nome}`}
                        onPress={() => void alternarMenuFotos(mesBaseDia, sessao.data, localCanonico, [localCanonico, ...(visual.aliases || [])])}
                        style={ss.fotosToggle}
                      >
                        <Ionicons name="images-outline" size={16} color={quantidadeFotosLocal > 0 ? colors.primary : colors.muted} />
                        <Text style={[ss.fotosToggleTexto, quantidadeFotosLocal > 0 && { color: colors.primary }]}>{quantidadeFotosLocal > 0 ? `Fotos (${quantidadeFotosLocal})` : 'Sem fotos'}</Text>
                        {fotosCarregando[chaveFotosLocal]
                          ? <ActivityIndicator size="small" color={colors.primary} />
                          : <Ionicons name={menusFotosAbertos[chaveFotosLocal] ? 'chevron-up' : 'chevron-down'} size={15} color={colors.muted} />}
                      </TouchableOpacity>
                      {menusFotosAbertos[chaveFotosLocal] && !fotosCarregando[chaveFotosLocal] && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ss.fotosLista}>
                        {fotosLocal.map((foto) => <View key={foto.id} style={ss.fotoMiniatura}>
                          <TouchableOpacity accessibilityRole="imagebutton" accessibilityLabel={`Visualizar ${foto.nome_arquivo}`} onPress={() => void abrirFotoPoker(foto)}>
                            <Image source={{ uri: foto.thumbnailUrl }} style={ss.fotoImagem} />
                          </TouchableOpacity>
                          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Excluir foto ${foto.nome_arquivo}`} onPress={() => setFotoExcluirConfirmar(foto)} style={ss.fotoExcluir}>
                            <Ionicons name="close" size={14} color="#fff" />
                          </TouchableOpacity>
                        </View>)}
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Anexar fotos em ${visual.nome}`} disabled={enviandoFotosLocal === chaveFotosLocal} style={ss.fotoAdicionar} onPress={() => void anexarFotosLocal(mesBaseDia, sessao.data, localCanonico)}>
                          {enviandoFotosLocal === chaveFotosLocal ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="camera-outline" size={20} color={colors.muted} />}
                        </TouchableOpacity>
                      </ScrollView>}
                    </View>
                  </View>
                })}
              </View>}
            </View>
          )
        })}
        </View>}

        {!sessaoAtiva && diasListados.length === 0 && (
          <View style={ss.vazio}>
            <Text style={ss.vazioTitulo}>Nenhuma sessão neste mês</Text>
            <Text style={ss.vazioTexto}>Abra uma sessão e escolha cash game ou torneio.</Text>
            <TouchableOpacity accessibilityRole="button" style={ss.vazioBotao} onPress={abrirNovaSessao}>
              <Text style={ss.vazioBotaoTexto}>Adicionar sessão</Text>
            </TouchableOpacity>
          </View>
        )}
        </>}
      </ScrollView>

      {visualizacaoSessoes === 'resumido' && <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={sessaoAtiva ? 'Adicionar jogo à sessão ativa' : 'Adicionar sessão'}
        style={[ss.fab, desktop && ss.fabDesktop]}
        onPress={() => sessaoAtiva ? abrirWizardSessao(sessaoAtiva) : abrirNovaSessao()}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>}

      {/* Menu ⋯ (ações do dia, do clube e do buy-in) */}
      <Modal visible={Boolean(menuAcoes)} transparent animationType="fade" onRequestClose={() => setMenuAcoes(null)}>
        <View style={[ss.sheetFundo, desktop && ss.sheetFundoDesktop]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar menu" style={StyleSheet.absoluteFill} onPress={() => setMenuAcoes(null)} />
          <View style={[ss.sheet, desktop && ss.sheetDesktop]}>
            <Text numberOfLines={1} style={ss.sheetTitulo}>{menuAcoes?.titulo}</Text>
            {menuAcoes?.acoes.map((acao) => <TouchableOpacity key={acao.rotulo} accessibilityRole="button" style={ss.sheetItem} onPress={() => executarAcaoMenu(acao)}>
              <Ionicons name={acao.icone} size={19} color={acao.perigo ? '#B91C1C' : colors.primary} />
              <Text style={[ss.sheetItemTexto, acao.perigo && { color: '#B91C1C' }]}>{acao.rotulo}</Text>
            </TouchableOpacity>)}
            <TouchableOpacity accessibilityRole="button" style={ss.sheetCancelar} onPress={() => setMenuAcoes(null)}>
              <Text style={ss.sheetCancelarTexto}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(fotoVisualizando)} transparent animationType="fade" onRequestClose={() => setFotoVisualizando(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.96)', justifyContent: 'center', alignItems: 'center', padding: 18 }}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar foto" onPress={() => setFotoVisualizando(null)} style={{ alignSelf: 'flex-end', padding: 10, marginBottom: 8 }}><Ionicons name="close" size={28} color="#fff" /></TouchableOpacity>
          {fotoVisualizando?.url
            ? <Image source={{ uri: fotoVisualizando.url }} resizeMode="contain" style={{ width: '100%', height: '82%' }} />
            : <ActivityIndicator size="large" color="#fff" style={{ height: '82%' }} />}
          <Text numberOfLines={1} style={{ color: '#fff', marginTop: 10 }}>{fotoVisualizando?.nome_arquivo}</Text>
        </View>
      </Modal>
      <Modal visible={Boolean(fotoExcluirConfirmar)} transparent animationType="fade" onRequestClose={() => setFotoExcluirConfirmar(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.deleteConfirmIcon}><Ionicons name="trash-outline" size={23} color="#DC2626" /></View>
            <Text style={styles.modalTitulo}>Excluir foto anexada?</Text>
            <Text style={styles.modalSub}>{fotoExcluirConfirmar?.nome_arquivo} será removida do Storage e não poderá ser recuperada.</Text>
            <View style={styles.modalBotoes}>
              <TouchableOpacity style={styles.btnCancelar} onPress={() => setFotoExcluirConfirmar(null)}><Text style={styles.btnCancelarTexto}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnExcluirConfirmar} onPress={() => void confirmarExclusaoFoto()}><Text style={styles.btnExcluirConfirmarTexto}>Excluir foto</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* SESSÃO ATIVA: assistente de 4 etapas (modalidade, jogo, buy-in, pagamento) */}
      <PokerSessaoWizard
        visible={Boolean(wizardContexto)}
        contexto={wizardContexto}
        configuracoesLocais={configuracoesLocais}
        taxaPadraoPercentual={taxaPadraoPercentual}
        dadosVisuaisLocal={dadosVisuaisLocal}
        onCancelar={() => setWizardContexto(null)}
        onConfirmar={confirmarWizardSessao}
      />

      {(() => {
        const sessaoDoJogo = modalJogo ? sessoesDB.find((sessao) => sessao.jogos.some((jogo) => jogo.id === modalJogo.jogoId)) || null : null
        const jogoDB = sessaoDoJogo?.jogos.find((jogo) => jogo.id === modalJogo?.jogoId) || null
        const jogoAberto = sessaoDoJogo && jogoDB ? jogoParaVisao(jogoDB, sessaoDoJogo) : null
        return <PokerJogoSessaoModal
          visible={Boolean(jogoAberto)}
          modo={modalJogo?.modo || 'detalhes'}
          jogo={jogoAberto}
          titulo={jogoAberto ? rotuloJogoSessao(jogoAberto) : ''}
          lancamentos={sessaoDoJogo && jogoDB ? lancamentosDoJogoDB(jogoDB, sessaoDoJogo) : []}
          onTrocarModo={(modo) => setModalJogo((atual) => atual && { ...atual, modo })}
          onFechar={() => setModalJogo(null)}
          onAdicionarCashoutParcial={(valor) => adicionarCashoutParcialJogo(modalJogo?.jogoId || '', valor)}
          onFinalizar={(dados) => finalizarJogoSessao(modalJogo?.jogoId || '', dados)}
          onSalvarEdicao={async (alteracoes, excluidosIds) => {
            try {
              await editarMovimentosPoker(alteracoes, excluidosIds)
              await recarregarSessoesPoker()
              setModalJogo((atual) => atual && { ...atual, modo: 'detalhes' })
              notify('Jogo atualizado', excluidosIds.length > 0 ? `${excluidosIds.length} ${excluidosIds.length === 1 ? 'lançamento excluído' : 'lançamentos excluídos'} e valores salvos.` : 'Valores salvos.')
            } catch (erro: any) {
              notify('Alteração não salva', erro?.message || 'Confira sua conexão e tente novamente.')
              throw erro
            }
          }}
          onAdicionarAjuste={async (valor) => {
            if (!jogoDB) return
            try {
              await inserirMovimentoPoker({ jogo_id: jogoDB.id, tipo: 'cashout', subtipo: 'ajuste', descricao: 'Ajuste', valor, mes_base: sessaoDoJogo?.mes_base || undefined })
              await recarregarSessoesPoker()
              setModalJogo((atual) => atual && { ...atual, modo: 'detalhes' })
            } catch (erro: any) {
              notify('Ajuste não salvo', erro?.message || 'Confira sua conexão e tente novamente.')
              throw erro
            }
          }}
        />
      })()}

      <Modal visible={encerrarSessaoConfirmar} transparent animationType="fade" onRequestClose={() => setEncerrarSessaoConfirmar(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Encerrar sessão ativa?</Text>
            {(() => {
              const ativos = (sessaoAtiva?.jogos || []).filter((jogo) => !jogo.finalizado_em && lancamentosDoJogo(jogo).length > 0).length
              const bloqueado = ativos > 0
              return <>
                {bloqueado
                  ? <Text style={[styles.modalSub, { color: '#B45309', fontWeight: '700' }]}>Encerre os jogos ativos antes de encerrar a sessão.</Text>
                  : <Text style={styles.modalSub}>Depois de encerrar, o resultado do mês e as sessões anteriores voltam a aparecer e você pode abrir uma nova sessão.</Text>}
                <View style={ss.encerrarBotoes}>
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: bloqueado }} disabled={bloqueado} style={[ss.ativaBotaoPrimario, bloqueado && { opacity: 0.4 }]} onPress={() => void encerrarSessaoAtiva()}>
                    <Text style={ss.ativaBotaoPrimarioTexto}>Encerrar sessão</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" style={ss.sheetCancelar} onPress={() => setEncerrarSessaoConfirmar(false)}>
                    <Text style={ss.sheetCancelarTexto}>Continuar jogando</Text>
                  </TouchableOpacity>
                </View>
              </>
            })()}
          </View>
        </View>
      </Modal>

      {/* ENCERRAR CLUBE: fecha o clube atual e continua a sessão em outro */}
      <Modal visible={trocaClubeAberta} transparent animationType="fade" onRequestClose={() => setTrocaClubeAberta(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.modalTitulo}>Encerrar clube</Text><Text style={styles.modalSub}>{sessaoAtiva ? `${dadosVisuaisLocal(clubeSessaoAtiva(sessaoAtiva)).nome} será encerrado e a sessão continua ativa no clube que você escolher.` : ''}</Text></View><TouchableOpacity onPress={() => setTrocaClubeAberta(false)}><Ionicons name="close" size={22} color={colors.muted} /></TouchableOpacity></View>
            <Text style={styles.inputLabel}>Próximo clube</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{locaisCadastrados
              .filter((local) => !sessaoAtiva || nomeLocalCanonico(local, configuracoesLocais) !== nomeLocalCanonico(clubeSessaoAtiva(sessaoAtiva), configuracoesLocais))
              .map((local) => {
                const visual = dadosVisuaisLocal(local)
                const ativo = novoClubeSessao === local
                return <TouchableOpacity key={local} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[ss.novaSessaoClube, ativo && ss.novaSessaoClubeAtivo]} onPress={() => setNovoClubeSessao(local)}>
                  <LogoClube nome={visual.nome} cor={visual.cor} logo={visual.logo} tamanho={24} />
                  <Text style={[ss.novaSessaoClubeTexto, ativo && { color: colors.primary }]}>{visual.nome}</Text>
                </TouchableOpacity>
              })}</View>
            <View style={styles.modalBotoes}>
              <TouchableOpacity style={styles.btnCancelar} onPress={() => setTrocaClubeAberta(false)}><Text style={styles.btnCancelarTexto}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.btnSalvar, (!novoClubeSessao || trocandoClube) && { opacity: 0.5 }]} disabled={!novoClubeSessao || trocandoClube} onPress={() => void confirmarTrocaClube()}>{trocandoClube ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnSalvarTexto}>Trocar de clube</Text>}</TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL NOVA SESSÃO: data e clube */}
      <Modal visible={modalNovaSessaoVisible} transparent animationType="fade" onRequestClose={() => setModalNovaSessaoVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}><View><Text style={styles.modalTitulo}>Nova sessão</Text><Text style={styles.modalSub}>Escolha a data e o clube. Em seguida você diz se vai jogar cash game ou torneio.</Text></View><TouchableOpacity onPress={() => setModalNovaSessaoVisible(false)}><Ionicons name="close" size={22} color={colors.muted} /></TouchableOpacity></View>
            <ScrollView>
              <Text style={styles.inputLabel}>Data da sessão</Text>
              <TouchableOpacity style={styles.formMonthButton} onPress={() => { setMesCalendario(chaveMesDaDataCartao(formDataCartao, formMesBase)); setCalendarioAberto(!calendarioAberto) }}><Text style={styles.formMonthButtonText}>{formatarDataPoker(formDataCartao, formMesBase)}</Text><Ionicons name="calendar-outline" size={16} color={colors.primary} /></TouchableOpacity>
              {calendarioAberto && <View style={styles.calendarPanel}><View style={styles.calendarHeader}><TouchableOpacity style={styles.calendarNavButton} onPress={() => setMesCalendario((mes) => deslocarMes(mes, -1))}><Ionicons name="chevron-back" size={18} color={colors.primary} /></TouchableOpacity><Text style={styles.calendarMonthTitle}>{rotuloMesBase(mesCalendario)}</Text><TouchableOpacity style={styles.calendarNavButton} onPress={() => setMesCalendario((mes) => deslocarMes(mes, 1))}><Ionicons name="chevron-forward" size={18} color={colors.primary} /></TouchableOpacity></View><View style={styles.calendarGrid}>{['D','S','T','Q','Q','S','S'].map((d,i)=><Text key={`weekday-${i}`} style={styles.calendarWeekday}>{d}</Text>)}{diasCalendario.map((dia,i)=>!dia?<View key={`empty-${i}`} style={styles.calendarDayEmpty}/>:<TouchableOpacity key={dia} style={[styles.calendarDayButton, formDataCartao===dataCartaoSelecionada(dia,mesCalendario)&&styles.calendarDayButtonSelected]} onPress={()=>{setFormDataCartao(dataCartaoSelecionada(dia,mesCalendario));setCalendarioAberto(false)}}><Text style={styles.calendarDayText}>{dia}</Text></TouchableOpacity>)}</View><TouchableOpacity style={styles.calendarTodayButton} onPress={()=>{setFormDataCartao(dataPokerHoje());setMesCalendario(mesBaseHojeKey());setCalendarioAberto(false)}}><Text style={styles.calendarTodayButtonText}>Voltar para hoje</Text></TouchableOpacity></View>}
              <Text style={[styles.inputLabel, { marginTop: 14 }]}>Clube</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{locaisCadastrados.map((local) => {
                const visual = dadosVisuaisLocal(local)
                const ativo = formLocal === local
                return <TouchableOpacity key={local} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[ss.novaSessaoClube, ativo && ss.novaSessaoClubeAtivo]} onPress={() => setFormLocal(local)}>
                  <LogoClube nome={visual.nome} cor={visual.cor} logo={visual.logo} tamanho={24} />
                  <Text style={[ss.novaSessaoClubeTexto, ativo && { color: colors.primary }]}>{visual.nome}</Text>
                </TouchableOpacity>
              })}</View>
              <Text style={ss.novaSessaoAviso}>Só pode haver uma sessão ativa por vez. Enquanto ela estiver aberta, o resultado do mês e as sessões anteriores ficam ocultos.</Text>
              <View style={styles.modalBotoes}><TouchableOpacity style={styles.btnCancelar} onPress={() => setModalNovaSessaoVisible(false)}><Text style={styles.btnCancelarTexto}>Cancelar</Text></TouchableOpacity><TouchableOpacity style={styles.btnSalvar} onPress={() => void confirmarNovaSessao()}><Text style={styles.btnSalvarTexto}>Iniciar sessão</Text></TouchableOpacity></View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={Boolean(sessaoDBExcluir)} transparent animationType="fade" onRequestClose={() => setSessaoDBExcluir(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.deleteConfirmIcon}><Ionicons name="trash-outline" size={23} color="#DC2626" /></View>
            <Text style={styles.modalTitulo}>Excluir clube da sessão?</Text>
            <Text style={styles.modalSub}>{sessaoDBExcluir ? `${dadosVisuaisLocal(sessaoDBExcluir.local).nome} em ${formatarDataPoker(sessaoDBExcluir.data, sessaoDBExcluir.data.slice(0, 7))}, com ${sessaoDBExcluir.jogos.length} ${sessaoDBExcluir.jogos.length === 1 ? 'jogo' : 'jogos'} e todas as movimentações, será apagada.` : ''}</Text>
            <View style={styles.modalBotoes}>
              <TouchableOpacity style={styles.btnCancelar} onPress={() => setSessaoDBExcluir(null)}><Text style={styles.btnCancelarTexto}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.btnExcluirConfirmar} onPress={() => void confirmarExclusaoSessaoDB()}><Text style={styles.btnExcluirConfirmarTexto}>Excluir</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 110
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    rowGap: 8,
    marginBottom: 14
  },
  headerTitleGroup: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 0
  },
  viewModeSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
    marginBottom: 14,
    flexWrap: 'wrap'
  },
  viewModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  viewModeTabButton: {
    minWidth: 62,
    paddingHorizontal: 6
  },
  viewModeMenuButton: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    gap: 6
  },
  viewModeMenuButtonText: {
    fontSize: 12
  },
  viewModeSubSwitch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    gap: 2,
    padding: 3,
    marginTop: -6,
    marginBottom: 14,
    borderRadius: 9,
    backgroundColor: colors.border
  },
  viewModeSubButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7
  },
  viewModeSubButtonActive: {
    backgroundColor: colors.surface
  },
  viewModeSubButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary
  },
  viewModeSubButtonTextActive: {
    color: colors.primary
  },
  viewModeButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary
  },
  viewModeButtonText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary
  },
  viewModeButtonTextActive: {
    color: '#fff'
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10
  },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2
  },
  kpiSecondRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
    alignItems: 'stretch'
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '900',
    marginVertical: 2
  },
  kpiHint: {
    fontSize: 10,
    color: colors.muted
  },
  taxaBoxAmarela: {
    flex: 1,
    backgroundColor: '#FEF08A',
    borderColor: '#FACC15',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2
  },
  taxaBoxLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#854D0E'
  },
  taxaValorWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginVertical: 2
  },
  taxaBoxValor: {
    fontSize: 18,
    fontWeight: '900',
    color: '#713F12'
  },
  taxaBoxHint: {
    fontSize: 9,
    color: '#A16207',
    fontWeight: '600'
  },
  netGeralCard: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'space-around'
  },
  netCol: {
    alignItems: 'center'
  },
  netDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border
  },
  netMiniLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 0.5
  },
  netMiniVal: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginTop: 2
  },
  netDestaqueVal: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2
  },
  filtrosRow: {
    marginBottom: 10
  },
  filtroChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  filtroChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  filtroChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted
  },
  filtroChipTextActive: {
    color: '#fff'
  },
  filterMonthButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surface
  },
  filterMonthButtonText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700'
  },
  legendaRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
    flexWrap: 'wrap'
  },
  legendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  legendaCor: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#CBD5E1'
  },
  legendaTexto: {
    fontSize: 11,
    color: colors.textSecondary
  },
  sessaoCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 3
  },
  sessaoCardAberta: {
    borderColor: '#86EFAC'
  },
  sessaoCardFechada: {
    borderColor: '#9CA3AF',
    backgroundColor: '#FFFFFF'
  },
  sessaoTopBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  sessaoTopBarAberta: {
    backgroundColor: '#F0FDF4',
    borderBottomColor: '#BBF7D0'
  },
  sessaoTopBarFechada: {
    backgroundColor: '#E5E7EB',
    borderBottomColor: '#D1D5DB'
  },
  sessaoTopBarResumoFechado: {
    flexWrap: 'nowrap',
    gap: 6,
    paddingHorizontal: 8
  },
  sessaoTopBarDetalhadoFechado: {
    flexWrap: 'nowrap',
    gap: 6,
    paddingHorizontal: 8
  },
  sessaoDiaResumoFechado: {
    width: 112,
    flexShrink: 0,
    gap: 5
  },
  sessaoDiaDetalhadoFechado: {
    width: 108,
    flexGrow: 0,
    flexShrink: 0,
    gap: 5
  },
  netSessaoHeaderCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center'
  },
  sessaoTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9
  },
  sessaoTopActionsDetalhadoFechado: {
    flexShrink: 0,
    gap: 5
  },
  netSessaoHeader: {
    minWidth: 112,
    flexShrink: 1,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 2
  },
  netSessaoHeaderFechada: {
    borderColor: '#4B5563'
  },
  netSessaoHeaderResumo: {
    width: 190,
    minWidth: 112,
    flexShrink: 1
  },
  netSessaoHeaderDetalhadoFechado: {
    minWidth: 108,
    paddingHorizontal: 8
  },
  netSessaoHeaderAberta: {
    borderColor: '#BBF7D0'
  },
  netSessaoHeaderLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.textSecondary,
    textAlign: 'center'
  },
  netSessaoHeaderValue: {
    fontSize: 14,
    fontWeight: '900',
  },
  netSessaoHeaderValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5
  },
  sessaoLockButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface
  },
  sessionDeleteButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    backgroundColor: '#FEF2F2'
  },
  sessionDeleteButtonDisabled: {
    borderColor: '#FCD34D',
    backgroundColor: '#FEF3C7'
  },
  sessaoBadgeDia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  sessaoDiaTexto: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text
  },
  sessaoDiaTextoFechada: {
    color: '#374151'
  },
  sessaoEntradasBadge: {
    alignSelf: 'flex-start',
    fontSize: 9,
    fontWeight: '600',
    color: colors.muted,
    backgroundColor: colors.background,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border
  },
  resumoSessaoEmCimaContainer: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  resumoGridCards: {
    flexDirection: 'column'
  },
  resumoGridRow: {
    flexDirection: 'row',
    gap: 8
  },
  tableDicaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9'
  },
  tableDicaTexto: {
    fontSize: 10,
    color: colors.muted,
    fontWeight: '600'
  },
  resumoMiniBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border
  },
  resumoBuyInBox: {
    justifyContent: 'center',
    minHeight: 78
  },
  resumoBuyInTaxa: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    marginTop: 3
  },
  resumoMiniLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase'
  },
  resumoMiniValor: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
    marginTop: 2
  },
  cashoutMiniBoxAmarelo: {
    flex: 1,
    backgroundColor: '#FEF08A',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1.5,
    borderColor: '#FACC15'
  },
  cashoutMiniBoxFechada: {
    backgroundColor: '#F8FAFC',
    borderColor: colors.border,
    minHeight: 78
  },
  cashoutMiniTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  cashoutMiniLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: '#713F12',
    textTransform: 'uppercase'
  },
  cashoutMiniLabelFechado: {
    color: colors.muted
  },
  cashoutMiniValor: {
    fontSize: 13,
    fontWeight: '900',
    color: '#713F12',
    marginTop: 2
  },
  cashoutMiniValorFechado: {
    color: colors.text
  },
  cashoutDetalhesTexto: {
    fontSize: 9,
    color: '#854D0E',
    marginTop: 2,
    fontWeight: '600'
  },
  cashoutDetalhesLista: {
    marginTop: 2,
    gap: 1
  },
  cashoutDetalhesTextoFechado: {
    color: colors.muted
  },
  tableScroll: {
    marginHorizontal: 1
  },
  tableContainer: {
    backgroundColor: '#FFFFFF'
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  th: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary
  },
  thRight: {
    textAlign: 'right'
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9'
  },
  trAlt: {
    backgroundColor: '#FAFAFA'
  },
  td: {
    fontSize: 12,
    color: colors.text
  },
  tdMuted: {
    fontSize: 12,
    color: colors.muted
  },
  tdDropdownVerde: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    marginRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  tdDropdownTexto: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    flex: 1
  },
  tdEntradaAmarela: {
    backgroundColor: '#FEF08A',
    borderColor: '#FACC15',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    marginRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4
  },
  tdEntradaValor: {
    fontSize: 12,
    fontWeight: '800',
    color: '#000000'
  },
  tdTaxaWrapper: {
    alignItems: 'flex-end',
    paddingRight: 6
  },
  tdTaxa: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D97706'
  },
  rowDeleteButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#FEE2E2'
  },
  rowDeleteButtonDisabled: {
    backgroundColor: '#FEF3C7'
  },
  sessaoBottomBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  addLocalMenuArea: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: 8
  },
  addLocalMenuButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 8,
    backgroundColor: '#F0FDF4'
  },
  addLocalMenuButtonDisabled: {
    borderColor: colors.border,
    backgroundColor: '#F1F5F9'
  },
  addLocalOptionsBox: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface
  },
  addLocalOptionTile: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 7,
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: '#fff'
  },
  addLocalOptionLogo: {
    width: '100%',
    height: '100%'
  },
  addLocalOptionFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnAdicionarNaSessao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  btnAdicionarNaSessaoTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary
  },
  invoiceMonthOptionText: {
    fontSize: 14
  },
  emptyContainer: {
    padding: 24,
    alignItems: 'center'
  },
  emptyText: {
    fontSize: 13,
    color: colors.muted
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6
  },
  cashoutModalCard: {
    minWidth: 0,
    padding: 16
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14
  },
  modalTitulo: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text
  },
  modalSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2
  },
  localCashoutItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  localCashoutLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
    marginRight: 0
  },
  localDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16A34A'
  },
  localCashoutLabelText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1
  },
  inputCashoutLocal: {
    backgroundColor: '#FEF08A',
    borderColor: '#FACC15',
    fontWeight: '800',
    color: '#713F12',
    textAlign: 'right'
  },
  cashoutInputActions: {
    width: 118,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  cashoutClearButton: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#FEF3C7'
  },
  locaisGradeDesktop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', paddingHorizontal: 6, paddingTop: 12 },
  localCardDesktop: { marginHorizontal: 6, flexGrow: 1, flexBasis: 420 },
  desktopGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' },
  desktopGridItem: { width: '48.5%', flexGrow: 1, flexBasis: 420 },
  graphScreen: {
    gap: 12,
    marginBottom: 14
  },
  graphFilterArea: {
    gap: 4,
    zIndex: 2
  },
  graphCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    gap: 9,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2
  },
  graphTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800'
  },
  graphLegend: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 2
  },
  graphLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  graphLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  graphLegendText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600'
  },
  graphSessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  graphSessionRowNegative: {
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingHorizontal: 7
  },
  graphDate: {
    width: 48,
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700'
  },
  graphSeries: {
    flex: 1,
    gap: 5
  },
  graphBarLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  },
  graphFlowTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.surfaceHover
  },
  graphBar: {
    height: '100%',
    minWidth: 3,
    borderRadius: 4
  },
  graphValue: {
    width: 54,
    textAlign: 'right',
    color: colors.text,
    fontSize: 10,
    fontWeight: '700'
  },
  graphResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  graphMonthlySessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  graphMonthlySessionLabel: {
    width: 58,
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700'
  },
  graphMonthlyFinanceLabel: {
    width: 48,
    textTransform: 'lowercase'
  },
  graphMonthlyValues: {
    width: 96,
    textAlign: 'right',
    fontSize: 10,
    fontWeight: '800'
  },
  graphMonthlyBuyInValue: {
    color: '#0369A1',
  },
  graphMonthlyValueSeparator: {
    color: colors.muted,
    fontWeight: '500'
  },
  graphMonthlyProfitValue: {
    color: '#15803D'
  },
  graphMonthlyLossValue: {
    color: '#DC2626'
  },
  graphMonthlySessionCount: {
    width: 28,
    textAlign: 'right',
    color: colors.text,
    fontSize: 12,
    fontWeight: '800'
  },
  graphResultTrack: {
    flex: 1,
    height: 8,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.surfaceHover
  },
  graphMonthlyTrack: {
    width: '100%',
    height: 10,
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.surfaceHover
  },
  graphResultBar: {
    height: '100%',
    minWidth: 3,
    borderRadius: 5
  },
  graphResultValue: {
    width: 96,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '800'
  },
  graphClubName: {
    width: 62,
    color: colors.text,
    fontSize: 11,
    fontWeight: '700'
  },
  graphEmpty: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18
  },
  graphSortControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2
  },
  graphSortButton: {
    minHeight: 30,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHover,
    justifyContent: 'center'
  },
  graphSortButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight
  },
  graphSortText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700'
  },
  graphSortTextActive: {
    color: colors.primary
  },
  somaCashoutCard: {
    backgroundColor: '#F1F3F5',
    borderColor: '#D1D5DB',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  somaCashoutLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7280'
  },
  somaCashoutValor: {
    minWidth: 128,
    height: 28,
    padding: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 17,
    fontWeight: '900',
    color: '#4B5563',
    textAlign: 'right'
  },
  dropdownOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  dropdownOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text
  },
  novoCadastroSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  novoCadastroRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  btnCadastrarNovo: {
    backgroundColor: '#15803D',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8
  },
  btnCadastrarNovoTexto: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 4
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text
  },
  formPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  formPickerInput: {
    flex: 1,
    minWidth: 0
  },
  formPickerButton: {
    width: 40,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 8
  },
  formMonthButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background
  },
  formMonthButtonText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    fontWeight: '600'
  },
  monthOptionsList: {
    maxHeight: 190,
    marginTop: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface
  },
  calendarPanel: {
    marginBottom: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  calendarNavButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: colors.primaryLight
  },
  calendarMonthTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800'
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start'
  },
  calendarWeekday: {
    width: '14.2857%',
    paddingVertical: 5,
    textAlign: 'center',
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700'
  },
  calendarDayEmpty: {
    width: '14.2857%',
    height: 38
  },
  calendarDayButton: {
    width: '14.2857%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19
  },
  calendarDayButtonSelected: {
    backgroundColor: colors.primary
  },
  calendarDayText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600'
  },
  calendarDayTextSelected: {
    color: '#fff',
    fontWeight: '800'
  },
  calendarTodayButton: {
    alignSelf: 'center',
    marginTop: 7,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  calendarTodayButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700'
  },
  formDropdownOptions: {
    maxHeight: 240,
    marginTop: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface
  },
  formDropdownOption: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  formDropdownOptionText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600'
  },
  pokerCartaoOption: {
    minHeight: 76,
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    margin: 5,
    borderRadius: 11,
    overflow: 'hidden'
  },
  pokerCartaoOrb: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    right: -28,
    top: -16,
    backgroundColor: 'rgba(255,255,255,0.12)'
  },
  pokerCartaoOptionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  pokerCartaoBandeira: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8
  },
  pokerCartaoOptionBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6
  },
  pokerCartaoLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.8
  },
  pokerCartaoNome: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2
  },
  pokerCartaoEmpty: {
    color: colors.muted,
    fontSize: 12,
    padding: 12,
    lineHeight: 17
  },
  inputTaxaSomenteLeitura: {
    backgroundColor: colors.surfaceHover,
    color: colors.textSecondary
  },
  aplicarTaxaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  aplicarTaxaRowAtiva: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0'
  },
  aplicarTaxaRowInativa: {
    backgroundColor: colors.background,
    borderColor: colors.border
  },
  aplicarTaxaIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.surfaceHover
  },
  aplicarTaxaIconAtivo: {
    backgroundColor: '#DCFCE7'
  },
  aplicarTaxaControle: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 50
  },
  aplicarTaxaTitulo: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700'
  },
  aplicarTaxaSub: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 2
  },
  aplicarTaxaEstado: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: -2
  },
  aplicarTaxaEstadoAtivo: {
    color: '#15803D'
  },
  inputAmarelo: {
    backgroundColor: '#FEF08A',
    borderColor: '#FACC15',
    fontWeight: '800',
    color: '#713F12'
  },
  checkContinuar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 16
  },
  checkContinuarTexto: {
    fontSize: 12,
    color: colors.textSecondary
  },
  modalBotoes: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    alignItems: 'center',
    marginTop: 14
  },
  btnExcluir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    marginRight: 'auto'
  },
  btnExcluirTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626'
  },
  deleteConfirmIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    backgroundColor: '#FEE2E2',
    marginBottom: 12
  },
  btnExcluirConfirmar: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#DC2626'
  },
  btnExcluirConfirmarTexto: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700'
  },
  avisoDiaTravado: {
    flex: 1,
    color: '#92400E',
    fontSize: 11,
    fontWeight: '600'
  },
  btnCancelar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border
  },
  btnCancelarTexto: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted
  },
  btnSalvar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.primary
  },
  btnSalvarTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff'
  }
})

// Estilos da aba Sessões unificada: cards brancos, cor do clube só na faixa e no logo,
// verde/vermelho só para resultado.
const ss = StyleSheet.create({
  logosEmpilhados: { flexDirection: 'row', alignItems: 'center' },
  logoEmpilhado: { borderRadius: 8, borderWidth: 2, borderColor: colors.surface },
  clubeJogos: { paddingHorizontal: 10, paddingBottom: 6 },
  jogoLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: '#F1EEE6' },
  ativaCabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ativaSelo: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#FDE9C8' },
  ativaSeloTexto: { fontSize: 11, fontWeight: '900', color: '#B45309', textTransform: 'uppercase', letterSpacing: 0.6 },
  ativaData: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  ativaClube: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ativaClubeNome: { fontSize: 20, fontWeight: '900', color: colors.text },
  ativaClubeSub: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  ativaAddJogo: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, backgroundColor: colors.primary },
  ativaAddJogoTexto: { fontSize: 15, fontWeight: '800', color: '#fff' },
  encerradosCaixa: { borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: '#F0DDB8', paddingHorizontal: 12, paddingVertical: 8 },
  encerradosTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4 },
  encerradosTotal: { fontSize: 13, fontWeight: '900' },
  clubesEncerradosTitulo: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  clubeEncerradoLinha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  clubeEncerradoDivisor: { borderTopWidth: 1, borderTopColor: colors.border },
  clubeEncerradoNome: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: colors.text },
  clubeEncerradoJogos: { fontSize: 12, fontWeight: '600', color: colors.muted },
  clubeEncerradoResultado: { fontSize: 14, fontWeight: '800' },
  ativaRodape: { flexDirection: 'row', gap: 8, paddingTop: 2 },
  ativaRodapeBotao: { flex: 1, minWidth: 0, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1, borderColor: '#F0DDB8', backgroundColor: colors.surface },
  ativaRodapeTexto: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: colors.primary },
  sessaoClubeNome: { fontSize: 13, fontWeight: '700', color: colors.text, flexShrink: 1 },
  mesNav: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  mesSeta: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  mesRotulo: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  mesRotuloTexto: { fontSize: 17, fontWeight: '800', color: colors.text },
  hero: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 14 },
  heroRotulo: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  heroValor: { fontSize: 36, fontWeight: '900', letterSpacing: -0.5, marginTop: 2 },
  heroSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  heroLinha: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEEAE0' },
  heroItem: { flex: 1, minWidth: 0, gap: 2 },
  heroItemRotulo: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  heroItemValor: { fontSize: 15, fontWeight: '800', color: colors.text },
  listaDias: { gap: 10 },
  diaCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden' },
  diaLinha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64 },
  diaData: { width: 46, alignItems: 'center' },
  diaNumero: { fontSize: 22, fontWeight: '900', color: colors.text, lineHeight: 24 },
  diaMes: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
  diaMeio: { flex: 1, minWidth: 0, gap: 5 },
  diaLogos: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  diaSub: { fontSize: 12, color: colors.textSecondary },
  diaResultado: { fontSize: 17, fontWeight: '900' },
  diaCorpo: { borderTopWidth: 1, borderTopColor: '#EEEAE0', padding: 12, gap: 10 },
  clubesLista: { gap: 10 },
  clubesGradeDesktop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  clubeCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderTopWidth: 3, borderRadius: 12, overflow: 'hidden' },
  clubeCardDesktop: { flexGrow: 1, flexBasis: 420 },
  clubeTopo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 6, paddingTop: 10, paddingBottom: 6 },
  clubeNome: { fontSize: 15, fontWeight: '800', color: colors.text },
  clubeSub: { fontSize: 12, color: colors.textSecondary },
  clubeResultado: { fontSize: 15, fontWeight: '900' },
  botaoMais: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  botaoMaisPequeno: { width: 32, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  tabelaCabecalho: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 12, paddingRight: 6, paddingTop: 2 },
  th: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: 8 },
  linhaBuyin: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 12, paddingRight: 6, paddingVertical: 2 },
  chipCartao: { flex: 1, minWidth: 0, minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  chipCartaoTexto: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  campoInline: { minHeight: 38, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', fontSize: 14, fontWeight: '800', color: colors.text, textAlign: 'right' },
  campoInlineTravado: { color: colors.textSecondary },
  campoCashout: { width: 150, fontSize: 16 },
  clubeVazio: { paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: colors.muted },
  addBuyin: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12 },
  addBuyinTexto: { fontSize: 13, fontWeight: '800', color: colors.primary },
  linhaCashout: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 12, marginRight: 6, paddingVertical: 4, borderTopWidth: 1, borderTopColor: '#EEEAE0' },
  cashoutRotulo: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.text },
  fotosArea: { paddingHorizontal: 12, paddingBottom: 10 },
  fotosToggle: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 7 },
  fotosToggleTexto: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.muted },
  fotosLista: { gap: 8, paddingTop: 4 },
  fotoMiniatura: { width: 56, height: 56 },
  fotoImagem: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#EDE8DB' },
  fotoExcluir: { position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(15,23,42,0.82)', alignItems: 'center', justifyContent: 'center' },
  fotoAdicionar: { width: 56, height: 56, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CFC8B6', alignItems: 'center', justifyContent: 'center' },
  cashoutSemDivisao: { fontSize: 12, color: colors.textSecondary },
  diaRodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chipAddClube: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CFC8B6', backgroundColor: colors.surface },
  chipAddClubeTexto: { fontSize: 13, fontWeight: '700', color: colors.primary },
  botaoDia: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  botaoDiaTexto: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  vazio: { alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 20, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CFC8B6', backgroundColor: colors.surface },
  vazioTitulo: { fontSize: 15, fontWeight: '800', color: colors.text },
  vazioTexto: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  vazioBotao: { marginTop: 4, minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.primary },
  vazioBotaoTexto: { fontSize: 14, fontWeight: '800', color: '#fff' },
  fab: { position: 'absolute', right: 18, bottom: 104, width: 58, height: 58, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', shadowColor: '#173F35', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  fabDesktop: { right: 28, bottom: 28 },
  sheetFundo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(23,63,53,0.4)' },
  sheetFundoDesktop: { justifyContent: 'center', alignItems: 'center' },
  sheet: { backgroundColor: colors.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 26, gap: 4 },
  sheetDesktop: { width: 380, borderRadius: 18, paddingBottom: 14 },
  sheetTitulo: { fontSize: 13, fontWeight: '800', color: colors.textSecondary, paddingHorizontal: 8, paddingBottom: 6 },
  sheetItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface },
  sheetItemTexto: { fontSize: 15, fontWeight: '700', color: colors.text },
  sheetCancelar: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  sheetCancelarTexto: { fontSize: 15, fontWeight: '800', color: colors.textSecondary },
  // Sessão ativa
  ativaAlerta: { backgroundColor: '#FFF7E6', borderWidth: 1, borderColor: '#F3C98B', borderRadius: 18, padding: 16, gap: 14, marginBottom: 14 },
  ativaJogos: { gap: 6 },
  ativaJogoTexto: { fontSize: 13, fontWeight: '800', color: colors.text },
  ativaBotaoPrimario: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.primary },
  ativaBotaoPrimarioTexto: { fontSize: 14, fontWeight: '800', color: '#fff' },
  ativaBotaoSecundario: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  ativaBotaoSecundarioTexto: { fontSize: 14, fontWeight: '800', color: colors.primary },
  novaSessaoClube: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  novaSessaoClubeAtivo: { borderWidth: 2, borderColor: colors.primary, backgroundColor: '#EEF5F1' },
  novaSessaoClubeTexto: { fontSize: 14, fontWeight: '800', color: colors.textSecondary },
  novaSessaoAviso: { marginTop: 14, fontSize: 12, color: colors.textSecondary },
  encerrarBotoes: { gap: 8, marginTop: 16 },
  ativaJogoCard: { borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: '#F3C98B', overflow: 'hidden' },
  ativaJogoCardFinalizado: { borderColor: colors.border, opacity: 0.85 },
  ativaJogoTopo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 8, paddingVertical: 10 },
  ativaJogoSub: { fontSize: 12, color: colors.textSecondary },
  ativaJogoResultado: { fontSize: 14, fontWeight: '900' },
  // Os 3 botões sempre numa linha: dividem a largura e o texto encolhe se faltar espaço.
  ativaJogoBotoes: { flexDirection: 'row', flexWrap: 'nowrap', gap: 6, paddingHorizontal: 10, paddingBottom: 10 },
  ativaJogoAcao: { flex: 1, minWidth: 0, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, borderRadius: 10, backgroundColor: '#EEF5F1' },
  ativaJogoFinalizar: { backgroundColor: colors.primary },
  ativaJogoAcaoTexto: { flexShrink: 1, fontSize: 13, fontWeight: '800', color: colors.primary },
  led: { width: 10, height: 10, borderRadius: 5 },
  ledAceso: { backgroundColor: '#22C55E', shadowColor: '#22C55E', shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  ledApagado: { backgroundColor: '#CBD5E1' },
})
