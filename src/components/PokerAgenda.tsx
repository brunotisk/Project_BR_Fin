import { createElement, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigation } from '@react-navigation/native'
import { ActivityIndicator, Linking, Modal, Platform, ScrollView, Share, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../services/supabase'
import { databaseProvider } from '../services/databaseProvider'
import { useLayoutMode } from '../services/LayoutModeProvider'
import { colors } from '../theme'

type ClubeAgenda = { id: string; nome: string; cor?: string | null }
type TorneioAgenda = {
  id: number
  nome: string
  data: string
  hora_inicio?: string | null
  hora_late?: string | null
  garantido?: number | string | null
  buyin_total?: number | string | null
  clube_nome: string
  clube_cor?: string | null
  buyin_valor?: number | string | null
  buyin_promo_valor?: number | string | null
  addon_valor?: number | string | null
  taxa_valor?: number | string | null
  bonus_chip_valor?: number | string | null
}

const dataISO = (data: Date) => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
// Data e hora atuais no fuso de São Paulo, independente do fuso do aparelho.
function agoraSaoPaulo() {
  try {
    const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map((parte) => [parte.type, parte.value]))
    if (partes.year && partes.month && partes.day && partes.hour && partes.minute) return { data: `${partes.year}-${partes.month}-${partes.day}`, hora: `${partes.hour}:${partes.minute}` }
  } catch {
    // Sem suporte a fuso horário: usa o relógio local.
  }
  const agora = new Date()
  return { data: dataISO(agora), hora: `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}` }
}
const dataHoje = () => agoraSaoPaulo().data
const dataMaisDias = (dias: number) => somarDias(dataHoje(), dias)

// Torneio encerrado = o horário do late (ou do início, se não houver late) já passou em São Paulo.
// Late menor que o início (ex.: início 20:00, late 00:15) cai no dia seguinte.
function torneioEncerrado(torneio: { data: string; hora_inicio?: string | null; hora_late?: string | null }, agora: { data: string; hora: string }) {
  const inicio = torneio.hora_inicio ? String(torneio.hora_inicio).slice(0, 5) : ''
  const late = torneio.hora_late ? String(torneio.hora_late).slice(0, 5) : ''
  const limite = late || inicio
  if (!limite) return torneio.data < agora.data
  const dataLimite = late && inicio && late < inicio ? somarDias(torneio.data, 1) : torneio.data
  return `${dataLimite} ${limite}` <= `${agora.data} ${agora.hora}`
}
const horaCurta = (valor?: string | null) => valor ? String(valor).slice(0, 5) : '—'
const moeda = (valor?: number | string | null) => valor === null || valor === undefined || valor === ''
  ? '—'
  : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const dataCurta = (data: string) => /^\d{4}-\d{2}-\d{2}$/.test(data) ? `${data.slice(8, 10)}/${data.slice(5, 7)}` : data

type AtalhoId = 'hoje' | 'amanha' | '7d' | '30d'
const ATALHOS: { id: AtalhoId; rotulo: string }[] = [
  { id: 'hoje', rotulo: 'Hoje' },
  { id: 'amanha', rotulo: 'Amanhã' },
  { id: '7d', rotulo: '7 dias' },
  { id: '30d', rotulo: '30 dias' }
]

function intervaloDoAtalho(id: AtalhoId): [string, string] {
  if (id === 'hoje') return [dataHoje(), dataHoje()]
  if (id === 'amanha') return [dataMaisDias(1), dataMaisDias(1)]
  if (id === '7d') return [dataMaisDias(-1), dataMaisDias(6)]
  return [dataMaisDias(-1), dataMaisDias(30)]
}

function somarDias(data: string, dias: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return data
  const dia = new Date(`${data}T00:00:00`)
  dia.setDate(dia.getDate() + dias)
  return dataISO(dia)
}

function CampoData({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (valor: string) => void }) {
  return <View style={styles.dateField}>
    <Text style={styles.label}>{rotulo}</Text>
    <View style={styles.dateControl}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${rotulo}: dia anterior`} onPress={() => onChange(somarDias(valor, -1))} style={styles.dateStep}><Ionicons name="chevron-back" size={15} color={colors.primary} /></TouchableOpacity>
      {Platform.OS === 'web'
        ? createElement('input', {
          type: 'date',
          value: valor,
          'aria-label': rotulo,
          onChange: (evento: { target: { value: string } }) => { if (evento.target.value) onChange(evento.target.value) },
          style: { flex: 1, minWidth: 0, height: 34, border: 'none', outline: 'none', background: 'transparent', color: colors.text, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', textAlign: 'center' }
        })
        : <TextInput value={valor} onChangeText={onChange} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" style={styles.dateInput} accessibilityLabel={rotulo} />}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${rotulo}: próximo dia`} onPress={() => onChange(somarDias(valor, 1))} style={styles.dateStep}><Ionicons name="chevron-forward" size={15} color={colors.primary} /></TouchableOpacity>
    </View>
  </View>
}

function garantidoCurto(valor?: number | string | null) {
  if (valor === null || valor === undefined || valor === '') return 'GTD —'
  const numero = Number(valor)
  if (!Number.isFinite(numero)) return String(valor)
  if (numero >= 1_000_000) return `R$ ${(numero / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}M`
  if (numero >= 1_000) return `R$ ${(numero / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}K`
  return moeda(numero)
}

function rotuloData(data: string) {
  const dia = new Date(`${data}T00:00:00`)
  const semana = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  return `${semana[dia.getDay()]}, ${dia.getDate()} de ${meses[dia.getMonth()]}`
}

function relacaoUnica<T>(valor: T | T[] | null | undefined): T | undefined {
  return Array.isArray(valor) ? valor[0] : valor || undefined
}

function corComOpacidade(cor: string, opacidade: number) {
  const hex = cor.replace('#', '')
  const normalizado = hex.length === 3 ? hex.split('').map((parte) => `${parte}${parte}`).join('') : hex
  if (!/^[\da-fA-F]{6}$/.test(normalizado)) return `rgba(23, 63, 53, ${opacidade})`
  const vermelho = parseInt(normalizado.slice(0, 2), 16)
  const verde = parseInt(normalizado.slice(2, 4), 16)
  const azul = parseInt(normalizado.slice(4, 6), 16)
  return `rgba(${vermelho}, ${verde}, ${azul}, ${opacidade})`
}

