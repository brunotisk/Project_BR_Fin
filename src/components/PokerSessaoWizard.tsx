import { useEffect, useMemo, useState } from 'react'
import type { ComponentProps } from 'react'
import { ActivityIndicator, Image, ImageSourcePropType, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../services/supabase'
import { databaseProvider } from '../services/databaseProvider'
import { colors } from '../theme'
import { Toggle } from './Toggle'
import type { JogoSessaoPokerAtiva, LocalPokerConfig, ValoresTorneioSessao } from '../services/planilhasService'

// ==========================================
// Assistente de 4 etapas para lançar um jogo na sessão ativa:
// 1. Modalidade (cash/torneio) · 2. Jogo · 3. Buy-in · 4. Forma de pagamento
// O clube vem da sessão (escolhido ao abri-la). Também é usado para
// rebuy/add-on no torneio e para adicionar fichas no cash.
// ==========================================

type Icone = ComponentProps<typeof Ionicons>['name']
export type ModalidadeSessao = 'cash' | 'torneio'
export type VarianteCash = 'texas' | 'omaha'
export type EntradaTorneio = 'buyin' | 'late' | 'double_late'
export type FormaPagamentoPoker = 'debito' | 'credito' | 'pix'

export type ResultadoWizardSessao = {
  jogoExistenteId?: string
  modalidade: ModalidadeSessao
  local: string
  clube_nome?: string
  variante?: VarianteCash
  torneio_id?: number | string
  torneio_nome?: string
  torneio_hora?: string
  torneio_valores?: ValoresTorneioSessao
  /** Ex.: "Buy-in", "Late + rebuy", "Rebuy", "Fichas". */
  descricao: string
  /** Tipo da entrada gravado no movimento. */
  subtipo: 'buyin' | 'late' | 'double_late' | 'rebuy' | 'addon' | 'fichas'
  /** Valor fixo do Double late do torneio, quando existe. */
  torneio_double_late?: number
  valor: number
  taxaCartao: number
  forma: FormaPagamentoPoker
  cartao_nome: string
  mes_base: string
}

export type ContextoWizardSessao = {
  /** Data da sessão em AAAA-MM-DD (para buscar torneios da agenda). */
  dataISO: string
  dataTexto: string
  /** Mês (AAAA-MM) gravado no lançamento. */
  mesSessao: string
  /** Clube da sessão. */
  local: string
  /** Quando presente, o assistente abre direto no buy-in (rebuy no torneio ou mais fichas no cash). */
  jogoExistente?: JogoSessaoPokerAtiva
}

type ClubeAgenda = { id: string; nome: string; cor?: string | null }
type TorneioAgenda = {
  id: number | string
  clube_id?: string | null
  nome: string
  data: string
  hora_inicio?: string | null
  garantido?: number | string | null
  buyin_valor?: number | string | null
  rebuy_valor?: number | string | null
  addon_valor?: number | string | null
  taxa_valor?: number | string | null
  bonus_chip_valor?: number | string | null
  [coluna: string]: unknown
}

// Double late só existe quando o torneio traz essa opção no banco: procura uma coluna
// numérica com "double" no nome (ex.: double_late_valor). É um valor fixo que já inclui a taxa.
function valorDoubleLate(torneio: TorneioAgenda | null) {
  if (!torneio) return 0
  for (const [coluna, valor] of Object.entries(torneio)) {
    if (!/double/i.test(coluna) || /fichas/i.test(coluna)) continue
    const n = Number(valor)
    if (Number.isFinite(n) && n > 0) return n
  }
  return 0
}

type Props = {
  visible: boolean
  contexto: ContextoWizardSessao | null
  configuracoesLocais: LocalPokerConfig[]
  taxaPadraoPercentual: number
  dadosVisuaisLocal: (local: string) => { nome: string; cor: string; logo?: ImageSourcePropType }
  onCancelar: () => void
  onConfirmar: (resultado: ResultadoWizardSessao) => Promise<void>
}

const ETAPAS = ['Modalidade', 'Jogo', 'Buy-in', 'Pagamento']
const VARIANTES: { valor: VarianteCash; rotulo: string }[] = [
  { valor: 'texas', rotulo: "Texas Hold'em" },
  { valor: 'omaha', rotulo: 'Omaha 5' }
]
const FORMAS: { valor: FormaPagamentoPoker; rotulo: string; icone: Icone }[] = [
  { valor: 'debito', rotulo: 'Débito', icone: 'card-outline' },
  { valor: 'credito', rotulo: 'Crédito', icone: 'wallet-outline' },
  { valor: 'pix', rotulo: 'PIX', icone: 'flash-outline' }
]

export const rotuloVarianteCash = (variante?: VarianteCash) => variante === 'omaha' ? 'Omaha 5' : variante === 'texas' ? "Texas Hold'em" : ''

const numero = (valor: number | string | null | undefined) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}
const arredondar = (valor: number) => Math.round(valor * 100) / 100
const formatarValor = (valor: number) => {
  const arredondado = arredondar(Number(valor) || 0)
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: Number.isInteger(arredondado) ? 0 : 2, maximumFractionDigits: 2 }).format(arredondado)
}
const moeda = (valor: number) => `R$ ${formatarValor(valor)}`
const parseValor = (texto: string) => {
  const limpo = String(texto || '').replace(/[^\d,.-]/g, '')
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const n = Number(normalizado)
  return Number.isFinite(n) ? n : 0
}
const valorCampo = (valor: number) => valor > 0 ? String(arredondar(valor)).replace('.', ',') : ''
const normalizarNome = (nome: string) => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

