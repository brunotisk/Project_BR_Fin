import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  KeyboardAvoidingView,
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
import { useFocusEffect } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import { useLayoutMode } from '../services/LayoutModeProvider'
import { confirmar, notify } from '../utils/notify'
import {
  carregarCartoesControle,
  carregarMesCartoesControleSelecionado,
  carregarSimuladorCaixa,
  DadosSimuladorCaixa,
  gerarUuidPoker,
  LancamentoPixSimulador,
  LocalPokerConfig,
  carregarConfiguracoesLocaisPoker,
  carregarHistoricoLancamentosPix,
  zerarHistoricoLancamentosPix,
  erroTabelaPixAusente,
  RegistroHistoricoPix,
  salvarSimuladorCaixa,
  sincronizarConfiguracoesLocaisPoker,
  sincronizarLancamentosPix,
  somarLancamentosPix,
  salvarCartoesControle,
  salvarMesCartoesControleSelecionado
} from '../services/planilhasService'
import { CartaoControleItem } from '../types'

const NOMES_MESES_CONTROLE = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MESES_ABREVIADOS_CONTROLE = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const NUMERO_MES_CONTROLE: Record<string, number> = Object.fromEntries(NOMES_MESES_CONTROLE.map((nome, indice) => [nome.toLowerCase(), indice + 1]))

function mesReferenciaParaChave(mesReferencia: string) {
  const [nomeMes, anoTexto] = mesReferencia.trim().split(/\s+/)
  const numeroMes = NUMERO_MES_CONTROLE[nomeMes.toLowerCase()]
  return numeroMes && anoTexto ? `${anoTexto}-${String(numeroMes).padStart(2, '0')}` : hojeControleSP().slice(0, 7)
}

function hojeControleSP() {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const parte = (tipo: string) => partes.find((item) => item.type === tipo)?.value || '01'
  return `${parte('year')}-${parte('month')}-${parte('day')}`
}

function formatarDataControle(valor: string) {
  const iso = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!iso) return valor
  return `${iso[3]}/${MESES_ABREVIADOS_CONTROLE[Number(iso[2]) - 1]}/${iso[1]}`
}

/** Instante ISO → "YYYY-MM-DD" em America/Sao_Paulo. */
function dataSPDeInstante(instante: string | null | undefined) {
  if (!instante) return ''
  const data = new Date(instante)
  if (Number.isNaN(data.getTime())) return ''
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(data)
  const parte = (tipo: string) => partes.find((item) => item.type === tipo)?.value || '01'
  return `${parte('year')}-${parte('month')}-${parte('day')}`
}

/** Instante ISO → "04/12 14:32" em America/Sao_Paulo. */
function formatarConfirmacaoPix(instante: string | null | undefined) {
  if (!instante) return ''
  const data = new Date(instante)
  if (Number.isNaN(data.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }).format(data)
}

const STATUS_PIX_VISUAL = {
  pendente: { rotulo: 'Pendente', cor: '#B45309', fundo: '#FEF3C7' },
  transferido: { rotulo: 'Na conta', cor: '#15803D', fundo: '#DCFCE7' },
  cancelado: { rotulo: 'Cancelado', cor: '#64748B', fundo: '#F1F5F9' }
} as const

/** "2026-12-04" → "04/12". */
function formatarDiaMesNumerico(valor: string) {
  const iso = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return iso ? `${iso[3]}/${iso[2]}` : valor
}

function formatarDiaMesControle(valor: string) {
  const iso = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return `${iso[3]}/${MESES_ABREVIADOS_CONTROLE[Number(iso[2]) - 1]}`
  const legado = valor.match(/^(\d{1,2})[\/-]([a-zç]+|\d{1,2})(?:[\/-]\d{2,4})?$/i)
  return legado ? `${legado[1].padStart(2, '0')}/${legado[2].slice(0, 3).toLowerCase()}` : valor
}

function formatarMoedaSemCentavos(valor: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Number(valor) || 0)
}

function formatarMoedaSimulador(valor: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor) || 0)
}

function dataLegadaParaISO(valor: string, mesPadrao: string) {
  const iso = valor.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const legado = valor.trim().toLowerCase().match(/^(\d{1,2})[\/-]([a-zç]+|\d{1,2})(?:[\/-](\d{2,4}))?$/i)
  if (!legado) return ''
  const numeroMes = /^\d+$/.test(legado[2]) ? Number(legado[2]) : (MESES_ABREVIADOS_CONTROLE.indexOf(legado[2].slice(0, 3)) + 1)
  if (numeroMes < 1 || numeroMes > 12) return ''
  const anoPadrao = mesPadrao.slice(0, 4)
  const ano = legado[3] ? Number(legado[3].length === 2 ? `20${legado[3]}` : legado[3]) : Number(anoPadrao)
  return `${ano}-${String(numeroMes).padStart(2, '0')}-${String(Number(legado[1])).padStart(2, '0')}`
}

function obterOpcoesMesesControle() {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'numeric' }).formatToParts(new Date())
  const anoAtual = Number(partes.find((parte) => parte.type === 'year')?.value)
  const numeroMesAtual = Number(partes.find((parte) => parte.type === 'month')?.value)
  return [-1, 0, 1].map((deslocamento) => {
    const indice = anoAtual * 12 + numeroMesAtual - 1 + deslocamento
    const ano = Math.floor(indice / 12)
    const numeroMes = (indice % 12) + 1
    return { valor: `${NOMES_MESES_CONTROLE[numeroMes - 1]} ${ano}`, mes: NOMES_MESES_CONTROLE[numeroMes - 1], titulo: deslocamento === -1 ? 'Mês anterior' : deslocamento === 0 ? 'Mês atual' : 'Mês seguinte' }
  })
}

const OPCOES_MESES_CONTROLE = obterOpcoesMesesControle()

/** "Dezembro 2026" → "dez/26". */
function abreviarMesControle(valor: string) {
  const [nome, ano] = valor.split(' ')
  const indice = NOMES_MESES_CONTROLE.findIndex((mes) => mes.toLowerCase() === (nome || '').toLowerCase())
  const abreviado = indice >= 0 ? MESES_ABREVIADOS_CONTROLE[indice] : (nome || '').slice(0, 3).toLowerCase()
  return ano ? `${abreviado}/${ano.slice(-2)}` : abreviado
}

type OpcaoCartaoSimulador = {
  chave: string
  mes: string
  tituloMes: string
  item: CartaoControleItem
}

type CampoValorSimulador = 'valor_cartoes' | 'valor_contas' | 'valor_dinheiro' | 'valor_pix' | 'valor_conta_corrente' | 'valor_salario'
// O PIX é a soma dos lançamentos individuais, então não tem campo de texto próprio.
type CampoEntradaSimulador = Exclude<CampoValorSimulador, 'valor_cartoes' | 'valor_pix'>
type FonteTransferenciaSimulador = Exclude<CampoValorSimulador, 'valor_pix'>
type ValoresEntradaSimulador = Record<CampoEntradaSimulador, string>
type SituacaoPagamentoCartao = 'pago' | 'nao_pago' | 'vencida'

const ENTRADAS_SIMULADOR_VAZIAS: ValoresEntradaSimulador = { valor_contas: '', valor_dinheiro: '', valor_conta_corrente: '', valor_salario: '' }

const SIMULADOR_INICIAL: DadosSimuladorCaixa = {
  valor_cartoes: 0,
  valor_contas: 0,
  valor_dinheiro: 0,
  valor_pix: 0,
  valor_conta_corrente: 0,
  valor_salario: 0,
  valor_necessario: 0,
  cartoes_selecionados: [],
  lancamentos_pix: []
}

function normalizarMesSelecionado(mesSalvo: string) {
  // Valores legados sem ano não identificam um período específico.
  if (!/\d{4}/.test(mesSalvo)) return OPCOES_MESES_CONTROLE[1].valor
  return OPCOES_MESES_CONTROLE.find((opcao) => opcao.valor.toLowerCase() === mesSalvo.toLowerCase() || opcao.mes.toLowerCase() === mesSalvo.trim().toLowerCase())?.valor || OPCOES_MESES_CONTROLE[1].valor
}