const COR_ENCERRADO = '#9AA39E'
const COR_SEM_ADDON = '#B45309'

function torneioSemAddon(torneio: { addon_valor?: number | string | null }) {
  const valor = torneio.addon_valor
  return valor === null || valor === undefined || valor === '' || Number(valor) === 0
}

function BotaoEncerrados({ rotulo, abrir, onPress, onOcultar }: { rotulo: string; abrir: boolean; onPress: () => void; onOcultar?: () => void }) {
  const principal = <TouchableOpacity accessibilityRole="button" onPress={onPress} style={[styles.encerradosButton, onOcultar && styles.encerradosButtonFlex]}>
    <Ionicons name={abrir ? 'add-circle-outline' : 'remove-circle-outline'} size={17} color={colors.primary} />
    <Text numberOfLines={1} style={styles.encerradosButtonText}>{rotulo}</Text>
  </TouchableOpacity>
  if (!onOcultar) return principal
  return <View style={styles.encerradosRow}>
    {principal}
    <TouchableOpacity accessibilityRole="button" onPress={onOcultar} style={[styles.encerradosButton, styles.encerradosButtonFlex]}>
      <Ionicons name="remove-circle-outline" size={17} color={colors.primary} />
      <Text numberOfLines={1} style={styles.encerradosButtonText}>Ocultar encerrados</Text>
    </TouchableOpacity>
  </View>
}

function corClara(cor: string) {
  const hex = cor.replace('#', '')
  if (!/^[\da-fA-F]{6}$/.test(hex)) return false
  const canal = (inicio: number) => parseInt(hex.slice(inicio, inicio + 2), 16) / 255
  return 0.299 * canal(0) + 0.587 * canal(2) + 0.114 * canal(4) > 0.6
}