type CamposTorneio = { buyin: string; addon: string; rebuy: string; taxa: string; double: string }
const CAMPOS_VAZIOS: CamposTorneio = { buyin: '', addon: '', rebuy: '', taxa: '', double: '' }
const camposDosValores = (v?: Partial<ValoresTorneioSessao> | null, double = 0): CamposTorneio => ({
  buyin: valorCampo(numero(v?.buyin)),
  addon: valorCampo(numero(v?.addon)),
  rebuy: valorCampo(numero(v?.rebuy)),
  taxa: valorCampo(numero(v?.taxa)),
  double: valorCampo(double)
})

async function carregarAgendaDoDia(dataISO: string): Promise<{ clubes: ClubeAgenda[]; torneios: TorneioAgenda[] }> {
  if (databaseProvider !== 'nhost') {
    throw new Error('Os torneios registrados ficam no banco NHOST_FIN e não estão disponíveis nesta versão do app.')
  }
  const [respostaClubes, respostaTorneios] = await Promise.all([
    (supabase as any).from('poker_clubes').select('id, nome, cor').order('nome'),
    (supabase as any).from('torneio_resumo').select('*, torneio_detalhe(*)').eq('data', dataISO).order('hora_inicio')
  ])
  if (respostaClubes.error) throw respostaClubes.error
  if (respostaTorneios.error) throw respostaTorneios.error
  const torneios = ((respostaTorneios.data || []) as any[]).map((row) => {
    const detalhe = (Array.isArray(row.torneio_detalhe) ? row.torneio_detalhe[0] : row.torneio_detalhe) || {}
    return { ...row, ...detalhe, id: row.id, clube_id: row.clube_id, nome: row.nome, data: row.data } as TorneioAgenda
  })
  return { clubes: (respostaClubes.data || []) as ClubeAgenda[], torneios }
}

function Logo({ nome, cor, logo, tamanho = 30 }: { nome: string; cor: string; logo?: ImageSourcePropType; tamanho?: number }) {
  if (logo) return <Image source={logo} style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2 }} />
  return <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: cor, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#fff', fontWeight: '900', fontSize: tamanho * 0.42 }}>{(nome || '?').slice(0, 1).toUpperCase()}</Text>
  </View>
}

function Check({ marcado, rotulo, detalhe, onPress }: { marcado: boolean; rotulo: string; detalhe?: string; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} style={st.check} onPress={onPress}>
    <Ionicons name={marcado ? 'checkbox' : 'square-outline'} size={20} color={marcado ? colors.primary : colors.muted} />
    <Text style={st.checkTexto}>{rotulo}</Text>
    {detalhe ? <Text style={st.checkDetalhe}>{detalhe}</Text> : null}
  </TouchableOpacity>
}

function LinhaToggle({ ativo, rotulo, detalhe, onChange }: { ativo: boolean; rotulo: string; detalhe: string; onChange: (valor: boolean) => void }) {
  return <View style={[st.toggleLinha, ativo && st.toggleLinhaAtiva]}>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={st.checkTexto}>{rotulo}</Text>
      <Text style={st.opcaoSub}>{detalhe}</Text>
    </View>
    <Toggle accessibilityLabel={`Adicionar ${rotulo.toLowerCase()}`} value={ativo} onValueChange={onChange} corAtiva="#22C55E" />
  </View>
}