export function CartoesControleScreen() {
  const desktop = useLayoutMode().modo === 'desktop'
  const insets = useSafeAreaInsets()
  const [mesAtual, setMesAtual] = useState(() => normalizarMesSelecionado(carregarMesCartoesControleSelecionado()))
  const [vigentes, setVigentes] = useState<CartaoControleItem[]>([])
  const [detalhados, setDetalhados] = useState<CartaoControleItem[]>([])
  const [atualizadoEm, setAtualizadoEm] = useState('')
  // No computador os três meses aparecem juntos; guarda os cartões de cada um.
  const [itensPorMes, setItensPorMes] = useState<Record<string, CartaoControleItem[]>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [copiandoCartoes, setCopiandoCartoes] = useState(false)
  const [opcoesCartoesSimulador, setOpcoesCartoesSimulador] = useState<OpcaoCartaoSimulador[]>([])
  const [simulador, setSimulador] = useState<DadosSimuladorCaixa>(SIMULADOR_INICIAL)
  const [valoresEntradaSimulador, setValoresEntradaSimulador] = useState<ValoresEntradaSimulador>(ENTRADAS_SIMULADOR_VAZIAS)
  const [valoresAnterioresSimulador, setValoresAnterioresSimulador] = useState<ValoresEntradaSimulador>(ENTRADAS_SIMULADOR_VAZIAS)
  const [fontesSelecionadasSimulador, setFontesSelecionadasSimulador] = useState<FonteTransferenciaSimulador[]>([])
  const [lancamentosPix, setLancamentosPix] = useState<LancamentoPixSimulador[]>([])
  const [pixSelecionados, setPixSelecionados] = useState<string[]>([])
  const [novoPixDescricao, setNovoPixDescricao] = useState('')
  const [novoPixValor, setNovoPixValor] = useState('')
  // Novo PIX: no modo "clube" a descrição é montada com data + clube (ex.: "04/12 - H2").
  const [modoPix, setModoPix] = useState<'clube' | 'manual' | null>(null)
  const [novoPixData, setNovoPixData] = useState(() => hojeControleSP())
  const [novoPixClube, setNovoPixClube] = useState<string | null>(null)
  const [clubesPix, setClubesPix] = useState<LocalPokerConfig[]>(() => carregarConfiguracoesLocaisPoker())
  const [calendarioPixAberto, setCalendarioPixAberto] = useState(false)
  const [mesCalendarioPix, setMesCalendarioPix] = useState(() => hojeControleSP().slice(0, 7))
  // Mudanças ainda não gravadas na tabela lancamentos_pix (vão junto com "Salvar").
  const [pixTransferidosPendentes, setPixTransferidosPendentes] = useState<LancamentoPixSimulador[]>([])
  const [pixRemovidosIds, setPixRemovidosIds] = useState<string[]>([])
  const [historicoPixAberto, setHistoricoPixAberto] = useState(false)
  const [historicoPix, setHistoricoPix] = useState<RegistroHistoricoPix[]>([])
  const [carregandoHistoricoPix, setCarregandoHistoricoPix] = useState(false)
  const [erroHistoricoPix, setErroHistoricoPix] = useState('')
  const [mesHistoricoPix, setMesHistoricoPix] = useState<string | null>(null)
  const [zerandoHistoricoPix, setZerandoHistoricoPix] = useState(false)
  const [seletorCartoesAberto, setSeletorCartoesAberto] = useState(false)
  const [listaPixAberta, setListaPixAberta] = useState(false)
  const [salvandoSimulador, setSalvandoSimulador] = useState(false)
  const [resetandoSimulador, setResetandoSimulador] = useState(false)

  // Modal para adicionar/editar cartão
  const [modalVisible, setModalVisible] = useState(false)
  const [tabelaAlvo, setTabelaAlvo] = useState<'vigente' | 'detalhado_ma'>('vigente')
  const [itemEditando, setItemEditando] = useState<CartaoControleItem | null>(null)

  // Campos do formulário do modal
  const [formNome, setFormNome] = useState('')
  const [formValor, setFormValor] = useState('')
  const [formValorMA, setFormValorMA] = useState('')
  const [formValorSemMA, setFormValorSemMA] = useState('')
  const [formFechamento, setFormFechamento] = useState('')
  const [formPagamento, setFormPagamento] = useState('')
  const [formFechamentoEstimado, setFormFechamentoEstimado] = useState(false)
  const [formStatus, setFormStatus] = useState<'aberto' | 'fechado'>('aberto')
  const [formSituacaoPagamento, setFormSituacaoPagamento] = useState<SituacaoPagamentoCartao>('nao_pago')
  const [campoCalendario, setCampoCalendario] = useState<'fechamento' | 'pagamento' | null>(null)
  const [mesCalendario, setMesCalendario] = useState(() => mesReferenciaParaChave(mesAtual))

  const diasCalendario = useMemo(() => {
    const [ano, mes] = mesCalendario.split('-').map(Number)
    const primeiroDia = new Date(ano, mes - 1, 1).getDay()
    const totalDias = new Date(ano, mes, 0).getDate()
    return [...Array.from({ length: primeiroDia }, () => 0), ...Array.from({ length: totalDias }, (_, indice) => indice + 1)]
  }, [mesCalendario])

  const diasCalendarioPix = useMemo(() => {
    const [ano, mes] = mesCalendarioPix.split('-').map(Number)
    const primeiroDia = new Date(ano, mes - 1, 1).getDay()
    const totalDias = new Date(ano, mes, 0).getDate()
    return [...Array.from({ length: primeiroDia }, () => 0), ...Array.from({ length: totalDias }, (_, indice) => indice + 1)]
  }, [mesCalendarioPix])

  const carregarClubesPix = useCallback(async () => {
    try {
      const clubes = await sincronizarConfiguracoesLocaisPoker()
      if (clubes.length) setClubesPix(clubes)
    } catch (erro) {
      console.warn('Erro ao carregar clubes para o PIX:', erro)
    }
  }, [])

  const carregar = useCallback(async (mes: string) => {
    try {
      const { vigentes: v, detalhados: d } = await carregarCartoesControle(mes)
      setVigentes(v)
      setDetalhados(d)
      setAtualizadoEm(v[0]?.atualizado_em_texto || d[0]?.atualizado_em_texto || '')
    } catch (err) {
      console.warn('Erro ao carregar cartões:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  const carregarCartoesDoSimulador = useCallback(async () => {
    try {
      const opcoes = await Promise.all(OPCOES_MESES_CONTROLE.map(async (opcaoMes) => {
        const dados = await carregarCartoesControle(opcaoMes.valor)
        return [...dados.vigentes, ...dados.detalhados].map((item) => ({
          chave: `${opcaoMes.valor}|${item.id}`,
          mes: opcaoMes.valor,
          tituloMes: `${opcaoMes.titulo} · ${opcaoMes.mes}`,
          item
        }))
      }))
      // Faturas já pagas não entram no simulador.
      const opcoesUnicas = new Map(opcoes.flat().filter((opcao) => opcao.item.situacao_pagamento !== 'pago').map((opcao) => [opcao.chave, opcao]))
      setOpcoesCartoesSimulador(Array.from(opcoesUnicas.values()))
      // Remove da seleção cartões que deixaram de estar disponíveis (ex.: marcados como pagos).
      setSimulador((atual) => {
        const validos = atual.cartoes_selecionados.filter((chave) => opcoesUnicas.has(chave))
        return validos.length === atual.cartoes_selecionados.length ? atual : { ...atual, cartoes_selecionados: validos }
      })
    } catch (erro) {
      console.warn('Erro ao carregar cartões do simulador:', erro)
    }
  }, [])

  const carregarDadosSimulador = useCallback(async () => {
    try {
      const dados = await carregarSimuladorCaixa()
      setSimulador(dados)
      setLancamentosPix(dados.lancamentos_pix || [])
      setPixSelecionados([])
      setPixTransferidosPendentes([])
      setPixRemovidosIds([])
      const valoresCarregados = {
        valor_contas: dados.valor_contas ? String(dados.valor_contas) : '',
        valor_dinheiro: dados.valor_dinheiro ? String(dados.valor_dinheiro) : '',
        valor_conta_corrente: dados.valor_conta_corrente ? String(dados.valor_conta_corrente) : '',
        valor_salario: dados.valor_salario ? String(dados.valor_salario) : ''
      }
      setValoresEntradaSimulador(valoresCarregados)
      setValoresAnterioresSimulador(valoresCarregados)
    } catch (erro) {
      console.warn('Erro ao carregar simulador de caixa:', erro)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      const mesSalvo = carregarMesCartoesControleSelecionado()
      const mesValido = normalizarMesSelecionado(mesSalvo)
      setMesAtual(mesValido)
      if (mesValido !== mesSalvo) salvarMesCartoesControleSelecionado(mesValido)
      carregar(mesValido)
      void carregarCartoesDoSimulador()
      void carregarDadosSimulador()
      void carregarClubesPix()
    }, [carregar, carregarCartoesDoSimulador, carregarDadosSimulador, carregarClubesPix])
  )

  const carregarTodosMeses = useCallback(async () => {
    try {
      const lista = await Promise.all(OPCOES_MESES_CONTROLE.map(async (opcao) => {
        const dados = await carregarCartoesControle(opcao.valor)
        return [opcao.valor, [...dados.vigentes, ...dados.detalhados]] as [string, CartaoControleItem[]]
      }))
      setItensPorMes((atual) => ({ ...atual, ...Object.fromEntries(lista) }))
    } catch (erro) {
      console.warn('Erro ao carregar os meses dos cartões:', erro)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      if (desktop) void carregarTodosMeses()
    }, [desktop, carregarTodosMeses])
  )

  // O mês ativo (o que é editado/salvo) reflete sempre o estado atual na grade de meses.
  useEffect(() => {
    if (!desktop || loading) return
    setItensPorMes((atual) => ({ ...atual, [mesAtual]: [...vigentes, ...detalhados] }))
  }, [desktop, loading, mesAtual, vigentes, detalhados])

  // Torna um mês o ativo antes de editar/adicionar nele (computador).
  const ativarMes = (mes: string) => {
    if (mes === mesAtual) return
    const itens = itensPorMes[mes] || []
    setMesAtual(mes)
    salvarMesCartoesControleSelecionado(mes)
    setVigentes(itens.filter((item) => item.tabela_tipo === 'vigente'))
    setDetalhados(itens.filter((item) => item.tabela_tipo !== 'vigente'))
  }

  const mudarMes = (novoMes: string) => {
    setMesAtual(novoMes)
    salvarMesCartoesControleSelecionado(novoMes)
    carregar(novoMes)
  }

  const copiarCartoesDoMesAtual = async () => {
    const mesAtualReferencia = OPCOES_MESES_CONTROLE[1].valor
    const mesDestino = OPCOES_MESES_CONTROLE[2].valor
    if ((!desktop && mesAtual !== mesDestino) || copiandoCartoes) return
    if (desktop) ativarMes(mesDestino)
    setCopiandoCartoes(true)
    try {
      const [origem, destino] = await Promise.all([
        carregarCartoesControle(mesAtualReferencia),
        carregarCartoesControle(mesDestino)
      ])
      const cartoesOrigem = [...origem.vigentes, ...origem.detalhados]
      const cartoesDestino = [...destino.vigentes, ...destino.detalhados]
      if (!cartoesOrigem.length) {
        notify('Nenhum cartão para copiar', `Não há cartões cadastrados em ${mesAtualReferencia}.`)
        return
      }
      const existentes = new Set(cartoesDestino.map((item) => `${item.tabela_tipo}|${item.cartao_nome.trim().toLowerCase()}`))
      const novos = cartoesOrigem.filter((item) => !existentes.has(`${item.tabela_tipo}|${item.cartao_nome.trim().toLowerCase()}`)).map((item) => ({
        ...item,
        id: gerarUuidPoker(),
        mes_referencia: mesDestino,
        status: 'aberto' as const,
        situacao_pagamento: 'nao_pago' as const
      }))
      if (!novos.length) {
        notify('Cartões já copiados', 'O mês seguinte já possui todos os cartões do mês atual.')
        return
      }
      const novosVigentes = [...destino.vigentes, ...novos.filter((item) => item.tabela_tipo === 'vigente')]
      const novosDetalhados = [...destino.detalhados, ...novos.filter((item) => item.tabela_tipo === 'detalhado_ma')]
      await salvarCartoesControle([...novosVigentes, ...novosDetalhados], mesDestino)
      setVigentes(novosVigentes)
      setDetalhados(novosDetalhados)
      notify('Cartões copiados', `${novos.length} cartão(ões) copiado(s) para ${mesDestino} com status Aberto.`)
    } catch (erro: any) {
      notify('Não foi possível copiar os cartões', erro?.message || 'Tente novamente.')
    } finally {
      setCopiandoCartoes(false)
    }
  }

  const abrirModalNovo = (tipo: 'vigente' | 'detalhado_ma', mes = mesAtual) => {
    setTabelaAlvo(tipo)
    setItemEditando(null)
    setFormNome('')
    setFormValor('')
    setFormValorMA('')
    setFormValorSemMA('')
    setFormFechamento('')
    setFormPagamento('')
    setFormFechamentoEstimado(false)
    setFormStatus('aberto')
    setFormSituacaoPagamento('nao_pago')
    setCampoCalendario(null)
    setMesCalendario(mesReferenciaParaChave(mes))
    setModalVisible(true)
  }

  const abrirModalEditar = (item: CartaoControleItem) => {
    setTabelaAlvo(item.tabela_tipo)
    setItemEditando(item)
    setFormNome(item.cartao_nome)
    setFormValor(item.valor > 0 ? item.valor.toString() : '')
    setFormValorMA(item.valor_ma && item.valor_ma > 0 ? item.valor_ma.toString() : '')
    setFormValorSemMA(item.valor_sem_ma && item.valor_sem_ma > 0 ? item.valor_sem_ma.toString() : '')
    setFormFechamento(item.fechamento || '')
    setFormPagamento(item.pagamento || '')
    setFormFechamentoEstimado(item.fechamento_estimado || false)
    setFormStatus(item.status === 'fechado' ? 'fechado' : 'aberto')
    setFormSituacaoPagamento(item.situacao_pagamento || 'nao_pago')
    setCampoCalendario(null)
    setMesCalendario(mesReferenciaParaChave(item.fechamento || item.pagamento || mesAtual))
    setModalVisible(true)
  }

  const abrirCalendario = (campo: 'fechamento' | 'pagamento') => {
    const valor = campo === 'fechamento' ? formFechamento : formPagamento
    setMesCalendario(dataLegadaParaISO(valor, mesReferenciaParaChave(mesAtual)).slice(0, 7) || mesReferenciaParaChave(mesAtual))
    setCampoCalendario((atual) => atual === campo ? null : campo)
  }

  const selecionarData = (dia: number) => {
    const [ano, mes] = mesCalendario.split('-')
    const valor = `${ano}-${mes}-${String(dia).padStart(2, '0')}`
    if (campoCalendario === 'fechamento') setFormFechamento(valor)
    if (campoCalendario === 'pagamento') setFormPagamento(valor)
    setCampoCalendario(null)
  }

  const deslocarMesCalendario = (passo: number) => {
    const [ano, mes] = mesCalendario.split('-').map(Number)
    const novoIndice = ano * 12 + mes - 1 + passo
    setMesCalendario(`${Math.floor(novoIndice / 12)}-${String((novoIndice % 12) + 1).padStart(2, '0')}`)
  }

  // Ao preencher Valor Total e Valor MA, calcula automaticamente o Valor Sem MA
  const atualizarValoresCompletos = (totalStr: string, maStr: string) => {
    setFormValor(totalStr)
    setFormValorMA(maStr)
    const t = parseFloat(totalStr.replace(',', '.')) || 0
    const m = parseFloat(maStr.replace(',', '.')) || 0
    const sem = Math.max(0, t - m)
    setFormValorSemMA(sem > 0 ? sem.toString() : '')
  }

  const salvarItem = async () => {
    if (!formNome.trim()) {
      notify('Atenção', 'Informe o nome do cartão.')
      return
    }

    const valorNum = parseFloat(formValor.replace(',', '.')) || 0
    const valorMANum = parseFloat(formValorMA.replace(',', '.')) || 0
    let valorSemMANum = parseFloat(formValorSemMA.replace(',', '.')) || 0

    if (tabelaAlvo === 'detalhado_ma' && !valorSemMANum && valorNum > 0) {
      valorSemMANum = Math.max(0, valorNum - valorMANum)
    }

    const novoItem: CartaoControleItem = {
      id: itemEditando ? itemEditando.id : gerarUuidPoker(),
      mes_referencia: mesAtual,
      tabela_tipo: tabelaAlvo,
      cartao_nome: formNome.trim(),
      valor: valorNum,
      valor_ma: itemEditando?.valor_ma ?? valorMANum,
      valor_sem_ma: itemEditando?.valor_sem_ma ?? valorSemMANum,
      fechamento: formFechamento.trim(),
      pagamento: formPagamento.trim(),
      fechamento_estimado: formFechamentoEstimado,
      status: formStatus,
      situacao_pagamento: formSituacaoPagamento,
      atualizado_em_texto: atualizadoEm
    }

    let novosVigentes = [...vigentes]
    let novosDetalhados = [...detalhados]

    if (tabelaAlvo === 'vigente') {
      if (itemEditando) {
        novosVigentes = novosVigentes.map((it) => (it.id === itemEditando.id ? novoItem : it))
      } else {
        novosVigentes.push(novoItem)
      }
      setVigentes(novosVigentes)
    } else {
      if (itemEditando) {
        novosDetalhados = novosDetalhados.map((it) => (it.id === itemEditando.id ? novoItem : it))
      } else {
        novosDetalhados.push(novoItem)
      }
      setDetalhados(novosDetalhados)
    }

    try {
      await salvarCartoesControle([...novosVigentes, ...novosDetalhados], mesAtual)
      setModalVisible(false)
      notify('Sucesso', 'Cartão salvo e sincronizado com sucesso!')
    } catch (erro: any) {
      notify('Erro ao sincronizar cartão', erro?.message || 'Os dados não foram enviados ao banco.')
      await carregar(mesAtual)
    }
  }

  const excluirItem = async (id: string, tipo: 'vigente' | 'detalhado_ma') => {
    let novosVigentes = [...vigentes]
    let novosDetalhados = [...detalhados]

    if (tipo === 'vigente') {
      novosVigentes = novosVigentes.filter((c) => c.id !== id)
      setVigentes(novosVigentes)
    } else {
      novosDetalhados = novosDetalhados.filter((c) => c.id !== id)
      setDetalhados(novosDetalhados)
    }

    try {
      await salvarCartoesControle([...novosVigentes, ...novosDetalhados], mesAtual)
      setModalVisible(false)
      notify('Removido', 'Item excluído com sucesso.')
    } catch (erro: any) {
      notify('Erro ao sincronizar exclusão', erro?.message || 'A alteração não foi enviada ao banco.')
      await carregar(mesAtual)
    }
  }

  const mesesDisponiveis = OPCOES_MESES_CONTROLE
  const ordenarItens = (itens: CartaoControleItem[]) => [...itens].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
  const totalDoMes = (itens: CartaoControleItem[]) => itens.reduce((total, item) => total + (item.situacao_pagamento === 'pago' ? 0 : Number(item.valor) || 0), 0)
  const totalPagoDoMes = (itens: CartaoControleItem[]) => itens.reduce((total, item) => total + (item.situacao_pagamento === 'pago' ? Number(item.valor) || 0 : 0), 0)
  const itensDoMes = ordenarItens([...vigentes, ...detalhados])
  const chavesCartoesSelecionados = new Set(simulador.cartoes_selecionados)
  const cartoesSimuladorSelecionados = opcoesCartoesSimulador
    .filter((opcao) => chavesCartoesSelecionados.has(opcao.chave))
  const valorCartoesSimulador = cartoesSimuladorSelecionados
    .reduce((total, opcao) => total + (Number(opcao.item.valor) || 0), 0)
  const valorNumericoEntrada = (valor: string) => {
    const normalizado = valor.includes(',') ? valor.replace(/\./g, '').replace(',', '.') : valor
    return Number(normalizado) || 0
  }
  const totalPixSimulador = somarLancamentosPix(lancamentosPix)
  const idsPixSelecionados = new Set(pixSelecionados)
  const lancamentosPixSelecionados = lancamentosPix.filter((item) => idsPixSelecionados.has(item.id))
  const valorPixSelecionado = somarLancamentosPix(lancamentosPixSelecionados)
  const todosPixSelecionados = lancamentosPix.length > 0 && lancamentosPixSelecionados.length === lancamentosPix.length
  const algumPixSelecionado = lancamentosPixSelecionados.length > 0
  const totalDisponivelSimulador = totalPixSimulador + (['valor_dinheiro', 'valor_conta_corrente', 'valor_salario'] as const)
    .reduce((total, chave) => total + valorNumericoEntrada(valoresEntradaSimulador[chave]), 0)
  const valorNegativoSimulador = valorCartoesSimulador + valorNumericoEntrada(valoresEntradaSimulador.valor_contas)
  const valorPositivoSimulador = totalDisponivelSimulador
  // Destaques em vermelho quando a conta corrente ou o total disponível ficam negativos.
  const contaCorrenteNegativa = valorNumericoEntrada(valoresEntradaSimulador.valor_conta_corrente) < 0
  const valorPositivoNegativo = valorPositivoSimulador < 0
  const valorNecessarioSimulador = valorNegativoSimulador - valorPositivoSimulador
  const valorTransferenciaSelecionado = valorPixSelecionado + fontesSelecionadasSimulador.reduce((total, chave) => {
    if (chave === 'valor_cartoes') return total - valorCartoesSimulador
    const valor = valorNumericoEntrada(valoresEntradaSimulador[chave])
    return total + (chave === 'valor_contas' ? -valor : valor)
  }, 0)
  const haSelecaoTransferencia = fontesSelecionadasSimulador.length > 0 || algumPixSelecionado
  const quantidadeItensTransferencia = fontesSelecionadasSimulador.length + lancamentosPixSelecionados.length
  const podeTransferir = haSelecaoTransferencia && valorTransferenciaSelecionado !== 0
  const camposSimulador = [
    { chave: 'valor_contas' as const, titulo: 'Valor Contas', icone: 'receipt-outline' as const, cor: '#EF4444', fundo: '#FEE2E2' },
    { chave: 'valor_dinheiro' as const, titulo: 'Valor Dinheiro', icone: 'cash-outline' as const, cor: '#16A34A', fundo: '#DCFCE7' },
    { chave: 'valor_pix' as const, titulo: 'Valor PIX', icone: 'flash-outline' as const, cor: '#D97706', fundo: '#FEF3C7' },
    { chave: 'valor_salario' as const, titulo: 'Valor Salário', icone: 'wallet-outline' as const, cor: '#9333EA', fundo: '#F3E8FF' },
    { chave: 'valor_conta_corrente' as const, titulo: 'Valor Conta Corrente', icone: 'business-outline' as const, cor: '#4F46E5', fundo: '#E0E7FF' }
  ]

  const alternarFonteTransferencia = (chave: FonteTransferenciaSimulador) => {
    setFontesSelecionadasSimulador((atuais) => atuais.includes(chave)
      ? atuais.filter((item) => item !== chave)
      : [...atuais, chave])
  }

  // O teclado numérico do celular não tem a tecla "-": este botão inverte o sinal
  // para permitir informar saldo negativo na Conta Corrente.
  const inverterSinalEntrada = (chave: 'valor_conta_corrente') => {
    setValoresEntradaSimulador((atual) => {
      const valor = (atual[chave] || '').trim()
      return { ...atual, [chave]: valor.startsWith('-') ? valor.slice(1) : `-${valor}` }
    })
  }

  const alternarTodosPix = () => {
    setPixSelecionados(todosPixSelecionados ? [] : lancamentosPix.map((item) => item.id))
  }

  const alternarLancamentoPix = (id: string) => {
    setPixSelecionados((atuais) => atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id])
  }

  const descricaoClubePix = novoPixClube ? `${formatarDiaMesNumerico(novoPixData)} - ${novoPixClube}` : ''
  const podeAdicionarPix = !!valorNumericoEntrada(novoPixValor) && (modoPix === 'manual' || (modoPix === 'clube' && !!novoPixClube))

  // Começa em "Nenhum" (box fechado); Clube ou Manual abrem o box correspondente.
  const escolherModoPix = (modo: 'clube' | 'manual' | null) => {
    setModoPix(modo)
    setCalendarioPixAberto(false)
  }

  const adicionarLancamentoPix = () => {
    const valor = valorNumericoEntrada(novoPixValor)
    if (!valor || !podeAdicionarPix) return
    const novo: LancamentoPixSimulador = modoPix === 'clube'
      ? { id: gerarUuidPoker(), descricao: descricaoClubePix, valor, data: novoPixData, clube: novoPixClube }
      : { id: gerarUuidPoker(), descricao: novoPixDescricao.trim(), valor, data: novoPixData, clube: null }
    setLancamentosPix((atuais) => [...atuais, novo])
    setNovoPixDescricao('')
    setNovoPixValor('')
    setCalendarioPixAberto(false)
  }

  const abrirHistoricoPix = async () => {
    setHistoricoPixAberto(true)
    setMesHistoricoPix(null)
    setErroHistoricoPix('')
    setCarregandoHistoricoPix(true)
    try {
      setHistoricoPix(await carregarHistoricoLancamentosPix())
    } catch (erro: any) {
      setHistoricoPix([])
      const mensagem = String(erro?.message || '')
      setErroHistoricoPix(erroTabelaPixAusente(erro)
        ? 'O histórico de PIX ainda não está ativo no banco. Aplique a migration de lançamentos PIX e atualize as permissões (npm run nhost:metadata) para começar a gravar.'
        : mensagem || 'Não foi possível carregar o histórico.')
    } finally {
      setCarregandoHistoricoPix(false)
    }
  }

  const quantidadeHistoricoEncerrado = historicoPix.filter((registro) => registro.status !== 'pendente').length

  const zerarHistoricoPix = async () => {
    if (zerandoHistoricoPix || quantidadeHistoricoEncerrado === 0) return
    const confirmado = await confirmar(
      'Zerar histórico de PIX?',
      `${quantidadeHistoricoEncerrado} lançamento(s) já levados para a conta ou cancelados serão apagados do banco. Os PIX pendentes do simulador continuam. Essa ação não pode ser desfeita.`,
      'Zerar histórico',
      true
    )
    if (!confirmado) return
    setZerandoHistoricoPix(true)
    try {
      await zerarHistoricoLancamentosPix()
      setHistoricoPix((atuais) => atuais.filter((registro) => registro.status === 'pendente'))
      setMesHistoricoPix(null)
      notify('Histórico zerado', 'Os lançamentos PIX encerrados foram apagados.')
    } catch (erro: any) {
      notify('Erro ao zerar histórico', erro?.message || 'Não foi possível apagar o histórico de PIX.')
    } finally {
      setZerandoHistoricoPix(false)
    }
  }

  // Mês do PIX: a data escolhida no lançamento, ou o dia em que foi criado.
  const mesDoRegistroPix = (registro: RegistroHistoricoPix) => (registro.data || dataSPDeInstante(registro.criado_em)).slice(0, 7)
  const mesesHistoricoPix = Array.from(new Set(historicoPix.map(mesDoRegistroPix).filter(Boolean))).sort().reverse()
  const historicoPixFiltrado = mesHistoricoPix ? historicoPix.filter((registro) => mesDoRegistroPix(registro) === mesHistoricoPix) : historicoPix
  const totalHistoricoPixFiltrado = somarLancamentosPix(historicoPixFiltrado.filter((registro) => registro.status !== 'cancelado'))

  const abrirCalendarioPix = () => {
    if (!calendarioPixAberto) setMesCalendarioPix(novoPixData.slice(0, 7))
    setCalendarioPixAberto((aberto) => !aberto)
  }

  const selecionarDataPix = (dia: number) => {
    const [ano, mes] = mesCalendarioPix.split('-')
    setNovoPixData(`${ano}-${mes}-${String(dia).padStart(2, '0')}`)
    setCalendarioPixAberto(false)
  }

  const deslocarMesCalendarioPix = (passo: number) => {
    const [ano, mes] = mesCalendarioPix.split('-').map(Number)
    const novoIndice = ano * 12 + mes - 1 + passo
    setMesCalendarioPix(`${Math.floor(novoIndice / 12)}-${String((novoIndice % 12) + 1).padStart(2, '0')}`)
  }

  const todosCartoesSelecionados = opcoesCartoesSimulador.length > 0 && cartoesSimuladorSelecionados.length === opcoesCartoesSimulador.length
  const alternarTodosCartoesSimulador = () => {
    setSimulador((atual) => ({ ...atual, cartoes_selecionados: todosCartoesSelecionados ? [] : opcoesCartoesSimulador.map((opcao) => opcao.chave) }))
  }

  const removerLancamentoPix = (id: string) => {
    setLancamentosPix((atuais) => atuais.filter((item) => item.id !== id))
    setPixRemovidosIds((atuais) => atuais.includes(id) ? atuais : [...atuais, id])
    setPixSelecionados((atuais) => atuais.filter((item) => item !== id))
  }

  const confirmarTransferenciaContaCorrente = () => {
    if (!haSelecaoTransferencia || valorTransferenciaSelecionado === 0) return
    const saldoAtual = valorNumericoEntrada(valoresEntradaSimulador.valor_conta_corrente)
    const novoSaldo = saldoAtual + valorTransferenciaSelecionado
    const atualizado = { ...valoresEntradaSimulador, valor_conta_corrente: String(novoSaldo).replace('.', ',') }
    fontesSelecionadasSimulador.forEach((chave) => {
      if (chave !== 'valor_cartoes') atualizado[chave] = ''
    })
    setValoresEntradaSimulador(atualizado)
    if (fontesSelecionadasSimulador.includes('valor_cartoes')) {
      setSimulador((atual) => ({ ...atual, valor_cartoes: 0, cartoes_selecionados: [] }))
    }
    // Só os lançamentos PIX marcados saem; os demais continuam no simulador.
    // No banco eles ficam como "transferido" ao salvar o simulador.
    if (algumPixSelecionado) {
      const confirmadoEm = new Date().toISOString()
      setPixTransferidosPendentes((atuais) => [...atuais, ...lancamentosPixSelecionados.map((item) => ({ ...item, transferido_em: confirmadoEm }))])
      setLancamentosPix((atuais) => atuais.filter((item) => !idsPixSelecionados.has(item.id)))
    }
    setFontesSelecionadasSimulador([])
    setPixSelecionados([])
  }

  const alternarCartaoSimulador = (chave: string) => {
    const chavesValidas = new Set(opcoesCartoesSimulador.map((opcao) => opcao.chave))
    setSimulador((atual) => {
      const selecionados = new Set(atual.cartoes_selecionados.filter((item) => chavesValidas.has(item)))
      if (selecionados.has(chave)) selecionados.delete(chave)
      else selecionados.add(chave)
      return { ...atual, cartoes_selecionados: Array.from(selecionados) }
    })
  }

  const salvarDadosSimulador = async () => {
    if (salvandoSimulador || resetandoSimulador) return
    const atualizado: DadosSimuladorCaixa = {
      ...simulador,
      // Só grava cartões ainda disponíveis (não pagos), quando a lista já foi carregada.
      cartoes_selecionados: opcoesCartoesSimulador.length > 0 ? cartoesSimuladorSelecionados.map((opcao) => opcao.chave) : simulador.cartoes_selecionados,
      valor_cartoes: valorCartoesSimulador,
      valor_contas: valorNumericoEntrada(valoresEntradaSimulador.valor_contas),
      valor_dinheiro: valorNumericoEntrada(valoresEntradaSimulador.valor_dinheiro),
      valor_pix: totalPixSimulador,
      valor_conta_corrente: valorNumericoEntrada(valoresEntradaSimulador.valor_conta_corrente),
      valor_salario: valorNumericoEntrada(valoresEntradaSimulador.valor_salario),
      valor_necessario: valorNecessarioSimulador,
      lancamentos_pix: lancamentosPix
    }
    setSalvandoSimulador(true)
    try {
      await salvarSimuladorCaixa(atualizado)
      setSimulador(atualizado)
      // O histórico é um extra: se falhar, o simulador (e a movimentação para a conta) já foi salvo.
      let avisoHistoricoPix = ''
      try {
        await sincronizarLancamentosPix({ pendentes: lancamentosPix, transferidos: pixTransferidosPendentes, removidosIds: pixRemovidosIds })
        setPixTransferidosPendentes([])
        setPixRemovidosIds([])
      } catch (erroPix: any) {
        if (erroTabelaPixAusente(erroPix)) console.warn('Histórico de PIX ainda não ativo no banco:', erroPix?.message)
        else avisoHistoricoPix = ` O histórico de PIX não foi gravado: ${erroPix?.message || 'erro desconhecido'}`
      }
      setValoresAnterioresSimulador({
        valor_contas: String(atualizado.valor_contas || ''),
        valor_dinheiro: String(atualizado.valor_dinheiro || ''),
        valor_conta_corrente: String(atualizado.valor_conta_corrente || ''),
        valor_salario: String(atualizado.valor_salario || '')
      })
      notify('Simulador salvo', `Os dados foram gravados no simulador único.${avisoHistoricoPix}`)
    } catch (erro: any) {
      notify('Erro ao salvar simulador', erro?.message || 'Não foi possível gravar os dados no banco.')
    } finally {
      setSalvandoSimulador(false)
    }
  }

  const resetarDadosSimulador = async () => {
    if (salvandoSimulador || resetandoSimulador) return
    const confirmado = await confirmar(
      'Zerar simulador?',
      'Todos os valores, lançamentos PIX e cartões selecionados serão apagados do simulador.',
      'Zerar',
      true
    )
    if (!confirmado) return
    setResetandoSimulador(true)
    try {
      await salvarSimuladorCaixa(SIMULADOR_INICIAL)
      try {
        // Zerar não apaga o histórico: os PIX pendentes ficam como "cancelado".
        await sincronizarLancamentosPix({ pendentes: [], transferidos: pixTransferidosPendentes, cancelados: lancamentosPix, removidosIds: pixRemovidosIds })
      } catch (erroPix) {
        console.warn('Erro ao gravar PIX cancelados no histórico:', erroPix)
      }
      setPixTransferidosPendentes([])
      setPixRemovidosIds([])
      setSimulador(SIMULADOR_INICIAL)
      setValoresEntradaSimulador(ENTRADAS_SIMULADOR_VAZIAS)
      setValoresAnterioresSimulador(ENTRADAS_SIMULADOR_VAZIAS)
      setFontesSelecionadasSimulador([])
      setLancamentosPix([])
      setPixSelecionados([])
      setNovoPixDescricao('')
      setNovoPixValor('')
      notify('Simulador zerado', 'Todos os valores e cartões selecionados foram removidos do simulador.')
    } catch (erro: any) {
      notify('Erro ao zerar simulador', erro?.message || 'Não foi possível gravar os valores zerados no banco.')
    } finally {
      setResetandoSimulador(false)
    }
  }

  // Tabela de faturas de um mês (no computador, os três meses aparecem um embaixo do outro).
  const renderTabelaMes = (mes: string, itens: CartaoControleItem[]) => <>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleBadge}>
            <Ionicons name="card-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Faturas · {mes}</Text>
          </View>
          {desktop && <View style={styles.headerActions}>
            {mes === OPCOES_MESES_CONTROLE[2].valor && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Copiar cartões de ${OPCOES_MESES_CONTROLE[1].mes}`} disabled={copiandoCartoes} style={[styles.headerActionButton, copiandoCartoes && styles.headerActionDisabled]} onPress={() => void copiarCartoesDoMesAtual()}>
                <Ionicons name="copy-outline" size={19} color={colors.primary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Adicionar cartão em ${mes}`} style={styles.headerActionButton} onPress={() => { ativarMes(mes); abrirModalNovo('vigente', mes) }}>
              <Ionicons name="add" size={23} color={colors.primary} />
            </TouchableOpacity>
          </View>}
        </View>

        <View style={styles.tableCard}>
          <View style={[styles.tableHeaderSky, mes !== OPCOES_MESES_CONTROLE[1].valor && styles.tableHeaderOtherMonth]}>
            <Text style={[styles.colHeader, { flex: 0.78, minWidth: 0 }]}>Cartão</Text>
            <Text style={[styles.colHeader, styles.colCenter, { flex: 1.32, minWidth: 0 }]}>Valor</Text>
            <Text style={[styles.colHeader, styles.colCenter, { flex: 0.72, minWidth: 0 }]}>Fech.</Text>
            <Text style={[styles.colHeader, styles.colCenter, { flex: 0.72, minWidth: 0 }]}>Pgto.</Text>
            <Text style={[styles.colHeader, styles.colCenter, { flex: 0.68, minWidth: 0 }]}>Status</Text>
            <Text style={[styles.colHeader, styles.colCenter, { flex: 0.5, minWidth: 0 }]}>Sit.</Text>
          </View>

          {itens.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.tableRow}
              onPress={() => { ativarMes(mes); abrirModalEditar(item) }}
            >
              <Text numberOfLines={1} style={[styles.cellTextBold, { flex: 0.78, minWidth: 0, fontSize: 10 }]}>{item.cartao_nome}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.cellText, styles.colRight, { flex: 1.32, minWidth: 0, fontSize: 11 }]}>{item.valor > 0 ? formatarMoedaSemCentavos(item.valor) : '-'}</Text>
              <Text style={[styles.cellMuted, styles.colCenter, { flex: 0.72, minWidth: 0, fontStyle: item.fechamento_estimado ? 'italic' : 'normal' }]}>
                {item.fechamento ? <>{formatarDiaMesControle(item.fechamento)}{item.fechamento_estimado && <Text style={styles.estimatedAsterisk}>*</Text>}</> : '-'}
              </Text>
              <Text numberOfLines={1} style={[styles.cellMuted, styles.colCenter, { flex: 0.72, minWidth: 0 }]}>{item.pagamento ? formatarDiaMesControle(item.pagamento) : '-'}</Text>
              <View style={[styles.statusCell, { flex: 0.68 }]}><Text accessibilityLabel={`Status: ${item.status === 'fechado' ? 'Fechado' : 'Aberto'}`} style={[styles.statusBadge, item.status === 'fechado' ? styles.statusClosed : styles.statusOpen]}>{item.status === 'fechado' ? 'F' : 'A'}</Text></View>
              <View style={[styles.statusCell, { flex: 0.5 }]}>
                <Text
                  accessibilityLabel={`Situação: ${item.situacao_pagamento === 'pago' ? 'Pago' : item.situacao_pagamento === 'vencida' ? 'Vencida' : 'Não pago'}`}
                  style={[styles.situacaoBadge, item.situacao_pagamento === 'pago' ? styles.situacaoBadgePago : item.situacao_pagamento === 'vencida' ? styles.situacaoBadgeVencida : styles.situacaoBadgeNaoPago]}
                >{item.situacao_pagamento === 'pago' ? 'P' : item.situacao_pagamento === 'vencida' ? 'V' : 'NP'}</Text>
              </View>
            </TouchableOpacity>
          ))}

          {itens.length === 0 && (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Nenhum cartão cadastrado para {mes}.</Text>
            </View>
          )}
          <View style={styles.totalPagarRow}>
            <Text style={styles.totalPagarLabel}>
              Total a pagar
              {totalPagoDoMes(itens) > 0 && (
                <Text style={styles.totalPagoInfo}>{` (pago: ${formatarMoedaSemCentavos(totalPagoDoMes(itens))})`}</Text>
              )}
            </Text>
            <Text style={styles.totalPagarValor}>{formatarMoedaSemCentavos(totalDoMes(itens))}</Text>
          </View>
        </View>
  </>

  return (
    <View style={styles.container}>
      <ScrollView
        /* No celular a barra de abas flutua sobre o conteúdo (altura 62 + 8 de margem). */
        contentContainerStyle={[styles.scrollContent, !desktop && { paddingBottom: 62 + 8 + insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); carregar(mesAtual) }} />}
      >
        {/* Cabeçalho */}
        <View style={styles.header}>
          <View style={styles.headerInfo}>
            <Text style={styles.title}>Cartões</Text>
            <Text style={styles.subtitle}>Controle de faturas{desktop ? '' : ` · ${mesAtual}`}</Text>
          </View>
          {!desktop && <View style={styles.headerActions}>
            {mesAtual === OPCOES_MESES_CONTROLE[2].valor && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Copiar cartões de ${OPCOES_MESES_CONTROLE[1].mes}`}
                accessibilityHint="Copia para este mês os cartões do mês anterior."
                disabled={copiandoCartoes}
                style={[styles.headerActionButton, copiandoCartoes && styles.headerActionDisabled]}
                onPress={() => void copiarCartoesDoMesAtual()}
              >
                <Ionicons name="copy-outline" size={19} color={colors.primary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Adicionar cartão"
              style={styles.headerActionButton}
              onPress={() => abrirModalNovo('vigente')}
            >
              <Ionicons name="add" size={23} color={colors.primary} />
            </TouchableOpacity>
          </View>}
        </View>

        {/* Seletor de mêsFechamento */}
        {!desktop && <View style={styles.mesSelectorRow}>
          <Text style={styles.mesSelectorLabel}>Período</Text>
          <View style={styles.monthChoiceRow}>
            {mesesDisponiveis.map((m) => (
              <TouchableOpacity
                key={m.valor}
                style={[styles.mesChip, mesAtual === m.valor && styles.mesChipActive]}
                onPress={() => mudarMes(m.valor)}
              >
                <Text style={[styles.mesChipText, mesAtual === m.valor && styles.mesChipTextActive]}>{m.titulo}</Text>
                <Text style={[styles.monthChoiceMonth, mesAtual === m.valor && styles.mesChipTextActive]}>{m.mes}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>}

        {/* No computador: faturas à esquerda, simulador de contas à direita. */}
        <View style={desktop ? styles.desktopColunas : undefined}>
        <View style={desktop ? styles.desktopColunaPrincipal : undefined}>
        {desktop
          ? OPCOES_MESES_CONTROLE.map((m) => <View key={m.valor} style={styles.desktopBlocoMes}>{renderTabelaMes(m.valor, m.valor === mesAtual ? itensDoMes : ordenarItens(itensPorMes[m.valor] || []))}</View>)
          : renderTabelaMes(mesAtual, itensDoMes)}

        <View style={styles.legendCard}>
          <View style={styles.legendBubblesRow}>
            <View style={[styles.legendBubble, styles.legendStatusBubble]}>
              <Text style={styles.legendSectionTitle}>Status</Text>
              <View style={styles.legendItemsInline}>
              <View style={styles.legendItem}><Text style={[styles.statusBadge, styles.statusOpen]}>A</Text><Text style={styles.legendDescription}>Aberto</Text></View>
              <View style={styles.legendItem}><Text style={[styles.statusBadge, styles.statusClosed]}>F</Text><Text style={styles.legendDescription}>Fechado</Text></View>
              </View>
            </View>
            <View style={[styles.legendBubble, styles.legendPaymentBubble]}>
              <Text style={styles.legendSectionTitle}>Pagamento</Text>
              <View style={styles.legendItemsInline}>
                <View style={styles.legendItem}><Text style={[styles.situacaoBadge, styles.situacaoBadgePago]}>P</Text><Text style={styles.legendDescription}>Pago</Text></View>
                <View style={styles.legendItem}><Text style={[styles.situacaoBadge, styles.situacaoBadgeNaoPago]}>NP</Text><Text style={styles.legendDescription}>Não pago</Text></View>
                <View style={styles.legendItem}><Text style={[styles.situacaoBadge, styles.situacaoBadgeVencida]}>V</Text><Text style={styles.legendDescription}>Vencida</Text></View>
              </View>
            </View>
          </View>
        </View>

        </View>
        {/* Linha divisória entre as faturas e o simulador: vertical no computador, horizontal no celular. */}
        {desktop && <View style={styles.desktopDivisor} />}
        {!desktop && <View style={styles.mobileDivisor} />}
        <View style={desktop ? styles.desktopColunaLateral : undefined}>
        <View style={[styles.sectionHeaderRow, desktop && styles.desktopTituloSimulador]}>
          <View style={styles.sectionTitleBadge}>
            <Ionicons name="calculator-outline" size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>Simulador</Text>
          </View>
        </View>
        <View style={[styles.simulatorCard, { marginTop: 0 }]}>
          <View style={styles.simulatorHeader}>
            <Text style={styles.simulatorHeaderTitle}>Contas</Text>
            <Text style={styles.simulatorHeaderTitle}>Valor</Text>
          </View>

          {/* Linha expansível: o painel aberto fica preso à linha, e a divisória vem depois dele. */}
          <View style={[styles.simulatorExpandGroup, seletorCartoesAberto && styles.simulatorExpandGroupOpen]}>
          <View style={[styles.simulatorRow, styles.simulatorRowNoDivider]}>
            <View style={styles.simulatorLabelGroup}>
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityLabel="Selecionar valor dos cartões para baixar da conta corrente"
                accessibilityState={{ checked: fontesSelecionadasSimulador.includes('valor_cartoes') }}
                onPress={() => alternarFonteTransferencia('valor_cartoes')}
              >
                <Ionicons name={fontesSelecionadasSimulador.includes('valor_cartoes') ? 'checkbox' : 'square-outline'} size={18} color={fontesSelecionadasSimulador.includes('valor_cartoes') ? colors.primary : colors.muted} />
              </TouchableOpacity>
              <View style={[styles.simulatorIconCircle, { backgroundColor: '#E0F2FE' }]}><Ionicons name="card" size={16} color="#0284C7" /></View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Selecionar cartões dos três meses"
                accessibilityState={{ expanded: seletorCartoesAberto }}
                style={styles.simulatorExpandTrigger}
                onPress={() => setSeletorCartoesAberto((aberto) => !aberto)}
              >
                <View style={styles.simulatorExpandLabelRow}>
                  <Text style={styles.simulatorRowLabel}>Valor Cartões</Text>
                  <Ionicons name={seletorCartoesAberto ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
                </View>
                <Text numberOfLines={1} style={styles.simulatorExpandCount}>
                  {cartoesSimuladorSelecionados.length > 0 ? `${cartoesSimuladorSelecionados.length} selecionado(s)` : 'toque para escolher'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.simulatorComputedValue}>{valorCartoesSimulador > 0 ? formatarMoedaSimulador(valorCartoesSimulador) : '-'}</Text>
          </View>

          {seletorCartoesAberto && <View style={[styles.simulatorExpandPanel, styles.simulatorExpandPanelCards, !desktop && styles.simulatorExpandPanelMobile, { borderLeftColor: '#0284C7' }]}>
            {opcoesCartoesSimulador.length === 0 ? <Text style={styles.simulatorNoCards}>Nenhuma fatura em aberto nos três meses.</Text> : <>
              <View style={styles.simulatorCardListHeader}>
                <Text style={styles.simulatorCardListCount}>{cartoesSimuladorSelecionados.length}/{opcoesCartoesSimulador.length} em aberto</Text>
                <TouchableOpacity accessibilityRole="button" hitSlop={8} onPress={alternarTodosCartoesSimulador}>
                  <Text style={styles.simulatorCardListAction}>{todosCartoesSelecionados ? 'Limpar' : 'Selecionar todos'}</Text>
                </TouchableOpacity>
              </View>
              <ScrollView nestedScrollEnabled style={styles.simulatorCardListScroll} contentContainerStyle={styles.simulatorCardList}>
                {(() => {
                  const mesesComCartoes = OPCOES_MESES_CONTROLE.filter((opcaoMes) => opcoesCartoesSimulador.some((opcao) => opcao.mes === opcaoMes.valor))
                  const variosMeses = mesesComCartoes.length > 1
                  return mesesComCartoes.map((opcaoMes) => <View key={opcaoMes.valor}>
                    {variosMeses && <Text style={styles.simulatorCardListMonth}>{opcaoMes.titulo} · {opcaoMes.mes}</Text>}
                    {opcoesCartoesSimulador.filter((opcao) => opcao.mes === opcaoMes.valor).map((opcao) => {
                      const selecionado = chavesCartoesSelecionados.has(opcao.chave)
                      const tipo = opcao.item.tabela_tipo === 'vigente' ? 'Vigente' : 'Detalhado MA'
                      return <TouchableOpacity
                        key={opcao.chave}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`${opcao.item.cartao_nome}, ${tipo}, ${opcaoMes.mes}, ${formatarMoedaSimulador(Number(opcao.item.valor) || 0)}`}
                        accessibilityState={{ checked: selecionado }}
                        onPress={() => alternarCartaoSimulador(opcao.chave)}
                        style={[styles.simulatorCardRow, selecionado && styles.simulatorCardRowSelected]}
                      >
                        <Ionicons name={selecionado ? 'checkbox' : 'square-outline'} size={15} color={selecionado ? colors.primary : colors.muted} />
                        <Text numberOfLines={1} style={[styles.simulatorCardRowName, selecionado && styles.simulatorCardOptionNameSelected]}>{opcao.item.cartao_nome}</Text>
                        <Text style={styles.simulatorCardRowTag}>{abreviarMesControle(opcaoMes.valor)}</Text>
                        <Text style={styles.simulatorCardRowValue}>{formatarMoedaSimulador(Number(opcao.item.valor) || 0)}</Text>
                      </TouchableOpacity>
                    })}
                  </View>)
                })()}
              </ScrollView>
            </>}
          </View>}
          </View>

          {camposSimulador.map((campo) => campo.chave === 'valor_pix' ? (
            <View key={campo.chave} style={[styles.simulatorExpandGroup, listaPixAberta && styles.simulatorExpandGroupOpen]}>
              <View style={[styles.simulatorRow, styles.simulatorRowNoDivider]}>
                <View style={styles.simulatorLabelGroup}>
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Selecionar todos os lançamentos de ${campo.titulo} para atualizar conta corrente`}
                    accessibilityState={{ checked: todosPixSelecionados ? true : algumPixSelecionado ? 'mixed' : false, disabled: lancamentosPix.length === 0 }}
                    disabled={lancamentosPix.length === 0}
                    onPress={alternarTodosPix}
                  >
                    <Ionicons
                      name={todosPixSelecionados ? 'checkbox' : algumPixSelecionado ? 'remove-circle-outline' : 'square-outline'}
                      size={18}
                      color={algumPixSelecionado ? colors.primary : lancamentosPix.length === 0 ? '#D5DAE1' : colors.muted}
                    />
                  </TouchableOpacity>
                  <View style={[styles.simulatorIconCircle, { backgroundColor: campo.fundo }]}><Ionicons name={campo.icone} size={16} color={campo.cor} /></View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Mostrar lançamentos PIX"
                    accessibilityState={{ expanded: listaPixAberta }}
                    style={styles.simulatorExpandTrigger}
                    onPress={() => setListaPixAberta((aberta) => !aberta)}
                  >
                    <View style={styles.simulatorExpandLabelRow}>
                      <Text style={styles.simulatorRowLabel}>{campo.titulo}</Text>
                      <Ionicons name={listaPixAberta ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
                    </View>
                    <Text numberOfLines={1} style={styles.simulatorExpandCount}>
                      {lancamentosPix.length > 0 ? `${lancamentosPix.length} lançamento(s)` : 'toque para adicionar'}
                    </Text>
                  </TouchableOpacity>
                  {/* No computador fica sempre na linha; no celular aparece dentro da lista aberta. */}
                  {desktop && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver histórico de lançamentos PIX" hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} style={styles.simulatorPixHistoryButton} onPress={() => void abrirHistoricoPix()}>
                    <Ionicons name="time-outline" size={14} color={colors.primary} />
                    <Text style={styles.simulatorPixHistoryButtonText}>Histórico</Text>
                  </TouchableOpacity>}
                </View>
                <View style={styles.simulatorInputCurrencyWrap} accessibilityLabel={`${campo.titulo}: ${formatarMoedaSimulador(totalPixSimulador)}`}>
                  <Text style={styles.simulatorInputCurrency}>R$</Text>
                  <Text numberOfLines={1} style={[styles.simulatorValueInput, styles.simulatorPixTotal]}>{formatarMoedaSimulador(totalPixSimulador).replace('R$', '').trim()}</Text>
                  <View style={styles.simulatorEraseButton} />
                </View>
              </View>
              {listaPixAberta && <View style={[styles.simulatorExpandPanel, styles.simulatorExpandPanelPix, !desktop && styles.simulatorExpandPanelMobile, { borderLeftColor: '#D97706' }]}>
                {!desktop && <View style={styles.simulatorPixPanelHeader}>
                  <Text style={styles.simulatorPixFormTitle}>Pendentes</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver histórico de lançamentos PIX" style={styles.simulatorPixHistoryButton} onPress={() => void abrirHistoricoPix()}>
                    <Ionicons name="time-outline" size={14} color={colors.primary} />
                    <Text style={styles.simulatorPixHistoryButtonText}>Histórico</Text>
                  </TouchableOpacity>
                </View>}
                {lancamentosPix.map((lancamento) => {
                  const marcado = idsPixSelecionados.has(lancamento.id)
                  return (
                    <View key={lancamento.id} style={styles.simulatorPixItem}>
                      <TouchableOpacity
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Selecionar PIX ${lancamento.descricao || 'sem descrição'} para atualizar conta corrente`}
                        accessibilityState={{ checked: marcado }}
                        style={styles.simulatorPixItemMain}
                        onPress={() => alternarLancamentoPix(lancamento.id)}
                      >
                        <Ionicons name={marcado ? 'checkbox' : 'square-outline'} size={16} color={marcado ? colors.primary : colors.muted} />
                        <Text numberOfLines={1} style={[styles.simulatorPixItemDesc, !lancamento.descricao && styles.simulatorPixItemDescVazia]}>{lancamento.descricao || 'Sem descrição'}</Text>
                        <Text style={styles.simulatorPixItemValue}>{formatarMoedaSimulador(lancamento.valor)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Remover PIX ${lancamento.descricao || 'sem descrição'}`}
                        hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
                        style={styles.simulatorPixTrashButton}
                        onPress={() => removerLancamentoPix(lancamento.id)}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  )
                })}
                <View style={styles.simulatorPixFormTop}>
                  <Text style={styles.simulatorPixFormTitle}>Novo PIX</Text>
                  <View style={styles.simulatorPixModeSwitch}>
                    {([[null, 'Nenhum'], ['clube', 'Clube'], ['manual', 'Manual']] as const).map(([valor, rotulo]) => (
                      <TouchableOpacity
                        key={valor || 'nenhum'}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: modoPix === valor }}
                        accessibilityLabel={`Novo PIX: ${rotulo}`}
                        style={[styles.simulatorPixModeOption, modoPix === valor && styles.simulatorPixModeOptionActive]}
                        onPress={() => escolherModoPix(valor)}
                      >
                        <Text style={[styles.simulatorPixModeText, modoPix === valor && styles.simulatorPixModeTextActive]}>{rotulo}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                {!modoPix && <Text style={styles.simulatorPixModeHint}>Escolha Clube ou Manual para lançar um novo PIX.</Text>}
                {modoPix && <View style={[styles.simulatorPixFormBox, modoPix === 'clube' ? styles.simulatorPixFormBoxClube : styles.simulatorPixFormBoxManual]}>
                  <View style={styles.simulatorPixFormBoxHeader}>
                    <View style={styles.simulatorPixFormBoxTitleRow}>
                      <Ionicons name={modoPix === 'clube' ? 'business-outline' : 'create-outline'} size={14} color={colors.primary} />
                      <Text style={styles.simulatorPixFormBoxTitle}>{modoPix === 'clube' ? 'Lançamento por clube' : 'Lançamento manual'}</Text>
                    </View>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Data do novo PIX: ${formatarDataControle(novoPixData)}`}
                      accessibilityState={{ expanded: calendarioPixAberto }}
                      style={[styles.simulatorPixDateChip, calendarioPixAberto && styles.simulatorPixDateChipActive]}
                      onPress={abrirCalendarioPix}
                    >
                      <Ionicons name="calendar-outline" size={14} color={colors.primary} />
                      <Text style={styles.simulatorPixDateText}>{formatarDiaMesNumerico(novoPixData)}</Text>
                    </TouchableOpacity>
                  </View>
                  {calendarioPixAberto && <View style={[styles.calendarPanel, styles.simulatorPixCalendar]}>
                    <View style={styles.calendarHeader}>
                      <TouchableOpacity accessibilityLabel="Mês anterior" style={styles.calendarNavButton} onPress={() => deslocarMesCalendarioPix(-1)}><Ionicons name="chevron-back" size={18} color={colors.primary} /></TouchableOpacity>
                      <Text style={styles.calendarMonthTitle}>{NOMES_MESES_CONTROLE[Number(mesCalendarioPix.slice(5, 7)) - 1]} {mesCalendarioPix.slice(0, 4)}</Text>
                      <TouchableOpacity accessibilityLabel="Próximo mês" style={styles.calendarNavButton} onPress={() => deslocarMesCalendarioPix(1)}><Ionicons name="chevron-forward" size={18} color={colors.primary} /></TouchableOpacity>
                    </View>
                    <View style={styles.calendarGrid}>
                      {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((dia, indice) => <Text key={`pix-semana-${indice}`} style={styles.calendarWeekday}>{dia}</Text>)}
                      {diasCalendarioPix.map((dia, indice) => {
                        if (!dia) return <View key={`pix-vazio-${indice}`} style={styles.calendarDayEmpty} />
                        const [ano, mes] = mesCalendarioPix.split('-')
                        const data = `${ano}-${mes}-${String(dia).padStart(2, '0')}`
                        const selecionado = novoPixData === data
                        return <TouchableOpacity key={`pix-${data}`} accessibilityRole="button" accessibilityState={{ selected: selecionado }} style={[styles.calendarDayButton, selecionado && styles.calendarDayButtonSelected]} onPress={() => selecionarDataPix(dia)}><Text style={[styles.calendarDayText, selecionado && styles.calendarDayTextSelected]}>{dia}</Text></TouchableOpacity>
                      })}
                    </View>
                    <View style={styles.calendarFooter}>
                      <TouchableOpacity onPress={() => { const hoje = hojeControleSP(); setNovoPixData(hoje); setMesCalendarioPix(hoje.slice(0, 7)); setCalendarioPixAberto(false) }}><Text style={styles.calendarTodayText}>Selecionar hoje</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => setCalendarioPixAberto(false)}><Text style={styles.calendarCloseText}>Fechar calendário</Text></TouchableOpacity>
                    </View>
                  </View>}
                  {modoPix === 'clube' && <Text style={styles.simulatorPixFieldLabel}>Clube</Text>}
                  {modoPix === 'clube' && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.simulatorPixClubList}>
                      {clubesPix.length === 0 && <Text style={styles.simulatorPixClubEmpty}>Nenhum clube cadastrado. Use o modo Manual.</Text>}
                      {clubesPix.map((clube) => {
                        const ativo = novoPixClube === clube.nome
                        return (
                          <TouchableOpacity
                            key={clube.id || clube.nome}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: ativo }}
                            accessibilityLabel={`Clube ${clube.nome}`}
                            style={[styles.simulatorPixClubChip, ativo && { backgroundColor: clube.cor || colors.primary, borderColor: clube.cor || colors.primary }]}
                            onPress={() => setNovoPixClube(ativo ? null : clube.nome)}
                          >
                            {!ativo && <View style={[styles.simulatorPixClubDot, { backgroundColor: clube.cor || '#475569' }]} />}
                            <Text style={[styles.simulatorPixClubText, ativo && styles.simulatorPixClubTextActive]}>{clube.nome}</Text>
                          </TouchableOpacity>
                        )
                      })}
                    </ScrollView>
                  )}
                  <Text style={styles.simulatorPixFieldLabel}>{modoPix === 'clube' ? 'Descrição gerada e valor' : 'Descrição e valor'}</Text>
                  <View style={styles.simulatorPixAddRow}>
                    {modoPix === 'clube' ? (
                      <View accessibilityLabel="Descrição do novo PIX" style={[styles.simulatorPixAddInput, styles.simulatorPixAddDesc, styles.simulatorPixAddPreview]}>
                        <Text numberOfLines={1} style={[styles.simulatorPixPreviewText, !novoPixClube && styles.simulatorPixItemDescVazia]}>{descricaoClubePix || 'Escolha um clube'}</Text>
                      </View>
                    ) : (
                      <TextInput
                        accessibilityLabel="Descrição do novo PIX"
                        style={[styles.simulatorPixAddInput, styles.simulatorPixAddDesc]}
                        placeholder="Descrição"
                        placeholderTextColor="#B8C0CC"
                        value={novoPixDescricao}
                        onChangeText={setNovoPixDescricao}
                        returnKeyType="next"
                      />
                    )}
                    <TextInput
                      accessibilityLabel="Valor do novo PIX"
                      style={[styles.simulatorPixAddInput, styles.simulatorPixAddValor]}
                      keyboardType="decimal-pad"
                      placeholder="0,00"
                      placeholderTextColor="#B8C0CC"
                      value={novoPixValor}
                      onChangeText={setNovoPixValor}
                      onSubmitEditing={adicionarLancamentoPix}
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Adicionar PIX"
                      disabled={!podeAdicionarPix}
                      style={[styles.simulatorEraseButton, !podeAdicionarPix && styles.simulatorEraseButtonDisabled]}
                      onPress={adicionarLancamentoPix}
                    >
                      <Ionicons name="add-circle" size={24} color={podeAdicionarPix ? colors.primary : '#D5DAE1'} />
                    </TouchableOpacity>
                  </View>
                </View>}
              </View>}
            </View>
          ) : (
            <View key={campo.chave}>
              <View style={styles.simulatorRow}>
                <View style={styles.simulatorLabelGroup}>
                  {campo.chave !== 'valor_conta_corrente' && (
                    <TouchableOpacity
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Selecionar ${campo.titulo} para atualizar conta corrente`}
                      accessibilityState={{ checked: fontesSelecionadasSimulador.includes(campo.chave) }}
                      onPress={() => alternarFonteTransferencia(campo.chave)}
                    >
                      <Ionicons name={fontesSelecionadasSimulador.includes(campo.chave) ? 'checkbox' : 'square-outline'} size={18} color={fontesSelecionadasSimulador.includes(campo.chave) ? colors.primary : colors.muted} />
                    </TouchableOpacity>
                  )}
                  <View style={[styles.simulatorIconCircle, { backgroundColor: campo.fundo }]}><Ionicons name={campo.icone} size={16} color={campo.cor} /></View>
                  <Text style={styles.simulatorRowLabel}>{campo.titulo}</Text>
                </View>
                <View style={[styles.simulatorInputCurrencyWrap, campo.chave === 'valor_conta_corrente' && contaCorrenteNegativa && styles.simulatorInputNegativo]}>
                  {campo.chave === 'valor_conta_corrente' && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Inverter sinal da Conta Corrente (positivo/negativo)"
                      style={styles.simulatorEraseButton}
                      onPress={() => inverterSinalEntrada('valor_conta_corrente')}
                    >
                      <Ionicons name="remove-circle-outline" size={18} color={(valoresEntradaSimulador.valor_conta_corrente || '').trim().startsWith('-') ? colors.expense : colors.muted} />
                    </TouchableOpacity>
                  )}
                  <Text style={styles.simulatorInputCurrency}>R$</Text>
                  <TextInput
                    accessibilityLabel={campo.titulo}
                    style={[styles.simulatorValueInput, campo.chave === 'valor_conta_corrente' && contaCorrenteNegativa && styles.simulatorValueInputNegativo]}
                    keyboardType="decimal-pad"
                    placeholder={valoresAnterioresSimulador[campo.chave] ? formatarMoedaSimulador(Number(valoresAnterioresSimulador[campo.chave])).replace('R$', '').trim() : '0,00'}
                    placeholderTextColor="#B8C0CC"
                    value={valoresEntradaSimulador[campo.chave]}
                    onChangeText={(valor) => setValoresEntradaSimulador((atual) => ({ ...atual, [campo.chave]: valor }))}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Apagar ${campo.titulo}`}
                    disabled={!valoresEntradaSimulador[campo.chave]}
                    style={[styles.simulatorEraseButton, !valoresEntradaSimulador[campo.chave] && styles.simulatorEraseButtonDisabled]}
                    onPress={() => setValoresEntradaSimulador((atual) => ({ ...atual, [campo.chave]: '' }))}
                  >
                    <Ionicons name="backspace-outline" size={18} color={valoresEntradaSimulador[campo.chave] ? colors.muted : '#D5DAE1'} />
                  </TouchableOpacity>
                </View>
              </View>
              {campo.chave === 'valor_contas' && <View style={styles.simulatorNegativeSubtotalRow}>
                <Text style={styles.simulatorNegativeSubtotalLabel}>Valor Negativo</Text>
                <Text style={styles.simulatorNegativeSubtotalValue}>{formatarMoedaSimulador(valorNegativoSimulador)}</Text>
              </View>}
              {campo.chave === 'valor_conta_corrente' && <View style={[styles.simulatorPositiveSubtotalRow, valorPositivoNegativo && styles.simulatorPositiveSubtotalRowNegativo]}>
                <View style={styles.simulatorSubtotalLabelGroup}>
                  {valorPositivoNegativo && <Ionicons name="warning" size={15} color="#B91C1C" />}
                  <Text style={[styles.simulatorPositiveSubtotalLabel, valorPositivoNegativo && styles.simulatorSubtotalTextoNegativo]}>
                    {valorPositivoNegativo ? 'Valor Positivo (negativo)' : 'Valor Positivo'}
                  </Text>
                </View>
                <Text style={[styles.simulatorPositiveSubtotalValue, valorPositivoNegativo && styles.simulatorSubtotalTextoNegativo]}>{formatarMoedaSimulador(valorPositivoSimulador)}</Text>
              </View>}
            </View>
          ))}

          {/* Rodapé de transferência: resume o que está marcado acima e aplica na Conta Corrente. */}
          <View style={styles.simulatorTransferFooter}>
            <View style={styles.simulatorTransferSummary}>
              <Text style={styles.simulatorTransferTitle}>Transferir para Conta Corrente</Text>
              {haSelecaoTransferencia ? (
                <Text style={styles.simulatorTransferMeta}>
                  <Text style={{ color: valorTransferenciaSelecionado > 0 ? colors.income : valorTransferenciaSelecionado < 0 ? colors.expense : colors.muted, fontWeight: '800' }}>
                    {valorTransferenciaSelecionado > 0 ? '+ ' : valorTransferenciaSelecionado < 0 ? '− ' : ''}{formatarMoedaSimulador(Math.abs(valorTransferenciaSelecionado))}
                  </Text>
                  {` · ${quantidadeItensTransferencia} ${quantidadeItensTransferencia === 1 ? 'item' : 'itens'}`}
                </Text>
              ) : (
                <Text style={styles.simulatorTransferMeta}>Marque os itens acima</Text>
              )}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Transferir ${formatarMoedaSimulador(Math.abs(valorTransferenciaSelecionado))} para conta corrente`}
              accessibilityState={{ disabled: !podeTransferir }}
              disabled={!podeTransferir}
              style={[styles.simulatorTransferButton, styles.simulatorTransferButtonFooter, !podeTransferir && styles.simulatorTransferButtonDisabled]}
              onPress={confirmarTransferenciaContaCorrente}
            >
              <Ionicons name="swap-horizontal-outline" size={17} color="#FFFFFF" />
              <Text style={styles.simulatorTransferButtonText}>Transferir</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.simulatorNecessaryRow}>
            <View style={styles.simulatorLabelGroup}>
              <Ionicons name="alert-circle" size={20} color="#FFFFFF" />
              <Text style={styles.simulatorNecessaryLabel}>Valor Necessário</Text>
            </View>
            <Text style={styles.simulatorNecessaryValue}>{formatarMoedaSimulador(valorNecessarioSimulador)}</Text>
          </View>

          <View style={styles.simulatorActions}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={salvandoSimulador || resetandoSimulador}
              style={[styles.simulatorSaveButton, (salvandoSimulador || resetandoSimulador) && styles.simulatorActionDisabled]}
              onPress={() => void salvarDadosSimulador()}
            >
              <Ionicons name="save-outline" size={17} color="#FFFFFF" />
              <Text style={styles.simulatorSaveButtonText}>{salvandoSimulador ? 'Salvando…' : 'Salvar simulador'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Zerar todos os valores e cartões selecionados do simulador"
              disabled={salvandoSimulador || resetandoSimulador}
              style={[styles.simulatorResetButton, (salvandoSimulador || resetandoSimulador) && styles.simulatorActionDisabled]}
              onPress={() => void resetarDadosSimulador()}
            >
              <Ionicons name="trash-outline" size={17} color="#DC2626" />
              <Text style={styles.simulatorResetButtonText}>{resetandoSimulador ? 'Zerando…' : 'Zerar simulador'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        </View>
        </View>

      </ScrollView>

      {/* Modal Adicionar / Editar */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitulo}>
                {itemEditando ? 'Editar Cartão' : 'Novo Cartão no Controle'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Cartão</Text>
              <TextInput
                style={styles.input}
                placeholder="Nome do cartão"
                value={formNome}
                onChangeText={setFormNome}
              />

              <Text style={styles.inputLabel}>Valor</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                keyboardType="numeric"
                value={formValor}
                onChangeText={setFormValor}
              />

              <View style={styles.datasRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Fechamento</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Selecionar data de fechamento" style={styles.dateInput} onPress={() => abrirCalendario('fechamento')}>
                    <Text style={[styles.dateInputText, !formFechamento && { color: colors.muted }]}>{formFechamento ? formatarDataControle(formFechamento) : 'Selecionar data'}</Text>
                    <Ionicons name="calendar-outline" size={17} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: formFechamentoEstimado }} style={styles.estimatedCheckbox} onPress={() => setFormFechamentoEstimado((marcado) => !marcado)}>
                    <Ionicons name={formFechamentoEstimado ? 'checkbox' : 'square-outline'} size={17} color={formFechamentoEstimado ? colors.primary : colors.muted} />
                    <Text style={styles.estimatedCheckboxText}>Data estimada</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Pagamento</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Selecionar data de pagamento" style={styles.dateInput} onPress={() => abrirCalendario('pagamento')}>
                    <Text style={[styles.dateInputText, !formPagamento && { color: colors.muted }]}>{formPagamento ? formatarDataControle(formPagamento) : 'Selecionar data'}</Text>
                    <Ionicons name="calendar-outline" size={17} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              </View>

              {campoCalendario && <View style={styles.calendarPanel}>
                <View style={styles.calendarHeader}>
                  <TouchableOpacity accessibilityLabel="Mês anterior" style={styles.calendarNavButton} onPress={() => deslocarMesCalendario(-1)}><Ionicons name="chevron-back" size={18} color={colors.primary} /></TouchableOpacity>
                  <Text style={styles.calendarMonthTitle}>{NOMES_MESES_CONTROLE[Number(mesCalendario.slice(5, 7)) - 1]} {mesCalendario.slice(0, 4)}</Text>
                  <TouchableOpacity accessibilityLabel="Próximo mês" style={styles.calendarNavButton} onPress={() => deslocarMesCalendario(1)}><Ionicons name="chevron-forward" size={18} color={colors.primary} /></TouchableOpacity>
                </View>
                <View style={styles.calendarGrid}>
                  {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((dia, indice) => <Text key={`semana-${indice}`} style={styles.calendarWeekday}>{dia}</Text>)}
                  {diasCalendario.map((dia, indice) => {
                    if (!dia) return <View key={`vazio-${indice}`} style={styles.calendarDayEmpty} />
                    const [ano, mes] = mesCalendario.split('-')
                    const data = `${ano}-${mes}-${String(dia).padStart(2, '0')}`
                    const campoValor = campoCalendario === 'fechamento' ? formFechamento : formPagamento
                    const selecionado = dataLegadaParaISO(campoValor, mesReferenciaParaChave(mesAtual)) === data
                    return <TouchableOpacity key={data} accessibilityRole="button" accessibilityState={{ selected: selecionado }} style={[styles.calendarDayButton, selecionado && styles.calendarDayButtonSelected]} onPress={() => selecionarData(dia)}><Text style={[styles.calendarDayText, selecionado && styles.calendarDayTextSelected]}>{dia}</Text></TouchableOpacity>
                  })}
                </View>
                <View style={styles.calendarFooter}>
                  <TouchableOpacity onPress={() => { const hoje = hojeControleSP(); setMesCalendario(hoje.slice(0, 7)); if (campoCalendario === 'fechamento') setFormFechamento(hoje); if (campoCalendario === 'pagamento') setFormPagamento(hoje); setCampoCalendario(null) }}><Text style={styles.calendarTodayText}>Selecionar hoje</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => setCampoCalendario(null)}><Text style={styles.calendarCloseText}>Fechar calendário</Text></TouchableOpacity>
                </View>
              </View>}

              <View style={styles.statusFormGroup}>
                <Text style={styles.inputLabel}>Situação</Text>
                <View style={styles.statusChoices}>
                  {([['pago', 'Pago', styles.situacaoPagoAtiva], ['nao_pago', 'Não Pago', styles.situacaoNaoPagoAtiva], ['vencida', 'Vencida', styles.situacaoVencidaAtiva]] as const).map(([valor, rotulo, estiloAtivo]) => (
                    <TouchableOpacity key={valor} accessibilityRole="radio" accessibilityState={{ checked: formSituacaoPagamento === valor }} style={[styles.statusChoice, formSituacaoPagamento === valor && estiloAtivo]} onPress={() => setFormSituacaoPagamento(valor)}>
                      <Text style={[styles.statusChoiceText, formSituacaoPagamento === valor && styles.statusChoiceTextActive]}>{rotulo}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.statusFormGroup}>
                <Text style={styles.inputLabel}>Status</Text>
                <View style={styles.statusChoices}>
                  {([['aberto', 'Aberto'], ['fechado', 'Fechado']] as const).map(([valor, rotulo]) => <TouchableOpacity key={valor} accessibilityRole="radio" accessibilityState={{ checked: formStatus === valor }} style={[styles.statusChoice, formStatus === valor && (valor === 'aberto' ? styles.statusChoiceOpenActive : styles.statusChoiceClosedActive)]} onPress={() => setFormStatus(valor)}><Text style={[styles.statusChoiceText, formStatus === valor && styles.statusChoiceTextActive]}>{rotulo}</Text></TouchableOpacity>)}
                </View>
              </View>

              <View style={styles.modalBotoes}>
                {itemEditando && (
                  <TouchableOpacity
                    style={styles.btnExcluir}
                    onPress={() => excluirItem(itemEditando.id, tabelaAlvo)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#DC2626" />
                    <Text style={styles.btnExcluirTexto}>Excluir</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.btnCancelar}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.btnCancelarTexto}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.btnSalvar} onPress={salvarItem}>
                  <Text style={styles.btnSalvarTexto}>Salvar</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Histórico de lançamentos PIX */}
      <Modal visible={historicoPixAberto} transparent animationType="fade" onRequestClose={() => setHistoricoPixAberto(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.pixHistoryCard]}>
            <View style={styles.modalHeader}>
              <View style={styles.pixHistoryTitleRow}>
                <Text style={styles.modalTitulo}>Histórico de PIX</Text>
                {!carregandoHistoricoPix && !erroHistoricoPix && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={zerandoHistoricoPix ? 'Zerando histórico de PIX' : 'Zerar histórico de PIX'}
                    accessibilityState={{ disabled: zerandoHistoricoPix || quantidadeHistoricoEncerrado === 0 }}
                    disabled={zerandoHistoricoPix || quantidadeHistoricoEncerrado === 0}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    style={[styles.pixHistoryClearIcon, (zerandoHistoricoPix || quantidadeHistoricoEncerrado === 0) && styles.simulatorEraseButtonDisabled]}
                    onPress={() => void zerarHistoricoPix()}
                  >
                    <Ionicons name="trash-outline" size={18} color={quantidadeHistoricoEncerrado === 0 ? '#D5DAE1' : '#DC2626'} />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity accessibilityLabel="Fechar histórico" onPress={() => setHistoricoPixAberto(false)}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </TouchableOpacity>
            </View>
            {mesesHistoricoPix.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pixHistoryMonths} contentContainerStyle={styles.simulatorPixClubList}>
                {[null, ...mesesHistoricoPix].map((mes) => {
                  const ativo = mesHistoricoPix === mes
                  const rotulo = mes ? `${MESES_ABREVIADOS_CONTROLE[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}` : 'Todos'
                  return (
                    <TouchableOpacity key={mes || 'todos'} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[styles.simulatorPixClubChip, ativo && styles.pixHistoryMonthActive]} onPress={() => setMesHistoricoPix(mes)}>
                      <Text style={[styles.simulatorPixClubText, ativo && styles.simulatorPixClubTextActive]}>{rotulo}</Text>
                    </TouchableOpacity>
                  )
                })}
              </ScrollView>
            )}
            {carregandoHistoricoPix ? (
              <Text style={styles.pixHistoryEmpty}>Carregando…</Text>
            ) : erroHistoricoPix ? (
              <Text style={styles.pixHistoryEmpty}>{erroHistoricoPix}</Text>
            ) : historicoPixFiltrado.length === 0 ? (
              <Text style={styles.pixHistoryEmpty}>Nenhum lançamento PIX gravado ainda. Os lançamentos entram aqui quando você salva o simulador.</Text>
            ) : (
              <>
                <View style={styles.pixHistoryTotalRow}>
                  <Text style={styles.pixHistoryTotalLabel}>{historicoPixFiltrado.length} lançamento(s) · total sem cancelados</Text>
                  <Text style={styles.pixHistoryTotalValue}>{formatarMoedaSimulador(totalHistoricoPixFiltrado)}</Text>
                </View>
                <ScrollView style={styles.pixHistoryList} showsVerticalScrollIndicator={false}>
                  {historicoPixFiltrado.map((registro) => {
                    const visual = STATUS_PIX_VISUAL[registro.status]
                    const confirmacao = registro.status === 'transferido' ? formatarConfirmacaoPix(registro.transferido_em) : ''
                    return (
                      <View key={registro.id} style={styles.pixHistoryItem}>
                        <View style={styles.pixHistoryItemMain}>
                          <Text numberOfLines={1} style={[styles.simulatorPixItemDesc, !registro.descricao && styles.simulatorPixItemDescVazia]}>{registro.descricao || 'Sem descrição'}</Text>
                          <Text numberOfLines={1} style={styles.pixHistoryItemMeta}>
                            {registro.data ? `Data ${formatarDiaMesNumerico(registro.data)}/${registro.data.slice(2, 4)}` : 'Sem data'}
                            {registro.clube ? ` · ${registro.clube}` : ''}
                            {confirmacao ? ` · Confirmado ${confirmacao}` : ''}
                          </Text>
                        </View>
                        <View style={styles.pixHistoryItemSide}>
                          <Text style={[styles.simulatorPixItemValue, registro.status === 'cancelado' && styles.pixHistoryValueCancelado]}>{formatarMoedaSimulador(registro.valor)}</Text>
                          <View style={[styles.pixHistoryStatus, { backgroundColor: visual.fundo }]}><Text style={[styles.pixHistoryStatusText, { color: visual.cor }]}>{visual.rotulo}</Text></View>
                        </View>
                      </View>
                    )
                  })}
                </ScrollView>
              </>
            )}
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
  desktopColunas: { flexDirection: 'row', alignItems: 'stretch' },
  // Espaço entre os meses empilhados e divisória preta entre as colunas.
  desktopBlocoMes: { marginBottom: 28 },
  desktopDivisor: { width: 1, backgroundColor: '#1F2937', marginHorizontal: 28, marginTop: 52, marginBottom: 12 },
  desktopTituloSimulador: { minHeight: 42 },
  mobileDivisor: { height: 1, backgroundColor: '#1F2937', marginTop: 24, marginBottom: 16 },
  desktopColunaPrincipal: { flex: 1.4, minWidth: 0 },
  desktopColunaLateral: { flex: 1, minWidth: 0 },
  scrollContent: {
    padding: 16,
    paddingBottom: 40
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  headerInfo: {
    flex: 1
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 10
  },
  headerActionButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  headerActionDisabled: {
    opacity: 0.5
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
  mesSelectorRow: {
    marginBottom: 14
  },
  mesSelectorLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  monthChoiceRow: {
    flexDirection: 'row',
    gap: 8
  },
  mesChip: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 3
  },
  mesChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  mesChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted
  },
  mesChipTextActive: {
    color: '#fff'
  },
  monthChoiceMonth: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600'
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  sectionTitleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text
  },
  atualizadoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4
  },
  atualizadoLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D'
  },
  atualizadoData: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534'
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10
  },
  kpiPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1
  },
  kpiPillLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary
  },
  kpiPillValor: {
    fontSize: 14,
    fontWeight: '800'
  },
  horizontalScroll: {
    marginBottom: 6
  },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
    marginBottom: 8
  },
  tableHeaderSky: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#38BDF8',
    paddingHorizontal: 8,
    paddingVertical: 8,
    minHeight: 48
  },
  tableHeaderOtherMonth: {
    backgroundColor: '#CBD5E1'
  },
  colHeader: {
    color: '#0F172A',
    fontWeight: '800',
    fontSize: 11,
    lineHeight: 14
  },
  colRight: {
    textAlign: 'right'
  },
  colCenter: {
    textAlign: 'center'
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  estimatedAsterisk: {
    fontSize: 8,
    lineHeight: 9,
    fontWeight: '900',
    color: colors.text
  },
  statusCell: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  statusBadge: {
    overflow: 'hidden',
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 7,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center'
  },
  situacaoBadge: {
    minWidth: 25,
    overflow: 'hidden',
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 7,
    fontSize: 10,
    fontWeight: '900',
    textAlign: 'center'
  },
  situacaoBadgePago: {
    color: '#166534',
    backgroundColor: '#DCFCE7'
  },
  situacaoBadgeNaoPago: {
    color: '#92400E',
    backgroundColor: '#FEF3C7'
  },
  situacaoBadgeVencida: {
    color: '#B91C1C',
    backgroundColor: '#FEE2E2'
  },
  statusOpen: {
    color: '#0369A1',
    backgroundColor: '#E0F2FE'
  },
  statusClosed: {
    color: '#475569',
    backgroundColor: '#E2E8F0'
  },
  totalPagarRow: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: colors.surfaceHover,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  totalPagoInfo: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted
  },
  totalPagarLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text
  },
  totalPagarValor: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.primary
  },
  legendCard: {
    width: '100%',
    alignSelf: 'stretch',
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden'
  },
  legendTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text
  },
  legendSection: {
    gap: 7
  },
  legendBubblesRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 7
  },
  legendBubble: {
    minWidth: 0,
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 5
  },
  legendStatusBubble: {
    flex: 0.9
  },
  legendPaymentBubble: {
    flex: 1.5
  },
  legendItemsInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  legendSectionTitle: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  legendItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 8
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3
  },
  legendDescription: {
    fontSize: 9,
    color: colors.textSecondary
  },
  simulatorCard: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2
  },
  simulatorHeader: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0284C7',
    paddingHorizontal: 16
  },
  simulatorHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  simulatorRow: {
    width: '100%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  simulatorLabelGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0
  },
  simulatorIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center'
  },
  simulatorRowLabel: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 12,
    fontWeight: '600'
  },
  simulatorComputedValue: {
    maxWidth: '48%',
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'right'
  },
  // Linhas expansíveis (Cartões e PIX): a divisória fica no grupo, depois do painel aberto.
  simulatorExpandGroup: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  simulatorExpandGroupOpen: {
    paddingBottom: 10
  },
  simulatorRowNoDivider: {
    borderBottomWidth: 0
  },
  simulatorExpandTrigger: {
    flexShrink: 1,
    minWidth: 0,
    gap: 1,
    paddingVertical: 2
  },
  simulatorExpandLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  simulatorExpandCount: {
    color: colors.muted,
    fontSize: 11
  },
  simulatorExpandPanel: {
    // Alinhado ao rótulo: padding da linha (12) + checkbox (18) + gap (9) + ícone (30) + gap (9).
    marginLeft: 78,
    marginRight: 12,
    marginTop: 4,
    padding: 10,
    backgroundColor: '#F8FAF7',
    borderRadius: 10,
    borderTopLeftRadius: 3,
    borderLeftWidth: 2
  },
  simulatorExpandPanelMobile: {
    // No celular o recuo total deixaria o painel estreito demais; alinha ao ícone.
    marginLeft: 39
  },
  simulatorExpandPanelCards: {
    gap: 12
  },
  simulatorExpandPanelPix: {
    gap: 2
  },
  simulatorNoCards: {
    color: colors.muted,
    fontSize: 11
  },
  // Lista compacta de cartões do simulador (uma linha por fatura em aberto).
  simulatorCardListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4
  },
  simulatorCardListCount: {
    color: colors.muted,
    fontSize: 11
  },
  simulatorCardListAction: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700'
  },
  simulatorCardListScroll: {
    maxHeight: 240
  },
  simulatorCardList: {
    gap: 1
  },
  simulatorCardListMonth: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 6,
    marginBottom: 2
  },
  simulatorCardRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 6,
    borderRadius: 7
  },
  simulatorCardRowSelected: {
    backgroundColor: colors.primaryLight
  },
  simulatorCardRowName: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 12,
    fontWeight: '600'
  },
  simulatorCardRowTag: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: '#EEF1EC'
  },
  simulatorCardRowValue: {
    minWidth: 78,
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    fontVariant: ['tabular-nums']
  },
  simulatorCardOptionNameSelected: {
    color: colors.primary
  },
  simulatorPixTrashButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  simulatorValueInput: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    minHeight: 36,
    paddingHorizontal: 5,
    paddingVertical: 5,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
    backgroundColor: 'transparent'
  },
  simulatorInputCurrencyWrap: {
    width: '50%',
    maxWidth: '50%',
    minWidth: 0,
    flexShrink: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingLeft: 8,
    paddingRight: 3,
    overflow: 'hidden',
    backgroundColor: colors.surface
  },
  simulatorInputCurrency: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700'
  },
  simulatorEraseButton: {
    width: 28,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  simulatorEraseButtonDisabled: {
    opacity: 0.65
  },
  simulatorPixTotal: {
    paddingVertical: 9
  },
  simulatorPixItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34
  },
  simulatorPixItemMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4
  },
  simulatorPixItemDesc: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 12,
    fontWeight: '600'
  },
  simulatorPixItemDescVazia: {
    color: colors.muted,
    fontStyle: 'italic'
  },
  simulatorPixItemValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700'
  },
  simulatorPixAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4
  },
  simulatorPixAddInput: {
    minHeight: 34,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    color: colors.text,
    fontSize: 12,
    backgroundColor: colors.surface
  },
  simulatorPixAddDesc: {
    flex: 1,
    minWidth: 0
  },
  simulatorPixAddPreview: {
    justifyContent: 'center',
    backgroundColor: colors.surfaceHover
  },
  simulatorPixPreviewText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700'
  },
  simulatorPixFormTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  simulatorPixFormTitle: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  simulatorPixPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4
  },
  simulatorPixHistoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.surfaceHover
  },
  simulatorPixHistoryButtonText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800'
  },
  pixHistoryCard: {
    maxWidth: 520
  },
  pixHistoryMonths: {
    flexGrow: 0,
    marginBottom: 8
  },
  pixHistoryMonthActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  pixHistoryEmpty: {
    color: colors.muted,
    fontSize: 12,
    paddingVertical: 16,
    textAlign: 'center'
  },
  pixHistoryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  pixHistoryTotalLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600'
  },
  pixHistoryTotalValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800'
  },
  pixHistoryList: {
    flexGrow: 0
  },
  pixHistoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  pixHistoryItemMain: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  pixHistoryItemMeta: {
    color: colors.muted,
    fontSize: 11
  },
  pixHistoryItemSide: {
    alignItems: 'flex-end',
    gap: 3
  },
  pixHistoryValueCancelado: {
    color: colors.muted,
    textDecorationLine: 'line-through'
  },
  pixHistoryStatus: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8
  },
  pixHistoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  pixHistoryClearIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2'
  },
  pixHistoryClearButton: {
    marginTop: 12,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2'
  },
  pixHistoryClearText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800'
  },
  pixHistoryStatusText: {
    fontSize: 10,
    fontWeight: '800'
  },
  simulatorPixFormBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2
  },
  simulatorPixFormBoxClube: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceHover
  },
  simulatorPixModeHint: {
    marginTop: 6,
    color: colors.muted,
    fontSize: 11,
    fontStyle: 'italic'
  },
  simulatorPixFormBoxManual: {
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.surface
  },
  simulatorPixFormBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  simulatorPixFormBoxTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1
  },
  simulatorPixFormBoxTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800'
  },
  simulatorPixFieldLabel: {
    marginTop: 6,
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3
  },
  simulatorPixModeSwitch: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 9,
    backgroundColor: colors.surfaceHover,
    borderWidth: 1,
    borderColor: colors.border
  },
  simulatorPixModeOption: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7
  },
  simulatorPixModeOptionActive: {
    backgroundColor: colors.primary
  },
  simulatorPixModeText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700'
  },
  simulatorPixModeTextActive: {
    color: '#fff'
  },
  simulatorPixDateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  simulatorPixDateChipActive: {
    borderColor: colors.primary
  },
  simulatorPixDateText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700'
  },
  simulatorPixCalendar: {
    marginTop: 6
  },
  simulatorPixClubList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4
  },
  simulatorPixClubEmpty: {
    color: colors.muted,
    fontSize: 11,
    fontStyle: 'italic'
  },
  simulatorPixClubChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  simulatorPixClubDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  simulatorPixClubText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700'
  },
  simulatorPixClubTextActive: {
    color: '#fff'
  },
  simulatorPixAddValor: {
    width: 92,
    textAlign: 'right',
    fontWeight: '700'
  },
  simulatorTransferButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 10,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: '#059669'
  },
  simulatorTransferButtonDisabled: {
    opacity: 0.5
  },
  // Rodapé de transferência: lado a lado quando cabe; no celular estreito empilha e o botão ocupa a largura toda.
  simulatorTransferFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  simulatorTransferSummary: {
    flexGrow: 1,
    flexBasis: 180,
    minWidth: 0,
    gap: 2
  },
  simulatorTransferTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700'
  },
  simulatorTransferMeta: {
    color: colors.muted,
    fontSize: 12
  },
  simulatorTransferButtonFooter: {
    flexGrow: 1,
    flexBasis: 140,
    marginHorizontal: 0,
    marginTop: 0
  },
  simulatorTransferButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700'
  },
  simulatorNegativeSubtotalRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#F9C8AE',
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  simulatorNegativeSubtotalLabel: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800'
  },
  simulatorNegativeSubtotalValue: {
    color: '#DC2626',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'right'
  },
  simulatorPositiveSubtotalRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#DDF2D3',
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  simulatorPositiveSubtotalRowNegativo: {
    backgroundColor: '#FEE2E2'
  },
  simulatorSubtotalLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  simulatorSubtotalTextoNegativo: {
    color: '#B91C1C'
  },
  simulatorInputNegativo: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2'
  },
  simulatorValueInputNegativo: {
    color: '#B91C1C'
  },
  simulatorPositiveSubtotalLabel: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '800'
  },
  simulatorPositiveSubtotalValue: {
    color: '#166534',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'right'
  },
  simulatorNecessaryRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#5B5B5B',
    borderTopWidth: 1,
    borderTopColor: '#4B5563'
  },
  simulatorNecessaryLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  simulatorNecessaryValue: {
    maxWidth: '48%',
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'right'
  },
  simulatorActions: {
    flexDirection: 'row',
    gap: 8,
    margin: 12
  },
  simulatorSaveButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.primary
  },
  simulatorResetButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: colors.surface
  },
  simulatorActionDisabled: {
    opacity: 0.6
  },
  simulatorSaveButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  simulatorResetButtonText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800'
  },
  cellTextBold: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text
  },
  cellText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text
  },
  cellTextMA: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E'
  },
  cellTextSemMA: {
    fontSize: 13,
    fontWeight: '600',
    color: '#173F35'
  },
  cellMuted: {
    fontSize: 12,
    color: colors.muted
  },
  emptyContainer: {
    padding: 16,
    alignItems: 'center'
  },
  emptyText: {
    fontSize: 12,
    color: colors.muted
  },
  tableFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceHover,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  footerLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text
  },
  footerValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text
  },
  tableFooterMA: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceHover,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  footerValueMA: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F766E'
  },
  footerValueSemMA: {
    fontSize: 14,
    fontWeight: '800',
    color: '#173F35'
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
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16
  },
  modalTitulo: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 4,
    marginTop: 8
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
  datasRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4
  },
  estimatedCheckbox: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4
  },
  estimatedCheckboxText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600'
  },
  statusFormGroup: {
    marginTop: 6
  },
  statusChoices: {
    flexDirection: 'row',
    gap: 8
  },
  statusChoice: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  statusChoiceOpenActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#7DD3FC'
  },
  statusChoiceClosedActive: {
    backgroundColor: '#E2E8F0',
    borderColor: '#CBD5E1'
  },
  situacaoPagoAtiva: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC'
  },
  situacaoNaoPagoAtiva: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D'
  },
  situacaoVencidaAtiva: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5'
  },
  statusChoiceText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700'
  },
  statusChoiceTextActive: {
    color: colors.text
  },
  dateInput: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background
  },
  dateInputText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.text
  },
  calendarPanel: {
    marginTop: 12,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHover
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  calendarNavButton: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  calendarMonthTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800'
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap'
  },
  calendarWeekday: {
    width: '14.2857%',
    height: 28,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800'
  },
  calendarDayEmpty: {
    width: '14.2857%',
    height: 34
  },
  calendarDayButton: {
    width: '14.2857%',
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9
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
  calendarFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  calendarTodayText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800'
  },
  calendarCloseText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700'
  },
  modalBotoes: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 22,
    alignItems: 'center'
  },
  btnExcluir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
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
  btnCancelar: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border
  },
  btnCancelarTexto: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted
  },
  btnSalvar: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: colors.primary
  },
  btnSalvarTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff'
  }
})