function corDoClube(nome: string, corConfigurada?: string | null) {
  if (corConfigurada && /^#[\da-fA-F]{6}$/.test(corConfigurada)) return corConfigurada
  const nomeNormalizado = nome.toLowerCase()
  return nomeNormalizado.includes('monte') ? '#D8A83E' : nomeNormalizado.includes('h2') ? '#9A70BD' : colors.primary
}

function escaparSvg(valor: string) {
  return valor.replace(/[&<>"']/g, (caractere) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[caractere] || caractere)
}

// Valor sem centavos quando for inteiro (ex.: R$ 800 em vez de R$ 800,00).
function moedaCurta(valor?: number | string | null) {
  const numero = Number(valor)
  if (valor === null || valor === undefined || valor === '' || !Number.isFinite(numero)) return moeda(valor)
  return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(numero) ? 0 : 2, maximumFractionDigits: 2 })
}

function custosDoTorneio(torneio: TorneioAgenda) {
  const preenchido = (valor?: number | string | null) => valor !== null && valor !== undefined && valor !== ''
  const custos: { rotulo: string; valor: string; extra?: string }[] = []
  if (preenchido(torneio.buyin_valor)) custos.push({ rotulo: 'Buy-in', valor: moedaCurta(torneio.buyin_valor) })
  if (preenchido(torneio.addon_valor)) custos.push({ rotulo: 'Add-on', valor: moedaCurta(torneio.addon_valor) })
  if (preenchido(torneio.taxa_valor)) custos.push({ rotulo: 'Tx', valor: moedaCurta(torneio.taxa_valor) })
  if (preenchido(torneio.bonus_chip_valor)) custos.push({ rotulo: 'BC', valor: moedaCurta(torneio.bonus_chip_valor) })
  return custos
}

function cortar(texto: string, limite: number) {
  return texto.length > limite ? `${texto.slice(0, limite - 1)}…` : texto
}

function svgDoDia(grupo: { rotulo: string; torneios: TorneioAgenda[] }) {
  const agoraImagem = agoraSaoPaulo()
  const largura = 1080
  const margem = 24
  const larguraCartao = largura - margem * 2
  const topo = 116
  const alturaCartao = 140
  const espaco = 12
  const blocoLate = 156
  const colunaDireita = 236
  const altura = topo + grupo.torneios.length * (alturaCartao + espaco) + 40
  const fonte = 'Arial,Helvetica,sans-serif'
  const texto = (x: number, y: number, conteudo: string, tamanho: number, peso: number, cor: string, ancora: 'start' | 'middle' | 'end' = 'start', extra = '') =>
    `<text x="${x}" y="${y}" font-family="${fonte}" font-size="${tamanho}" font-weight="${peso}" fill="${cor}" text-anchor="${ancora}"${extra}>${escaparSvg(conteudo)}</text>`

  const cartoes = grupo.torneios.map((torneio, indice) => {
    const y = topo + indice * (alturaCartao + espaco)
    const x = margem
    const cor = torneioEncerrado(torneio, agoraImagem) ? COR_ENCERRADO : corDoClube(torneio.clube_nome.toLowerCase(), torneio.clube_cor)
    const clara = corClara(cor)
    const corTexto = clara ? '#1F2622' : '#FFFFFF'
    const corSuave = clara ? 'rgba(31,38,34,0.72)' : 'rgba(255,255,255,0.8)'
    const r = 16
    const fundo = `<rect x="${x}" y="${y}" width="${larguraCartao}" height="${alturaCartao}" rx="${r}" fill="#FFFFFF" stroke="#DDE2D9"/>`
    const late = `<path d="M${x + r} ${y}H${x + blocoLate}V${y + alturaCartao}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + alturaCartao - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z" fill="${cor}"/>`
      + texto(x + blocoLate / 2, y + 38, 'LATE', 15, 800, corSuave, 'middle', ' letter-spacing="2"')
      + texto(x + blocoLate / 2, y + 86, horaCurta(torneio.hora_late), 44, 800, corTexto, 'middle')
      + texto(x + blocoLate / 2, y + 116, `Início ${horaCurta(torneio.hora_inicio)}`, 16, 700, corSuave, 'middle')

    const xMeio = x + blocoLate + 24
    const larguraMeio = larguraCartao - blocoLate - colunaDireita - 40
    const nome = texto(xMeio, y + 42, cortar(torneio.nome, 34), 26, 800, '#29332F')
    const nomeClube = cortar(torneio.clube_nome, 22)
    const larguraSelo = Math.round(nomeClube.length * 9.5 + 26)
    const selo = `<rect x="${xMeio}" y="${y + 56}" width="${larguraSelo}" height="26" rx="13" fill="${cor}"/>`
      + texto(xMeio + larguraSelo / 2, y + 74, nomeClube.toLocaleUpperCase('pt-BR'), 14, 800, corTexto, 'middle', ' letter-spacing="0.5"')

    const custos = custosDoTorneio(torneio).map((custo) => `${custo.rotulo} ${custo.valor}${custo.extra ? ` (${custo.extra})` : ''}`)
    const limiteLinha = Math.floor(larguraMeio / 8.6)
    const linhasCusto: string[] = []
    for (const custo of custos) {
      const atual = linhasCusto[linhasCusto.length - 1]
      if (atual && `${atual}  ·  ${custo}`.length <= limiteLinha) linhasCusto[linhasCusto.length - 1] = `${atual}  ·  ${custo}`
      else linhasCusto.push(custo)
    }
    const custosSvg = linhasCusto.slice(0, 2).map((linha, i) => texto(xMeio, y + 106 + i * 21, linha, 16, 600, '#52615A')).join('')

    const xDireita = x + larguraCartao - colunaDireita
    const direita = `<path d="M${xDireita} ${y + 1}V${y + alturaCartao - 1}" stroke="#DDE2D9"/>`
      + `<path d="M${xDireita} ${y + 0.5}H${x + larguraCartao - r}A${r - 0.5} ${r - 0.5} 0 0 1 ${x + larguraCartao - 0.5} ${y + r}V${y + alturaCartao - r}A${r - 0.5} ${r - 0.5} 0 0 1 ${x + larguraCartao - r} ${y + alturaCartao - 0.5}H${xDireita}Z" fill="#FAF8F1"/>`
      + texto(x + larguraCartao - 22, y + 34, 'GARANTIDO', 13, 800, '#718078', 'end', ' letter-spacing="1.5"')
      + texto(x + larguraCartao - 22, y + 76, garantidoCurto(torneio.garantido).replace(/^GTD\s*/, ''), 38, 800, '#173F35', 'end')
      + texto(x + larguraCartao - 22, y + 105, torneioSemAddon(torneio) ? 'BUY-IN' : 'BUY-IN + ADD-ON', 12, 800, torneioSemAddon(torneio) ? COR_SEM_ADDON : '#718078', 'end', ' letter-spacing="1"')
      + texto(x + larguraCartao - 22, y + 127, moeda(torneio.buyin_total), 19, 800, torneioSemAddon(torneio) ? COR_SEM_ADDON : '#29332F', 'end')

    return fundo + direita + late + nome + selo + custosSvg
  }).join('')

  const cabecalho = `<rect width="100%" height="100%" fill="#F5F3EA"/>`
    + `<rect x="${margem}" y="28" width="6" height="58" rx="3" fill="#173F35"/>`
    + texto(margem + 22, 54, 'AGENDA DE TORNEIOS', 28, 800, '#173F35', 'start', ' letter-spacing="1"')
    + texto(margem + 22, 84, grupo.rotulo.toLocaleUpperCase('pt-BR'), 19, 700, '#52615A')
    + texto(largura - margem, 84, `${grupo.torneios.length} ${grupo.torneios.length === 1 ? 'torneio' : 'torneios'}`, 17, 700, '#718078', 'end')
  const conteudo = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">${cabecalho}${cartoes}</svg>`
  return { conteudo, largura, altura }
}

function textoDoDia(grupo: { rotulo: string; torneios: TorneioAgenda[] }) {
  const linhas = [`*AGENDA — ${grupo.rotulo.toLocaleUpperCase('pt-BR')}*`, '']
  for (const torneio of grupo.torneios) {
    linhas.push(`*${torneio.clube_nome ? `${torneio.clube_nome} — ` : ''}${torneio.nome}*`)
    linhas.push(`🕒 Início: ${horaCurta(torneio.hora_inicio)} | Late até: ${horaCurta(torneio.hora_late)}`)
    if (torneio.garantido !== null && torneio.garantido !== undefined) linhas.push(`🏆 Garantido: ${garantidoCurto(torneio.garantido)}`)
    if (torneio.buyin_valor !== null && torneio.buyin_valor !== undefined) linhas.push(`Buy-in: ${moeda(torneio.buyin_valor)}`)
    if (torneio.addon_valor !== null && torneio.addon_valor !== undefined) linhas.push(`Add-on: ${moeda(torneio.addon_valor)}`)
    if (torneio.taxa_valor !== null && torneio.taxa_valor !== undefined) linhas.push(`Taxa: ${moeda(torneio.taxa_valor)}`)
    if (torneio.bonus_chip_valor !== null && torneio.bonus_chip_valor !== undefined) linhas.push(`Bônus chip: ${moeda(torneio.bonus_chip_valor)}`)
    linhas.push(torneioSemAddon(torneio) ? `💰 Buy-in (sem add-on): ${moeda(torneio.buyin_total)}` : `💰 Total (buy-in + add-on): ${moeda(torneio.buyin_total)}`, '')
  }
  return linhas.join('\n').trim()
}

// Marca que o usuário saiu da Agenda para o detalhe de um torneio, para a tela
// Poker não voltar para "Resumo" quando ganhar o foco de novo.
let retornoDaAgendaPendente = false
export function consumirRetornoDaAgenda() {
  const pendente = retornoDaAgendaPendente
  retornoDaAgendaPendente = false
  return pendente
}

export function PokerAgenda() {
  const navigation = useNavigation<any>()
  const { modo } = useLayoutMode()
  const desktop = modo === 'desktop'
  const { width: larguraTela } = useWindowDimensions()
  const duasColunas = desktop && larguraTela >= 1280
  const [clubes, setClubes] = useState<ClubeAgenda[]>([])
  const [torneios, setTorneios] = useState<TorneioAgenda[]>([])
  const [dataDe, setDataDe] = useState(dataMaisDias(-1))
  const [dataAte, setDataAte] = useState(dataMaisDias(30))
  const [clubeId, setClubeId] = useState('')
  const [clubeMenuAberto, setClubeMenuAberto] = useState(false)
  const [periodo, setPeriodo] = useState<AtalhoId | 'periodo'>('30d')
  const [periodoAberto, setPeriodoAberto] = useState(false)
  const [agora, setAgora] = useState(agoraSaoPaulo())
  useEffect(() => {
    const relogio = setInterval(() => setAgora(agoraSaoPaulo()), 60_000)
    return () => clearInterval(relogio)
  }, [])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [textoAgenda, setTextoAgenda] = useState('')
  const [textoAgendaAberto, setTextoAgendaAberto] = useState(false)
  const [statusAcao, setStatusAcao] = useState('')
  const [grupoAcao, setGrupoAcao] = useState('')

  const carregarClubes = useCallback(async () => {
    if (databaseProvider !== 'nhost') {
      throw new Error('A agenda de torneios está conectada ao banco NHOST_FIN nesta versão do app.')
    }
    const { data, error } = await (supabase as any).from('poker_clubes').select('id, nome, cor').order('nome')
    if (error) throw error
    setClubes((data || []) as ClubeAgenda[])
  }, [])

  const carregarTorneios = useCallback(async (inicio: string, fim: string, filtroClube: string) => {
    if (databaseProvider !== 'nhost') {
      throw new Error('A agenda de torneios está conectada ao banco NHOST_FIN nesta versão do app.')
    }
    let consulta = (supabase as any)
      .from('torneio_resumo')
      .select('*, poker_clubes(nome, cor), torneio_detalhe(*)')
      .gte('data', inicio)
      .lte('data', fim)
      .order('data')
      .order('hora_inicio')
    if (filtroClube) consulta = consulta.eq('clube_id', filtroClube)
    const { data, error } = await consulta
    if (error) throw error
    const normalizados = (data || []).map((row: any) => {
      const clube = relacaoUnica(row.poker_clubes)
      const detalhe = relacaoUnica(row.torneio_detalhe) || {}
      const buyinTotal = row.buyin_total ?? ((Number(detalhe.buyin_valor) || 0) + (Number(detalhe.addon_valor) || 0) || null)
      return { ...row, ...detalhe, buyin_total: buyinTotal, clube_nome: clube?.nome || 'Clube', clube_cor: clube?.cor || null } as TorneioAgenda
    })
    setTorneios(normalizados)
  }, [])

  const atualizar = useCallback(async (inicio = dataDe, fim = dataAte, filtroClube = clubeId) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim) || fim < inicio) {
      setErro('Informe um intervalo de datas válido no formato AAAA-MM-DD.')
      return
    }
    setCarregando(true)
    setErro('')
    try {
      await carregarTorneios(inicio, fim, filtroClube)
    } catch (error: any) {
      setErro(error?.message || 'Não foi possível carregar a agenda de torneios.')
    } finally {
      setCarregando(false)
    }
  }, [carregarTorneios, clubeId, dataAte, dataDe])

  useEffect(() => {
    let ativa = true
    async function iniciar() {
      setCarregando(true)
      setErro('')
      try {
        await carregarClubes()
        await carregarTorneios(dataMaisDias(-1), dataMaisDias(30), '')
      } catch (error: any) {
        if (ativa) setErro(error?.message || 'Não foi possível carregar a agenda de torneios.')
      } finally {
        if (ativa) setCarregando(false)
      }
    }
    void iniciar()
    return () => { ativa = false }
  }, [carregarClubes, carregarTorneios])

  const grupos = useMemo(() => {
    const porData = new Map<string, TorneioAgenda[]>()
    for (const torneio of torneios) {
      const grupo = porData.get(torneio.data) || []
      grupo.push(torneio)
      porData.set(torneio.data, grupo)
    }
    return [...porData.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, itens]) => ({ data, rotulo: rotuloData(data), torneios: itens }))
  }, [torneios])


  // Torneios encerrados ficam escondidos e abrem em 2 etapas pelo botão (+):
  // 1º os de hoje cujo late já passou, depois os dos dias anteriores (ontem).
  const [nivelEncerrados, setNivelEncerrados] = useState<0 | 1 | 2>(0)
  useEffect(() => { setNivelEncerrados(0) }, [torneios])
  const encerradosHoje = useMemo(() => torneios.filter((torneio) => torneio.data >= agora.data && torneioEncerrado(torneio, agora)).length, [torneios, agora])
  const encerradosAntes = useMemo(() => torneios.filter((torneio) => torneio.data < agora.data && torneioEncerrado(torneio, agora)).length, [torneios, agora])
  const soOntem = useMemo(() => torneios.every((torneio) => torneio.data >= agora.data || torneio.data === somarDias(agora.data, -1)), [torneios, agora])
  const totalEncerrados = encerradosHoje + encerradosAntes
  const torneioVisivel = useCallback((torneio: TorneioAgenda) => nivelEncerrados === 2 || !torneioEncerrado(torneio, agora) || (nivelEncerrados === 1 && torneio.data >= agora.data), [agora, nivelEncerrados])
  const gruposVisiveis = useMemo(() => grupos
    .map((grupo) => ({ ...grupo, visiveis: grupo.torneios.filter(torneioVisivel) }))
    .filter((grupo) => grupo.visiveis.length), [grupos, torneioVisivel])
  const dataBotaoEncerrados = totalEncerrados ? gruposVisiveis[0]?.data || '' : ''
  const rotuloAntes = soOntem ? 'de ontem' : 'anteriores'
  const botaoEncerrados: { rotulo: string; proximo: 0 | 1 | 2; abrir: boolean } = nivelEncerrados === 0
    ? encerradosHoje
      ? { rotulo: `Mostrar ${encerradosHoje} ${encerradosHoje === 1 ? 'encerrado' : 'encerrados'} de hoje`, proximo: 1, abrir: true }
      : { rotulo: `Mostrar ${encerradosAntes} ${encerradosAntes === 1 ? 'torneio' : 'torneios'} ${rotuloAntes}`, proximo: 2, abrir: true }
    : nivelEncerrados === 1 && encerradosAntes
      ? { rotulo: `Mostrar ${encerradosAntes} ${rotuloAntes}`, proximo: 2, abrir: true }
      : { rotulo: 'Ocultar encerrados', proximo: 0, abrir: false }

  function abrirTextoDia(grupo: (typeof grupos)[number]) {
    setTextoAgenda(textoDoDia(grupo))
    setGrupoAcao(grupo.data)
    setStatusAcao('')
    setTextoAgendaAberto(true)
  }

  async function copiarTextoAgenda() {
    try {
      const clipboard = globalThis.navigator?.clipboard
      if (clipboard?.writeText) {
        await clipboard.writeText(textoAgenda)
      } else if (typeof document !== 'undefined') {
        const campo = document.createElement('textarea')
        campo.value = textoAgenda
        campo.style.position = 'fixed'
        campo.style.opacity = '0'
        document.body.appendChild(campo)
        campo.select()
        const copiou = document.execCommand('copy')
        campo.remove()
        if (!copiou) throw new Error('Não foi possível copiar o texto automaticamente.')
      } else {
        await Share.share({ message: textoAgenda })
      }
      setStatusAcao('Texto copiado.')
    } catch (error: any) {
      setStatusAcao(error?.message || 'Não foi possível copiar o texto.')
    }
  }

  async function abrirWhatsApp() {
    const url = `https://wa.me/?text=${encodeURIComponent(textoAgenda)}`
    try {
      await Linking.openURL(url)
    } catch {
      setStatusAcao('Não foi possível abrir o WhatsApp neste dispositivo.')
    }
  }

  async function gerarImagemDia(grupo: (typeof grupos)[number]) {
    setGrupoAcao(grupo.data)
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      setStatusAcao('A geração de imagem está disponível na versão web do app.')
      return
    }
    setStatusAcao('Gerando imagem…')
    try {
      const svg = svgDoDia(grupo)
      const { largura, altura } = svg
      const imagem = new Image()
      const png = await new Promise<Blob>((resolve, reject) => {
        imagem.onload = () => {
          const canvas = document.createElement('canvas')
          const escala = 2
          canvas.width = largura * escala
          canvas.height = altura * escala
          const contexto = canvas.getContext('2d')
          if (!contexto) return reject(new Error('Não foi possível preparar a imagem.'))
          contexto.drawImage(imagem, 0, 0, largura * escala, altura * escala)
          canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem para PNG.')), 'image/png')
        }
        imagem.onerror = () => reject(new Error('Não foi possível gerar a imagem da agenda.'))
        imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.conteudo)}`
      })
      const url = URL.createObjectURL(png)
      const link = document.createElement('a')
      link.href = url
      link.download = `agenda-${grupo.data}.png`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatusAcao('Imagem PNG gerada e baixada.')
    } catch (error: any) {
      setStatusAcao(error?.message || 'Não foi possível gerar a imagem da agenda.')
    }
  }

  const nomeClubeSelecionado = clubes.find((clube) => clube.id === clubeId)?.nome || 'Todos os clubes'

  function aplicarAtalho(id: AtalhoId) {
    const [inicio, fim] = intervaloDoAtalho(id)
    setPeriodo(id)
    setPeriodoAberto(false)
    setDataDe(inicio)
    setDataAte(fim)
    void atualizar(inicio, fim, clubeId)
  }

  async function aplicarPeriodo() {
    setPeriodo('periodo')
    await atualizar(dataDe, dataAte, clubeId)
    setPeriodoAberto(false)
  }

  function escolherClube(id: string) {
    setClubeId(id)
    setClubeMenuAberto(false)
    void atualizar(dataDe, dataAte, id)
  }

  return <View style={styles.container}>
    <View style={styles.heading}>
      <View style={styles.headingIcon}><Ionicons name="calendar-outline" size={18} color={colors.primary} /></View>
      <Text style={[styles.title, { flex: 1 }]}>Agenda de torneios</Text>
      {carregando ? <ActivityIndicator size="small" color={colors.primary} /> : null}
    </View>

    <View style={styles.filterBar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {ATALHOS.map((atalho) => {
          const ativo = periodo === atalho.id
          return <TouchableOpacity key={atalho.id} accessibilityRole="button" accessibilityState={{ selected: ativo }} onPress={() => aplicarAtalho(atalho.id)} style={[styles.chip, ativo && styles.chipActive]}>
            <Text style={[styles.chipText, ativo && styles.chipTextActive]}>{atalho.rotulo}</Text>
          </TouchableOpacity>
        })}
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: periodo === 'periodo', expanded: periodoAberto }} onPress={() => setPeriodoAberto((aberto) => !aberto)} style={[styles.chip, periodo === 'periodo' && styles.chipActive]}>
          <Ionicons name="calendar-outline" size={13} color={periodo === 'periodo' ? '#fff' : colors.primary} />
          <Text style={[styles.chipText, periodo === 'periodo' && styles.chipTextActive]}>{periodo === 'periodo' ? `${dataCurta(dataDe)} – ${dataCurta(dataAte)}` : 'Período'}</Text>
          <Ionicons name={periodoAberto ? 'chevron-up' : 'chevron-down'} size={12} color={periodo === 'periodo' ? '#fff' : colors.muted} />
        </TouchableOpacity>
        <View style={styles.chipDivider} />
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: clubeMenuAberto }} onPress={() => setClubeMenuAberto(true)} style={[styles.chip, clubeId !== '' && styles.chipActive]}>
          <Ionicons name="business-outline" size={13} color={clubeId ? '#fff' : colors.primary} />
          <Text numberOfLines={1} style={[styles.chipText, clubeId !== '' && styles.chipTextActive]}>{nomeClubeSelecionado}</Text>
          <Ionicons name="chevron-down" size={12} color={clubeId ? '#fff' : colors.muted} />
        </TouchableOpacity>
      </ScrollView>
      {periodoAberto ? <View style={[styles.periodPanel, desktop && styles.periodPanelDesktop]}>
        <CampoData rotulo="De" valor={dataDe} onChange={setDataDe} />
        <CampoData rotulo="Até" valor={dataAte} onChange={setDataAte} />
        <TouchableOpacity accessibilityRole="button" disabled={carregando} onPress={() => void aplicarPeriodo()} style={[styles.applyButton, carregando && styles.applyButtonDisabled]}>
          <Ionicons name="checkmark" size={15} color="#fff" />
          <Text style={styles.applyButtonText}>Aplicar</Text>
        </TouchableOpacity>
      </View> : null}
    </View>

    {erro ? <View style={styles.messageError}><Text style={styles.messageText}>{erro}</Text></View>
      : carregando ? <View style={styles.empty}><ActivityIndicator color={colors.primary} /><Text style={styles.emptyText}>Carregando torneios…</Text></View>
        : grupos.length ? <>
          {totalEncerrados && !gruposVisiveis.length ? <View style={styles.empty}><Text style={styles.emptyText}>Todos os torneios desse período já foram encerrados.</Text></View> : null}
          {totalEncerrados && !gruposVisiveis.length ? <BotaoEncerrados rotulo={botaoEncerrados.rotulo} abrir={botaoEncerrados.abrir} onPress={() => setNivelEncerrados(botaoEncerrados.proximo)} onOcultar={nivelEncerrados > 0 && botaoEncerrados.abrir ? () => setNivelEncerrados(0) : undefined} /> : null}
          {gruposVisiveis.map((grupo) => <View key={grupo.data} style={styles.group}>
          <View style={styles.groupHeading}>
            <View style={[styles.groupTitleRow, !desktop && styles.groupTitleRowMobile]}>
              <Text numberOfLines={1} style={[styles.groupTitle, !desktop && styles.groupTitleMobile]}>{grupo.rotulo}</Text>
              <View style={styles.groupCountPill}><Text style={styles.groupCount}>{grupo.torneios.length} {grupo.torneios.length === 1 ? 'torneio' : 'torneios'}</Text></View>
            </View>
            <View style={styles.dayActions}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Gerar imagem do dia" onPress={() => void gerarImagemDia(grupo)} style={[styles.shareButton, !desktop && styles.shareButtonIcon]}>
                <Ionicons name="image-outline" size={desktop ? 15 : 17} color={colors.primary} />{desktop ? <Text style={styles.shareButtonText}>Gerar imagem</Text> : null}
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Texto do dia para WhatsApp" onPress={() => abrirTextoDia(grupo)} style={[styles.shareButton, !desktop && styles.shareButtonIcon]}>
                <Ionicons name={desktop ? 'copy-outline' : 'logo-whatsapp'} size={desktop ? 15 : 17} color={colors.primary} />{desktop ? <Text style={styles.shareButtonText}>Texto para WhatsApp</Text> : null}
              </TouchableOpacity>
            </View>
          </View>
          {statusAcao && grupoAcao === grupo.data && !textoAgendaAberto ? <Text accessibilityRole="status" style={styles.actionStatus}>{statusAcao}</Text> : null}
          {grupo.data === dataBotaoEncerrados ? <BotaoEncerrados rotulo={botaoEncerrados.rotulo} abrir={botaoEncerrados.abrir} onPress={() => setNivelEncerrados(botaoEncerrados.proximo)} onOcultar={nivelEncerrados > 0 && botaoEncerrados.abrir ? () => setNivelEncerrados(0) : undefined} /> : null}
          <View style={[styles.cards, duasColunas && styles.cardsGrid]}>
            {grupo.visiveis.map((torneio) => {
              const encerrado = torneioEncerrado(torneio, agora)
              const cor = encerrado ? COR_ENCERRADO : corDoClube(torneio.clube_nome.toLowerCase(), torneio.clube_cor)
              const custos = custosDoTorneio(torneio)
              const corTexto = corClara(cor) ? '#1F2622' : '#FFFFFF'
              const corSuave = corClara(cor) ? 'rgba(31, 38, 34, 0.7)' : 'rgba(255, 255, 255, 0.78)'
              const garantido = <View style={[styles.gtdBox, desktop && styles.gtdBoxDesktop]}>
                <Text style={styles.gtdLabel}>GTD</Text>
                <Text numberOfLines={1} style={[styles.gtdValue, desktop && styles.gtdValueDesktop]}>{garantidoCurto(torneio.garantido).replace(/^GTD\s*/, '')}</Text>
              </View>
              const semAddon = torneioSemAddon(torneio)
              const total = <View style={[styles.totalBox, desktop && styles.totalBoxDesktop, semAddon && styles.semAddonBox]}>
                <Text style={[styles.totalLabel, semAddon && styles.semAddonText]}>{semAddon ? 'Buy-in' : 'Buy-in + Add-on'}</Text>
                <Text numberOfLines={1} style={[styles.totalValue, desktop && styles.totalValueDesktop, semAddon && styles.semAddonText]}>{moeda(torneio.buyin_total)}</Text>
              </View>
              const abrirDetalhe = () => { retornoDaAgendaPendente = true; navigation.navigate('DetalheTorneio', { torneioId: torneio.id }) }
              if (!desktop) return <TouchableOpacity key={torneio.id} accessibilityRole="button" accessibilityLabel={`Abrir detalhes de ${torneio.nome}`} onPress={abrirDetalhe} style={[styles.card, styles.cardMobile, encerrado && styles.cardEncerrado]}>
                <View style={[styles.timeBox, styles.timeBoxMobile, { backgroundColor: cor }]}>
                  <View style={[styles.clubSidePill, { backgroundColor: corTexto }]}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.clubSideName, { color: cor }]}>{torneio.clube_nome}</Text>
                  </View>
                  <Text style={[styles.lateTag, { color: corSuave }]}>LATE</Text>
                  <Text style={[styles.timeValue, { color: corTexto }]}>{horaCurta(torneio.hora_late)}</Text>
                  <Text style={[styles.startText, { color: corSuave }]}>Início {horaCurta(torneio.hora_inicio)}</Text>
                </View>
                <View style={styles.cardMainMobile}>
                  <Text numberOfLines={1} style={[styles.tournamentName, styles.textCenter]}>{torneio.nome}</Text>
                  <View style={styles.valuesBoxMobile}>
                    <View style={styles.valueColMobile}>
                      <Text style={styles.totalLabel}>Garantido</Text>
                      <Text numberOfLines={1} style={[styles.gtdValue, styles.valueMobileSize]}>{garantidoCurto(torneio.garantido).replace(/^GTD\s*/, '')}</Text>
                    </View>
                    <View style={styles.valuesBoxDivider} />
                    <View style={[styles.valueColMobile, semAddon && styles.semAddonBox, semAddon && styles.semAddonBoxMobile]}>
                      <Text style={[styles.totalLabel, semAddon && styles.semAddonText]}>{semAddon ? 'Buy-in' : 'Buy-in + Add-on'}</Text>
                      <Text numberOfLines={1} style={[styles.totalValue, styles.valueMobileSize, semAddon && styles.semAddonText]}>{moeda(torneio.buyin_total)}</Text>
                    </View>
                  </View>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.costLineMobile, styles.textCenter]}>
                    {custos.length ? custos.map((custo, indice) => <Text key={custo.rotulo}>
                      {indice > 0 ? <Text style={styles.costLabel}>  ·  </Text> : null}
                      <Text style={styles.costLabel}>{custo.rotulo} </Text>
                      <Text style={styles.costValue}>{custo.valor}</Text>
                      {custo.extra ? <Text style={styles.costExtra}> ({custo.extra})</Text> : null}
                    </Text>) : <Text style={styles.costLabel}>Sem detalhes de valores</Text>}
                  </Text>
                </View>
              </TouchableOpacity>
              return <TouchableOpacity key={torneio.id} accessibilityRole="button" accessibilityLabel={`Abrir detalhes de ${torneio.nome}`} onPress={abrirDetalhe} style={[styles.card, duasColunas && styles.cardGrid, encerrado && styles.cardEncerrado, { borderLeftColor: cor }]}>
                <View style={[styles.timeBox, desktop && styles.timeBoxDesktop, { backgroundColor: cor }]}>
                  <Text style={[styles.lateTag, { color: corSuave }]}>LATE</Text>
                  <Text style={[styles.timeValue, desktop && styles.timeValueDesktop, { color: corTexto }]}>{horaCurta(torneio.hora_late)}</Text>
                  <Text style={[styles.startText, { color: corSuave }]}>Início {horaCurta(torneio.hora_inicio)}</Text>
                </View>
                <View style={[styles.cardMain, desktop && styles.cardMainDesktop]}>
                  <Text numberOfLines={desktop ? 1 : 2} style={[styles.tournamentName, desktop && styles.tournamentNameDesktop]}>{torneio.nome}</Text>
                  <View style={styles.metaRow}>
                    <View style={[styles.clubChip, { backgroundColor: cor }]}>
                      <Text numberOfLines={1} style={[styles.clubChipText, { color: corTexto }]}>{torneio.clube_nome}</Text>
                    </View>
                    {custos.map((custo) => <Text key={custo.rotulo} style={styles.costItem}>
                      <Text style={styles.costLabel}>{custo.rotulo} </Text>
                      <Text style={styles.costValue}>{custo.valor}</Text>
                      {custo.extra ? <Text style={styles.costExtra}> ({custo.extra})</Text> : null}
                    </Text>)}
                  </View>
                </View>
                {desktop && garantido}
                {desktop && total}
                {desktop && <Ionicons name="chevron-forward" size={16} color={colors.muted} style={styles.chevron} />}
              </TouchableOpacity>
            })}
          </View>
        </View>)}
        </>
          : <View style={styles.empty}><Ionicons name="calendar-clear-outline" size={25} color={colors.muted} /><Text style={styles.emptyText}>Nenhum torneio encontrado nesse período.</Text></View>}

    <Modal transparent visible={textoAgendaAberto} animationType="fade" onRequestClose={() => setTextoAgendaAberto(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeading}>
            <Text style={styles.modalTitle}>Compartilhar agenda no WhatsApp</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fechar" onPress={() => setTextoAgendaAberto(false)} style={styles.modalDismiss}><Ionicons name="close" size={19} color={colors.muted} /></TouchableOpacity>
          </View>
          <Text style={styles.label}>Texto dos torneios do dia</Text>
          <TextInput multiline editable={false} value={textoAgenda} style={styles.shareTextArea} textAlignVertical="top" />
          <View style={styles.modalActions}>
            <TouchableOpacity accessibilityRole="button" onPress={() => void copiarTextoAgenda()} style={styles.secondaryAction}><Ionicons name="copy-outline" size={15} color={colors.primary} /><Text style={styles.secondaryActionText}>Copiar texto</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => void abrirWhatsApp()} style={styles.primaryAction}><Ionicons name="logo-whatsapp" size={15} color="#fff" /><Text style={styles.primaryActionText}>Abrir WhatsApp</Text></TouchableOpacity>
          </View>
          {statusAcao ? <Text accessibilityRole="status" style={styles.actionStatus}>{statusAcao}</Text> : null}
        </View>
      </View>
    </Modal>

    <Modal transparent visible={clubeMenuAberto} animationType="fade" onRequestClose={() => setClubeMenuAberto(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Filtrar por clube</Text>
          <TouchableOpacity style={styles.clubOption} onPress={() => escolherClube('')}><Text style={styles.clubOptionText}>Todos os clubes</Text></TouchableOpacity>
          {clubes.map((clube) => <TouchableOpacity key={clube.id} style={styles.clubOption} onPress={() => escolherClube(clube.id)}><Text style={styles.clubOptionText}>{clube.nome}</Text></TouchableOpacity>)}
          <TouchableOpacity style={styles.modalClose} onPress={() => setClubeMenuAberto(false)}><Text style={styles.modalCloseText}>Fechar</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  </View>
}

const styles = {
  container: { gap: 14, paddingBottom: 12 } as const,
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 } as const,
  headingIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#E4EEE6', alignItems: 'center', justifyContent: 'center' } as const,
  title: { fontSize: 17, fontWeight: '800' as const, color: colors.text },
  label: { fontSize: 11, fontWeight: '700' as const, color: colors.textSecondary },
  filterBar: { gap: 8 } as const,
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 1 } as const,
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface } as const,
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary } as const,
  chipText: { color: colors.text, fontSize: 12, fontWeight: '700' as const, maxWidth: 150 },
  chipTextActive: { color: '#fff' } as const,
  chipDivider: { width: 1, height: 20, marginHorizontal: 2, backgroundColor: colors.border } as const,
  periodPanel: { gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface } as const,
  periodPanelDesktop: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'flex-start', minWidth: 560 } as const,
  dateField: { flex: 1, minWidth: 150, gap: 4 } as const,
  dateControl: { flexDirection: 'row', alignItems: 'center', height: 38, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.background, overflow: 'hidden' } as const,
  dateStep: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' } as const,
  dateInput: { flex: 1, minWidth: 0, height: 38, paddingHorizontal: 6, color: colors.text, fontSize: 13, fontWeight: '600' as const, textAlign: 'center' as const } as const,
  applyButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.primary } as const,
  applyButtonDisabled: { opacity: 0.7 },
  applyButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' as const },
  group: { gap: 8, marginTop: 4 },
  groupHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, paddingLeft: 10, borderLeftWidth: 4, borderLeftColor: colors.primary } as const,
  dayActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 7 } as const,
  groupTitle: { color: colors.primary, fontSize: 16, fontWeight: '900' as const, textTransform: 'uppercase' as const, letterSpacing: 0.4 },
  actionStatus: { color: colors.muted, fontSize: 11, paddingVertical: 3 } as const,
  shareButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface } as const,
  shareButtonText: { color: colors.primary, fontSize: 10, fontWeight: '700' as const },
  groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 } as const,
  groupTitleRowMobile: { flex: 1, minWidth: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 4 } as const,
  groupTitleMobile: { fontSize: 14, letterSpacing: 0.2 } as const,
  groupCountPill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20, backgroundColor: colors.primary } as const,
  shareButtonIcon: { width: 36, height: 36, paddingHorizontal: 0, paddingVertical: 0, justifyContent: 'center', borderRadius: 18 } as const,
  groupCount: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' as const },
  cards: { gap: 6 },
  cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 0, rowGap: 6 } as const,
  cardMobile: { height: 122 } as const,
  encerradosButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 36, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderFocus, borderRadius: 10, backgroundColor: colors.primaryLight } as const,
  encerradosRow: { flexDirection: 'row', gap: 8 } as const,
  encerradosButtonFlex: { flex: 1, minWidth: 0, paddingHorizontal: 6 } as const,
  encerradosButtonText: { color: colors.primary, fontSize: 12, fontWeight: '700' as const },
  cardEncerrado: { opacity: 0.55, backgroundColor: '#F1F2F0' } as const,
  timeBoxMobile: { width: 90, gap: 1, paddingVertical: 8, paddingHorizontal: 5 } as const,
  clubSidePill: { maxWidth: '100%', marginBottom: 5, paddingHorizontal: 5, paddingVertical: 3, borderRadius: 6 } as const,
  clubSideName: { fontSize: 12, lineHeight: 14, fontWeight: '900' as const, textAlign: 'center' as const },
  cardMainMobile: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 9 } as const,
  textCenter: { textAlign: 'center' as const },
  valuesBoxMobile: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: '#FAF8F1' } as const,
  valueColMobile: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 4 } as const,
  valuesBoxDivider: { width: 1, marginVertical: 2, backgroundColor: colors.border } as const,
  valueMobileSize: { fontSize: 17 } as const,
  costLineMobile: { fontSize: 11 } as const,
  cardGrid: { width: '49.6%' } as const,
  card: { flexDirection: 'row', alignItems: 'stretch', borderWidth: 1, borderColor: colors.border, borderLeftWidth: 0, borderRadius: 10, backgroundColor: colors.surface, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 3, elevation: 1 } as const,
  timeBox: { width: 68, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4 } as const,
  timeBoxDesktop: { width: 84 } as const,
  timeValue: { color: colors.text, fontSize: 17, fontWeight: '800' as const, fontVariant: ['tabular-nums'] as any },
  timeValueDesktop: { fontSize: 20 } as const,
  lateTag: { color: colors.muted, fontSize: 8, fontWeight: '800' as const, letterSpacing: 1 },
  startText: { color: colors.muted, fontSize: 10, fontWeight: '600' as const },
  cardMain: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10 } as const,
  cardMainDesktop: { paddingHorizontal: 16, gap: 7 } as const,
  tournamentName: { color: colors.text, fontSize: 14, lineHeight: 18, fontWeight: '800' as const },
  tournamentNameDesktop: { fontSize: 15 } as const,
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4 } as const,
  clubChip: { maxWidth: 180, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 } as const,
  clubChipText: { fontSize: 10, fontWeight: '800' as const, letterSpacing: 0.3 },
  costItem: { fontSize: 11 } as const,
  costLabel: { color: colors.muted, fontSize: 11 } as const,
  costValue: { color: colors.text, fontSize: 11, fontWeight: '700' as const },
  costExtra: { color: colors.income, fontSize: 10, fontWeight: '600' as const },
  gtdBox: { flexDirection: 'row', alignItems: 'baseline', gap: 5 } as const,
  gtdBoxDesktop: { width: 116, flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', gap: 1, paddingHorizontal: 14, borderLeftWidth: 1, borderLeftColor: colors.border } as const,
  gtdLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, letterSpacing: 0.8 },
  gtdValue: { color: colors.primary, fontSize: 16, fontWeight: '800' as const },
  gtdValueDesktop: { fontSize: 22 } as const,
  totalBox: { alignItems: 'flex-end', gap: 1 } as const,
  semAddonBox: { backgroundColor: '#FDEFD9' } as const,
  semAddonBoxMobile: { marginVertical: -4, marginRight: 2, paddingVertical: 4, borderRadius: 8 } as const,
  semAddonText: { color: COR_SEM_ADDON } as const,
  totalBoxDesktop: { width: 128, justifyContent: 'center', paddingHorizontal: 14, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: '#FAF8F1' } as const,
  totalLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, textTransform: 'uppercase' as const, letterSpacing: 0.4 },
  totalValue: { color: colors.text, fontSize: 14, fontWeight: '800' as const },
  totalValueDesktop: { fontSize: 16 } as const,
  chevron: { alignSelf: 'center', marginHorizontal: 6 } as const,
  empty: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 } as const,
  emptyText: { color: colors.muted, fontSize: 12, textAlign: 'center' as const },
  messageError: { padding: 12, borderWidth: 1, borderColor: '#F1B4B4', borderRadius: 10, backgroundColor: '#FEF2F2' } as const,
  messageText: { color: '#B42318', fontSize: 12 },
  modalBackdrop: { flex: 1, padding: 22, backgroundColor: '#0007', justifyContent: 'center' } as const,
  modalCard: { maxHeight: '75%' as const, padding: 16, gap: 5, borderRadius: 14, backgroundColor: colors.surface },
  modalTitle: { marginBottom: 8, color: colors.text, fontSize: 15, fontWeight: '800' as const },
  modalHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 } as const,
  modalDismiss: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 17 } as const,
  shareTextArea: { minHeight: 190, maxHeight: 360, padding: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, backgroundColor: colors.background, fontSize: 13, lineHeight: 20 } as const,
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 9 } as const,
  secondaryAction: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface } as const,
  secondaryActionText: { color: colors.primary, fontSize: 11, fontWeight: '700' as const },
  primaryAction: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 8, backgroundColor: colors.primary } as const,
  primaryActionText: { color: '#fff', fontSize: 11, fontWeight: '700' as const },
  clubOption: { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  clubOptionText: { color: colors.text, fontSize: 13, fontWeight: '600' as const },
  modalClose: { alignSelf: 'flex-end', marginTop: 10, padding: 8 } as const,
  modalCloseText: { color: colors.primary, fontSize: 12, fontWeight: '800' as const }
}