export function PokerSessaoWizard(props: Props) {
  const { visible, contexto, configuracoesLocais, taxaPadraoPercentual, dadosVisuaisLocal, onCancelar, onConfirmar } = props
  const jogoExistente = contexto?.jogoExistente
  const etapaMinima = jogoExistente ? 3 : 1
  // Quem entrou no Late só pode fazer o Double late depois (sem Rebuy/Add-on).
  const reentradaDouble = Boolean(jogoExistente && jogoExistente.tipo === 'torneio' && (jogoExistente.subtipos_entrada || []).some((tipo) => tipo === 'late' || tipo === 'double_late'))
  const localSessao = jogoExistente?.local || contexto?.local || ''
  const visualSessao = dadosVisuaisLocal(localSessao)

  const [etapa, setEtapa] = useState(1)
  const [modalidade, setModalidade] = useState<ModalidadeSessao | null>(null)
  // Etapa 2
  const [variante, setVariante] = useState<VarianteCash | null>(null)
  // Torneios do dia anterior (buy-in em torneio que começou antes da virada do dia).
  const [ontem, setOntem] = useState<{ aberto: boolean; carregando: boolean; erro: string; torneios: TorneioAgenda[]; carregado: boolean }>({ aberto: false, carregando: false, erro: '', torneios: [], carregado: false })
  const [agenda, setAgenda] = useState<{ carregando: boolean; erro: string; clubes: ClubeAgenda[]; torneios: TorneioAgenda[]; carregado: boolean }>({ carregando: false, erro: '', clubes: [], torneios: [], carregado: false })
  const [torneio, setTorneio] = useState<TorneioAgenda | null>(null)
  const [torneioManual, setTorneioManual] = useState(false)
  const [nomeManual, setNomeManual] = useState('')
  // Etapa 3
  const [valorTexto, setValorTexto] = useState('')
  const [campos, setCampos] = useState<CamposTorneio>(CAMPOS_VAZIOS)
  const [entrada, setEntrada] = useState<EntradaTorneio>('buyin')
  const [comTaxa, setComTaxa] = useState(true)
  const [comRebuy, setComRebuy] = useState(false)
  const [valoresAbertos, setValoresAbertos] = useState(false)
  const [temDoubleLate, setTemDoubleLate] = useState(false)
  const [reentrada, setReentrada] = useState<'rebuy' | 'addon'>('rebuy')
  // Etapa 4
  const [forma, setForma] = useState<FormaPagamentoPoker | null>(null)
  const [aplicarTaxaCartao, setAplicarTaxaCartao] = useState(true)
  const [salvando, setSalvando] = useState(false)

  // Reinicia tudo a cada abertura.
  useEffect(() => {
    if (!visible || !contexto) return
    const existente = contexto.jogoExistente
    setEtapa(existente ? 3 : 1)
    setModalidade(existente ? existente.tipo : null)
    setVariante(existente?.variante || null)
    setTorneio(null)
    setTorneioManual(false)
    setNomeManual(existente?.torneio_nome || '')
    setValorTexto('')
    setCampos(existente?.tipo === 'torneio' ? camposDosValores(existente.torneio_valores, existente.torneio_double_late || 0) : CAMPOS_VAZIOS)
    setEntrada('buyin')
    setComTaxa(true)
    setComRebuy(false)
    setValoresAbertos(false)
    setTemDoubleLate(false)
    setReentrada('rebuy')
    setForma(null)
    setAplicarTaxaCartao(true)
    setSalvando(false)
    setAgenda({ carregando: false, erro: '', clubes: [], torneios: [], carregado: false })
    setOntem({ aberto: false, carregando: false, erro: '', torneios: [], carregado: false })
  }, [visible, contexto])

  // Busca os torneios da agenda só quando a modalidade torneio é escolhida.
  useEffect(() => {
    if (!visible || !contexto || modalidade !== 'torneio' || jogoExistente || agenda.carregado || agenda.carregando) return
    setAgenda((atual) => ({ ...atual, carregando: true, erro: '' }))
    carregarAgendaDoDia(contexto.dataISO)
      .then(({ clubes, torneios }) => setAgenda({ carregando: false, erro: '', clubes, torneios, carregado: true }))
      .catch((erro: any) => setAgenda({ carregando: false, erro: erro?.message || 'Não foi possível buscar os torneios registrados.', clubes: [], torneios: [], carregado: true }))
  }, [visible, contexto, modalidade, jogoExistente, agenda.carregado, agenda.carregando])

  const configLocal = configuracoesLocais.find((item) => item.nome.toLowerCase() === localSessao.toLowerCase() || item.aliases?.some((alias) => alias.toLowerCase() === localSessao.toLowerCase()))
  // Clubes da agenda que correspondem ao clube da sessão (pelo nome ou apelido).
  const nomesDoLocal = useMemo(() => new Set([localSessao, configLocal?.nome || '', ...(configLocal?.aliases || [])].map(normalizarNome).filter(Boolean)), [localSessao, configLocal])
  const clubesDaSessao = agenda.clubes.filter((clube) => nomesDoLocal.has(normalizarNome(clube.nome)))
  const idsClubesDaSessao = new Set(clubesDaSessao.map((clube) => String(clube.id)))
  const torneiosDoLocal = agenda.torneios.filter((item) => idsClubesDaSessao.has(String(item.clube_id)))

  const valores: ValoresTorneioSessao = {
    buyin: arredondar(parseValor(campos.buyin)),
    addon: arredondar(parseValor(campos.addon)),
    // Rebuy em branco vale o mesmo que o Buy-in.
    rebuy: arredondar(parseValor(campos.rebuy)) || arredondar(parseValor(campos.buyin)),
    taxa: arredondar(parseValor(campos.taxa))
  }

  // Total do torneio montado pelas opções; o campo Total continua editável.
  const totalTorneioCalculado = useMemo(() => {
    const { buyin, addon, rebuy, taxa } = valores
    if (reentradaDouble) return parseValor(campos.double)
    if (jogoExistente) return reentrada === 'rebuy' ? rebuy : addon
    if (entrada === 'double_late') return parseValor(campos.double)
    const extras = (comRebuy ? rebuy : 0) + (comTaxa ? taxa : 0)
    return buyin + (entrada === 'late' ? addon : 0) + extras
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valores.buyin, valores.addon, valores.rebuy, valores.taxa, campos.double, jogoExistente, entrada, comTaxa, comRebuy, reentrada, reentradaDouble])

  useEffect(() => {
    if (modalidade === 'torneio') setValorTexto(valorCampo(arredondar(totalTorneioCalculado)))
  }, [modalidade, totalTorneioCalculado])

  const valor = arredondar(parseValor(valorTexto))
  const taxaCartao = forma === 'credito' && aplicarTaxaCartao ? arredondar(valor * (taxaPadraoPercentual / 100)) : 0

  const descricaoEntrada = () => {
    if (modalidade === 'cash') return jogoExistente ? 'Fichas' : 'Buy-in'
    if (reentradaDouble) return 'Double late'
    if (jogoExistente) return reentrada === 'rebuy' ? 'Rebuy' : 'Add-on'
    const base = entrada === 'buyin' ? 'Buy-in' : entrada === 'late' ? 'Late' : 'Double late'
    if (entrada === 'double_late') return base
    return `${base}${comRebuy ? ' + rebuy' : ''}${comTaxa && valores.taxa > 0 ? ' + Taxa/BC' : ''}`
  }

  const podeAvancar = (() => {
    if (etapa === 1) return Boolean(modalidade)
    if (etapa === 2) return modalidade === 'cash' ? Boolean(variante) : Boolean(torneio || torneioManual)
    if (etapa === 3) return valor > 0
    return Boolean(forma)
  })()

  const irPara = (proxima: number) => setEtapa(Math.max(etapaMinima, Math.min(4, proxima)))

  const escolherModalidade = (valorEscolhido: ModalidadeSessao) => {
    if (valorEscolhido !== modalidade) {
      setValorTexto('')
      setTorneio(null)
      setTorneioManual(false)
      setCampos(CAMPOS_VAZIOS)
    }
    setModalidade(valorEscolhido)
    irPara(2)
  }

  const escolherVariante = (valorEscolhido: VarianteCash) => {
    setVariante(valorEscolhido)
    irPara(3)
  }

  const escolherTorneio = (item: TorneioAgenda) => {
    setTorneio(item)
    setTorneioManual(false)
    const double = valorDoubleLate(item)
    const buyin = numero(item.buyin_valor)
    // Sem rebuy no banco, o rebuy vale o mesmo que o Buy-in.
    const rebuy = numero(item.rebuy_valor) > 0 ? numero(item.rebuy_valor) : buyin
    // Taxa/BC: usa a taxa do torneio; sem ela, usa o valor do bônus chip.
    const taxa = numero(item.taxa_valor) > 0 ? numero(item.taxa_valor) : numero(item.bonus_chip_valor)
    setCampos(camposDosValores({ buyin, addon: numero(item.addon_valor), rebuy, taxa }, double))
    setTemDoubleLate(double > 0)
    setValoresAbertos(false)
    setEntrada('buyin')
    setComTaxa(true)
    setComRebuy(false)
    irPara(3)
  }

  const escolherManual = () => {
    setTorneio(null)
    setTorneioManual(true)
    setCampos(CAMPOS_VAZIOS)
    setTemDoubleLate(false)
    setValoresAbertos(true)
    setEntrada('buyin')
    setComTaxa(true)
    setComRebuy(false)
  }

  const escolherForma = (valorEscolhido: FormaPagamentoPoker) => {
    setForma(valorEscolhido)
    if (valorEscolhido === 'credito') setAplicarTaxaCartao(configLocal?.aplica_taxa ?? true)
  }

  const confirmar = async () => {
    if (!contexto || !modalidade || !forma || !podeAvancar || salvando) return
    setSalvando(true)
    try {
      await onConfirmar({
        jogoExistenteId: jogoExistente?.id,
        modalidade,
        local: localSessao,
        clube_nome: jogoExistente?.clube_nome || clubesDaSessao[0]?.nome,
        variante: modalidade === 'cash' ? variante || undefined : undefined,
        torneio_id: jogoExistente?.torneio_id ?? torneio?.id,
        torneio_nome: jogoExistente?.torneio_nome ?? (torneio?.nome || nomeManual.trim() || undefined),
        torneio_hora: jogoExistente?.torneio_hora ?? (torneio?.hora_inicio ? String(torneio.hora_inicio).slice(0, 5) : undefined),
        torneio_valores: modalidade === 'torneio' ? valores : undefined,
        descricao: descricaoEntrada(),
        subtipo: modalidade === 'cash' ? (jogoExistente ? 'fichas' : 'buyin') : reentradaDouble ? 'double_late' : jogoExistente ? reentrada : entrada,
        torneio_double_late: modalidade === 'torneio' && temDoubleLate ? parseValor(campos.double) : undefined,
        valor,
        taxaCartao,
        forma,
        cartao_nome: forma === 'credito' ? 'Crédito' : forma === 'pix' ? 'PIX' : 'Débito',
        mes_base: contexto.mesSessao
      })
    } catch {
      // O PokerScreen já avisa o erro; mantém o assistente aberto para tentar de novo.
    } finally {
      setSalvando(false)
    }
  }

  if (!contexto) return null

  const tituloJogoExistente = jogoExistente
    ? jogoExistente.tipo === 'torneio'
      ? `${reentradaDouble ? 'Double late' : 'Rebuy'} · ${jogoExistente.torneio_nome || 'Torneio'}`
      : `Adicionar fichas · ${rotuloVarianteCash(jogoExistente.variante) || 'Cash'}`
    : ''

  // ---------- Etapas ----------
  const renderEtapa1 = () => <View style={st.opcoesGrandes}>
    {([
      { valor: 'cash', rotulo: 'Cash game', icone: 'cash-outline' },
      { valor: 'torneio', rotulo: 'Torneio', icone: 'trophy-outline' }
    ] as { valor: ModalidadeSessao; rotulo: string; icone: Icone }[]).map((opcao) => {
      const ativo = modalidade === opcao.valor
      return <TouchableOpacity key={opcao.valor} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[st.opcaoGrande, ativo && st.opcaoAtiva]} onPress={() => escolherModalidade(opcao.valor)}>
        <View style={[st.opcaoIcone, ativo && st.opcaoIconeAtivo]}><Ionicons name={opcao.icone} size={22} color={ativo ? '#fff' : colors.primary} /></View>
        <Text style={[st.opcaoTitulo, { flex: 1 }]}>{opcao.rotulo}</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>
    })}
  </View>

  const renderEtapa2Cash = () => <View style={st.linhaOpcoes}>
    {VARIANTES.map((opcao) => {
      const ativo = variante === opcao.valor
      return <TouchableOpacity key={opcao.valor} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[st.opcaoMedia, ativo && st.opcaoAtiva]} onPress={() => escolherVariante(opcao.valor)}>
        <Text style={st.opcaoTitulo}>{opcao.rotulo}</Text>
      </TouchableOpacity>
    })}
  </View>

  const dataOntemISO = (() => {
    if (!contexto) return ''
    const [ano, mes, dia] = contexto.dataISO.split('-').map(Number)
    const data = new Date(ano, mes - 1, dia - 1)
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
  })()
  const torneiosOntemDoLocal = ontem.torneios.filter((item) => idsClubesDaSessao.has(String(item.clube_id)))
  const alternarOntem = () => {
    const abrir = !ontem.aberto
    setOntem((atual) => ({ ...atual, aberto: abrir }))
    if (!abrir || ontem.carregado || ontem.carregando || !dataOntemISO) return
    setOntem((atual) => ({ ...atual, carregando: true, erro: '' }))
    carregarAgendaDoDia(dataOntemISO)
      .then(({ torneios }) => setOntem((atual) => ({ ...atual, carregando: false, torneios, carregado: true })))
      .catch((erro: any) => setOntem((atual) => ({ ...atual, carregando: false, erro: erro?.message || 'Não foi possível buscar os torneios de ontem.', carregado: true })))
  }

  const renderLinhaTorneio = (item: TorneioAgenda, deOntem = false) => {
    const ativo = torneio?.id === item.id
    const custos = [
      numero(item.buyin_valor) > 0 ? `Buy-in ${moeda(numero(item.buyin_valor))}` : '',
      numero(item.addon_valor) > 0 ? `Add-on ${moeda(numero(item.addon_valor))}` : '',
      numero(item.garantido) > 0 ? `GTD ${moeda(numero(item.garantido))}` : ''
    ].filter(Boolean).join(' · ')
    return <TouchableOpacity key={`${deOntem ? 'ontem' : 'hoje'}-${String(item.id)}`} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[st.linhaLista, ativo && st.opcaoAtiva]} onPress={() => escolherTorneio(item)}>
      <View style={st.hora}><Text style={st.horaTexto}>{item.hora_inicio ? String(item.hora_inicio).slice(0, 5) : '—'}</Text>{deOntem && <Text style={st.horaOntem}>ontem</Text>}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={st.opcaoTitulo}>{item.nome}</Text>
        {custos !== '' && <Text numberOfLines={2} style={st.opcaoSub}>{custos}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </TouchableOpacity>
  }

  const renderEtapa2Torneio = () => {
    if (torneioManual) return <View style={{ gap: 12 }}>
      <View>
        <Text style={st.rotulo}>Nome do torneio (opcional)</Text>
        <TextInput style={st.input} value={nomeManual} onChangeText={setNomeManual} placeholder="Ex.: Deep Stack 20K" placeholderTextColor={colors.muted} />
      </View>
      <Text style={st.ajuda}>Os valores de Buy-in, Add-on, Rebuy e Taxa/BC você preenche na próxima etapa.</Text>
      <TouchableOpacity accessibilityRole="button" style={st.linkBotao} onPress={() => setTorneioManual(false)}>
        <Text style={st.linkTexto}>Voltar para a agenda</Text>
      </TouchableOpacity>
    </View>

    if (agenda.carregando) return <ActivityIndicator color={colors.primary} style={{ marginVertical: 28 }} />
    return <View style={{ gap: 8 }}>
      <View style={st.torneiosTopo}>
        <Text style={[st.rotulo, { flex: 1, minWidth: 0 }]}>{`Torneios de ${visualSessao.nome} em ${contexto.dataTexto}`}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: ontem.aberto }} accessibilityLabel={ontem.aberto ? 'Esconder torneios de ontem' : 'Ver torneios de ontem'} style={[st.botaoOntem, ontem.aberto && st.botaoOntemAtivo]} onPress={alternarOntem}>
          <Ionicons name="time-outline" size={13} color={ontem.aberto ? '#fff' : colors.primary} />
          <Text style={[st.botaoOntemTexto, ontem.aberto && { color: '#fff' }]}>Ontem</Text>
        </TouchableOpacity>
      </View>
      {agenda.erro !== '' && <Text style={st.erro}>{agenda.erro}</Text>}
      {!agenda.erro && torneiosDoLocal.length === 0 && <Text style={st.ajuda}>{clubesDaSessao.length === 0
        ? `${visualSessao.nome} não está cadastrado na agenda de torneios.`
        : `Nenhum torneio de ${visualSessao.nome} registrado nesta data.`}</Text>}
      {torneiosDoLocal.map((item) => renderLinhaTorneio(item))}
      {ontem.aberto && <View style={{ gap: 8, marginTop: 4 }}>
        <Text style={st.rotulo}>Torneios de ontem</Text>
        {ontem.carregando && <ActivityIndicator color={colors.primary} />}
        {ontem.erro !== '' && <Text style={st.erro}>{ontem.erro}</Text>}
        {!ontem.carregando && !ontem.erro && torneiosOntemDoLocal.length === 0 && <Text style={st.ajuda}>{`Nenhum torneio de ${visualSessao.nome} registrado ontem.`}</Text>}
        {torneiosOntemDoLocal.map((item) => renderLinhaTorneio(item, true))}
      </View>}
      <TouchableOpacity accessibilityRole="button" style={st.linkBotao} onPress={escolherManual}>
        <Text style={st.linkTexto}>Torneio não está na lista? Lançar manualmente</Text>
      </TouchableOpacity>
    </View>
  }

  const renderCampoValor = (rotulo: string) => <View>
    <Text style={st.rotulo}>{rotulo}</Text>
    <View style={st.campoValor}>
      <Text style={st.campoValorPrefixo}>R$</Text>
      <TextInput
        accessibilityLabel={rotulo}
        style={st.campoValorInput}
        value={valorTexto}
        onChangeText={setValorTexto}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        selectTextOnFocus
      />
    </View>
  </View>

  // Valores do torneio (vindos da agenda, editáveis quando faltarem ou mudarem).
  const renderValoresTorneio = (chaves: (keyof CamposTorneio)[]) => {
    const rotulos: Record<keyof CamposTorneio, string> = { buyin: 'Buy-in', addon: 'Add-on', rebuy: 'Rebuy', taxa: 'Taxa/BC', double: 'Double' }
    return <View style={st.valoresLinha}>
      {chaves.map((chave) => <View key={chave} style={st.valorItem}>
        <Text style={st.valorRotulo}>{rotulos[chave]}</Text>
        <TextInput
          accessibilityLabel={`Valor do ${rotulos[chave]}`}
          style={st.valorInput}
          value={campos[chave]}
          onChangeText={(texto) => setCampos((atual) => ({ ...atual, [chave]: texto }))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.muted}
          selectTextOnFocus
        />
      </View>)}
    </View>
  }

  const renderEtapa3Cash = () => <View style={{ gap: 12 }}>
    {renderCampoValor(jogoExistente ? 'Fichas adicionadas' : 'Buy-in')}
    <View style={st.linhaOpcoes}>
      {[100, 500, 1000].map((incremento) => <TouchableOpacity key={incremento} accessibilityRole="button" accessibilityLabel={`Adicionar ${incremento} reais`} style={st.botaoIncremento} onPress={() => setValorTexto(valorCampo(valor + incremento))}>
        <Text style={st.botaoIncrementoTexto}>{`+${formatarValor(incremento)}`}</Text>
      </TouchableOpacity>)}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Zerar valor" style={st.botaoZerar} onPress={() => setValorTexto('')}>
        <Ionicons name="refresh" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
    <Text style={st.ajuda}>Toque nos botões para somar ou digite o valor direto.</Text>
  </View>

  const renderEtapa3Torneio = () => {
    if (reentradaDouble) return <View style={{ gap: 12 }}>
      <Text style={st.ajuda}>{`Você entrou no Late, então a reentrada é o Double late: valor fixo, já com taxa (${moeda(parseValor(campos.double))}).`}</Text>
      {renderCampoValor('Total')}
    </View>
    if (jogoExistente) return <View style={{ gap: 12 }}>
      <View style={st.segmento}>
        {(['rebuy', 'addon'] as const).map((opcao) => {
          const ativo = reentrada === opcao
          return <TouchableOpacity key={opcao} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[st.segmentoBotao, ativo && st.segmentoBotaoAtivo]} onPress={() => setReentrada(opcao)}>
            <Text style={[st.segmentoTexto, ativo && st.segmentoTextoAtivo]}>{opcao === 'rebuy' ? 'Rebuy' : 'Add-on'}</Text>
            <Text style={[st.segmentoSub, ativo && st.segmentoTextoAtivo]}>{moeda(opcao === 'rebuy' ? valores.rebuy : valores.addon)}</Text>
          </TouchableOpacity>
        })}
      </View>
      {renderValoresTorneio([reentrada])}
      {renderCampoValor('Total')}
    </View>

    const opcoes: { valor: EntradaTorneio; rotulo: string; detalhe: string }[] = [
      { valor: 'buyin', rotulo: 'Somente Buy-in', detalhe: moeda(valores.buyin) },
      { valor: 'late', rotulo: 'Late', detalhe: `Buy-in + Add-on · ${moeda(valores.buyin + valores.addon)}` },
      ...(temDoubleLate ? [{ valor: 'double_late' as const, rotulo: 'Double late', detalhe: `valor fixo, já com taxa · ${moeda(parseValor(campos.double))}` }] : [])
    ]
    const chavesValores: (keyof CamposTorneio)[] = temDoubleLate ? ['buyin', 'addon', 'rebuy', 'taxa', 'double'] : ['buyin', 'addon', 'rebuy', 'taxa']
    return <View style={{ gap: 10 }}>
      {/* Valores do torneio: resumo numa linha; abre para editar. */}
      <View style={st.valoresCaixa}>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: valoresAbertos }} style={st.valoresResumo} onPress={() => setValoresAbertos((aberto) => !aberto)}>
          <Text numberOfLines={1} style={st.valoresResumoTexto}>{`Buy-in ${formatarValor(valores.buyin)} · Add-on ${formatarValor(valores.addon)} · Rebuy ${formatarValor(valores.rebuy)} · Taxa/BC ${formatarValor(valores.taxa)}`}</Text>
          <Ionicons name={valoresAbertos ? 'chevron-up' : 'create-outline'} size={16} color={colors.primary} />
        </TouchableOpacity>
        {valoresAbertos && renderValoresTorneio(chavesValores)}
        {valoresAbertos && typeof torneio?.url_origem === 'string' && torneio.url_origem.trim() !== '' && <TouchableOpacity accessibilityRole="link" accessibilityLabel="Abrir página do torneio" style={st.urlTorneio} onPress={() => void Linking.openURL(String(torneio.url_origem))}>
          <Ionicons name="link-outline" size={15} color={colors.primary} />
          <Text numberOfLines={1} style={st.urlTorneioTexto}>{String(torneio.url_origem).replace(/^https?:\/\//, '')}</Text>
          <Ionicons name="open-outline" size={14} color={colors.primary} />
        </TouchableOpacity>}
      </View>
      {opcoes.map((opcao) => {
        const ativo = entrada === opcao.valor
        return <TouchableOpacity key={opcao.valor} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[st.opcaoEntrada, st.opcaoEntradaTopo, ativo && st.opcaoAtiva]} onPress={() => setEntrada(opcao.valor)}>
          <Ionicons name={ativo ? 'radio-button-on' : 'radio-button-off'} size={20} color={ativo ? colors.primary : colors.muted} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.opcaoTitulo}>{opcao.rotulo}</Text>
            <Text style={st.opcaoSub}>{opcao.detalhe}</Text>
          </View>
        </TouchableOpacity>
      })}
      {entrada !== 'double_late' && <View style={st.checksUnicos}>
        <LinhaToggle ativo={comRebuy} rotulo="Rebuy" detalhe={moeda(valores.rebuy)} onChange={setComRebuy} />
        <LinhaToggle ativo={comTaxa} rotulo="Taxa/BC" detalhe={moeda(valores.taxa)} onChange={setComTaxa} />
      </View>}
      {renderCampoValor('Total')}
      {entrada === 'buyin' && !comRebuy && <Text style={st.ajuda}>Entrando só com o Buy-in, você pode lançar rebuys depois pela sessão ativa.</Text>}
    </View>
  }

  const renderEtapa4 = () => <View style={{ gap: 14 }}>
    <View style={st.linhaOpcoes}>
      {FORMAS.map((opcao) => {
        const ativo = forma === opcao.valor
        return <TouchableOpacity key={opcao.valor} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[st.opcaoForma, ativo && st.opcaoAtiva]} onPress={() => escolherForma(opcao.valor)}>
          <Ionicons name={opcao.icone} size={20} color={ativo ? colors.primary : colors.textSecondary} />
          <Text style={st.opcaoTitulo}>{opcao.rotulo}</Text>
        </TouchableOpacity>
      })}
    </View>
    {forma === 'credito' && <View style={[st.taxaRow, aplicarTaxaCartao ? st.taxaRowAtiva : st.taxaRowInativa]}>
      <View style={[st.taxaIcone, aplicarTaxaCartao && st.taxaIconeAtivo]}><Ionicons name="pricetag-outline" size={17} color={aplicarTaxaCartao ? '#15803D' : colors.muted} /></View>
      <View style={{ flex: 1 }}>
        <Text style={st.taxaTitulo}>{aplicarTaxaCartao ? `Taxa ativada · ${moeda(arredondar(valor * (taxaPadraoPercentual / 100)))}` : 'Taxa desativada'}</Text>
        <Text style={st.taxaSub}>{aplicarTaxaCartao ? `${formatarValor(taxaPadraoPercentual)}% calculados automaticamente sobre o valor` : 'Nenhuma taxa será adicionada'}</Text>
      </View>
      <View style={st.taxaControle}>
        <Toggle accessibilityLabel="Aplicar taxa" value={aplicarTaxaCartao} onValueChange={setAplicarTaxaCartao} corAtiva="#22C55E" />
        <Text style={[st.taxaEstado, aplicarTaxaCartao && st.taxaEstadoAtivo]}>{aplicarTaxaCartao ? 'Sim' : 'Não'}</Text>
      </View>
    </View>}
    {forma && <View style={st.resumo}>
      <Text style={st.resumoTitulo}>Resumo</Text>
      <Text style={st.resumoLinha}>{modalidade === 'cash'
        ? `Cash ${rotuloVarianteCash(variante || undefined)} · ${visualSessao.nome}`
        : `${jogoExistente?.torneio_nome || torneio?.nome || nomeManual.trim() || 'Torneio'} · ${visualSessao.nome}`}</Text>
      <Text style={st.resumoLinha}>{`${descricaoEntrada()}: ${moeda(valor)}`}</Text>
      {taxaCartao > 0 && <Text style={st.resumoLinha}>{`Taxa: ${moeda(taxaCartao)}`}</Text>}
      <Text style={st.resumoTotal}>{`Total: ${moeda(valor + taxaCartao)}`}</Text>
    </View>}
  </View>

  const corpo = etapa === 1 ? renderEtapa1()
    : etapa === 2 ? (modalidade === 'cash' ? renderEtapa2Cash() : renderEtapa2Torneio())
      : etapa === 3 ? (modalidade === 'cash' ? renderEtapa3Cash() : renderEtapa3Torneio())
        : renderEtapa4()

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancelar}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fundo}>
      <View style={st.card}>
        <View style={st.cabecalho}>
          <Logo nome={visualSessao.nome} cor={visualSessao.cor} logo={visualSessao.logo} tamanho={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.titulo}>{jogoExistente ? tituloJogoExistente : 'Adicionar jogo'}</Text>
            <Text style={st.sub}>{`${visualSessao.nome} · sessão de ${contexto.dataTexto}`}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={onCancelar}><Ionicons name="close" size={22} color={colors.muted} /></TouchableOpacity>
        </View>

        {/* Linha de progresso: números conectados, etapa atual em destaque. */}
        <View style={st.progresso}>
          {ETAPAS.map((rotulo, indice) => {
            const numeroEtapa = indice + 1
            const feita = numeroEtapa < etapa
            const atual = numeroEtapa === etapa
            const clicavel = feita && numeroEtapa >= etapaMinima
            return <View key={rotulo} style={st.progressoItem}>
              {indice > 0 && <View style={[st.progressoLinha, numeroEtapa <= etapa && st.progressoLinhaFeita]} />}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Etapa ${numeroEtapa}: ${rotulo}`} disabled={!clicavel} onPress={() => irPara(numeroEtapa)} style={[st.progressoBolinha, feita && st.progressoBolinhaFeita, atual && st.progressoBolinhaAtual]}>
                {feita ? <Ionicons name="checkmark" size={15} color="#fff" /> : <Text style={[st.progressoNumero, atual && st.progressoNumeroAtual]}>{numeroEtapa}</Text>}
              </TouchableOpacity>
              <Text numberOfLines={1} style={[st.progressoRotulo, (atual || feita) && st.progressoRotuloAtivo]}>{rotulo}</Text>
            </View>
          })}
        </View>

        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
          {corpo}
        </ScrollView>

        <View style={st.rodape}>
          {etapa > etapaMinima
            ? <TouchableOpacity accessibilityRole="button" style={st.botaoVoltar} onPress={() => irPara(etapa - 1)}><Text style={st.botaoVoltarTexto}>Voltar</Text></TouchableOpacity>
            : <TouchableOpacity accessibilityRole="button" style={st.botaoVoltar} onPress={onCancelar}><Text style={st.botaoVoltarTexto}>Cancelar</Text></TouchableOpacity>}
          {etapa < 4
            ? <TouchableOpacity accessibilityRole="button" disabled={!podeAvancar} style={[st.botaoAvancar, !podeAvancar && st.botaoDesativado]} onPress={() => irPara(etapa + 1)}><Text style={st.botaoAvancarTexto}>Continuar</Text></TouchableOpacity>
            : <TouchableOpacity accessibilityRole="button" disabled={!podeAvancar || salvando} style={[st.botaoAvancar, (!podeAvancar || salvando) && st.botaoDesativado]} onPress={() => void confirmar()}>
              {salvando ? <ActivityIndicator color="#fff" /> : <Text style={st.botaoAvancarTexto}>Confirmar</Text>}
            </TouchableOpacity>}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>
}

const st = StyleSheet.create({
  torneiosTopo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  botaoOntem: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.primary },
  botaoOntemAtivo: { backgroundColor: colors.primary },
  botaoOntemTexto: { fontSize: 12, fontWeight: '800', color: colors.primary },
  horaOntem: { fontSize: 9, fontWeight: '800', color: '#B45309', textTransform: 'uppercase' },
  fundo: { flex: 1, backgroundColor: 'rgba(23,63,53,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  card: { width: '100%', maxWidth: 460, maxHeight: '92%', backgroundColor: colors.surface, borderRadius: 18, padding: 18, gap: 14 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titulo: { fontSize: 18, fontWeight: '900', color: colors.text },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  progresso: { flexDirection: 'row', alignItems: 'flex-start' },
  progressoItem: { flex: 1, alignItems: 'center', gap: 4 },
  // A linha liga a borda de um círculo à do anterior (sem passar por dentro) e fica atrás deles.
  progressoLinha: { position: 'absolute', zIndex: 0, top: 14, left: '-50%', right: '50%', marginLeft: 19, marginRight: 19, height: 2, borderRadius: 1, backgroundColor: colors.border },
  progressoLinhaFeita: { backgroundColor: colors.primary },
  progressoBolinha: { position: 'relative', zIndex: 1, width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  progressoBolinhaFeita: { borderColor: colors.primary, backgroundColor: colors.primary },
  progressoBolinhaAtual: { borderColor: colors.primary, backgroundColor: '#FFF7E6', transform: [{ scale: 1.12 }] },
  progressoNumero: { fontSize: 13, fontWeight: '900', color: colors.muted },
  progressoNumeroAtual: { color: colors.primary, fontSize: 14 },
  progressoRotulo: { fontSize: 11, fontWeight: '700', color: colors.muted },
  progressoRotuloAtivo: { color: colors.text },
  rotulo: { fontSize: 12, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 },
  opcoesGrandes: { gap: 10 },
  opcaoGrande: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  opcaoAtiva: { borderColor: colors.primary, borderWidth: 2, backgroundColor: '#EEF5F1' },
  opcaoIcone: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EEF5F1', alignItems: 'center', justifyContent: 'center' },
  opcaoIconeAtivo: { backgroundColor: colors.primary },
  opcaoTitulo: { fontSize: 15, fontWeight: '800', color: colors.text },
  opcaoSub: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  linhaOpcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcaoMedia: { flex: 1, minWidth: 130, minHeight: 56, alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  linhaLista: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  hora: { width: 52, minHeight: 34, borderRadius: 8, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  horaTexto: { fontSize: 13, fontWeight: '900', color: colors.primary },
  linkBotao: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  linkTexto: { fontSize: 13, fontWeight: '800', color: colors.primary, textAlign: 'center' },
  erro: { fontSize: 13, color: '#B91C1C' },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  campoValor: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFBEB' },
  campoValorPrefixo: { fontSize: 18, fontWeight: '800', color: colors.textSecondary },
  campoValorInput: { flex: 1, minWidth: 0, fontSize: 26, fontWeight: '900', color: colors.text, paddingVertical: 6 },
  valoresLinha: { flexDirection: 'row', gap: 6 },
  valorItem: { flex: 1, minWidth: 0, gap: 3 },
  valoresCaixa: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, padding: 10, gap: 8 },
  urlTorneio: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  urlTorneioTexto: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '700', color: colors.primary, textDecorationLine: 'underline' },
  valoresResumo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  valoresResumoTexto: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  checksUnicos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggleLinha: { flex: 1, minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  toggleLinhaAtiva: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  valorRotulo: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.3 },
  valorInput: { minHeight: 38, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 6, fontSize: 14, fontWeight: '800', color: colors.text, backgroundColor: colors.surface },
  botaoIncremento: { flex: 1, minWidth: 80, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#EEF5F1', borderWidth: 1, borderColor: '#CFE3D8' },
  botaoIncrementoTexto: { fontSize: 16, fontWeight: '900', color: colors.primary },
  botaoZerar: { width: 46, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  ajuda: { fontSize: 12, color: colors.textSecondary },
  opcaoEntrada: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  opcaoEntradaTopo: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  checksEntrada: { paddingHorizontal: 12, paddingBottom: 10, gap: 4 },
  check: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkTexto: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  checkDetalhe: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
  segmento: { flexDirection: 'row', gap: 8 },
  segmentoBotao: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  segmentoBotaoAtivo: { borderColor: colors.primary, backgroundColor: colors.primary },
  segmentoTexto: { fontSize: 15, fontWeight: '900', color: colors.text },
  segmentoSub: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  segmentoTextoAtivo: { color: '#fff' },
  opcaoForma: { flex: 1, minWidth: 90, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  taxaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  taxaRowAtiva: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  taxaRowInativa: { borderColor: colors.border, backgroundColor: colors.background },
  taxaIcone: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  taxaIconeAtivo: { backgroundColor: '#DCFCE7' },
  taxaTitulo: { fontSize: 14, fontWeight: '800', color: colors.text },
  taxaSub: { fontSize: 12, color: colors.textSecondary },
  taxaControle: { alignItems: 'center', gap: 2 },
  taxaEstado: { fontSize: 11, fontWeight: '800', color: colors.muted },
  taxaEstadoAtivo: { color: '#15803D' },
  resumo: { padding: 12, borderRadius: 12, backgroundColor: colors.background, gap: 3 },
  resumoTitulo: { fontSize: 12, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
  resumoLinha: { fontSize: 14, color: colors.text },
  resumoTotal: { fontSize: 16, fontWeight: '900', color: colors.text, marginTop: 4 },
  rodape: { flexDirection: 'row', gap: 10 },
  botaoVoltar: { minHeight: 46, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  botaoVoltarTexto: { fontSize: 15, fontWeight: '800', color: colors.textSecondary },
  botaoAvancar: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.primary },
  botaoAvancarTexto: { fontSize: 15, fontWeight: '900', color: '#fff' },
  botaoDesativado: { opacity: 0.4 }
})
