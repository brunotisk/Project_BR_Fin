import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigation } from '@react-navigation/native'
import { ActivityIndicator, Linking, Modal, Share, Text, TextInput, TouchableOpacity, View } from 'react-native'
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
const dataHoje = () => dataISO(new Date())
const dataMaisDias = (dias: number) => { const data = new Date(); data.setDate(data.getDate() + dias); return dataISO(data) }
const horaCurta = (valor?: string | null) => valor ? String(valor).slice(0, 5) : '—'
const moeda = (valor?: number | string | null) => valor === null || valor === undefined || valor === ''
  ? '—'
  : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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

function corDoClube(nome: string, corConfigurada?: string | null) {
  if (corConfigurada && /^#[\da-fA-F]{6}$/.test(corConfigurada)) return corConfigurada
  const nomeNormalizado = nome.toLowerCase()
  return nomeNormalizado.includes('monte') ? '#D8A83E' : nomeNormalizado.includes('h2') ? '#9A70BD' : colors.primary
}

function escaparSvg(valor: string) {
  return valor.replace(/[&<>"']/g, (caractere) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[caractere] || caractere)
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
    linhas.push(`💰 Total (buy-in + add-on): ${moeda(torneio.buyin_total)}`, '')
  }
  return linhas.join('\n').trim()
}

export function PokerAgenda() {
  const navigation = useNavigation<any>()
  const { modo } = useLayoutMode()
  const desktop = modo === 'desktop'
  const [clubes, setClubes] = useState<ClubeAgenda[]>([])
  const [torneios, setTorneios] = useState<TorneioAgenda[]>([])
  const [dataDe, setDataDe] = useState(dataHoje())
  const [dataAte, setDataAte] = useState(dataMaisDias(30))
  const [clubeId, setClubeId] = useState('')
  const [clubeMenuAberto, setClubeMenuAberto] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [textoAgenda, setTextoAgenda] = useState('')
  const [textoAgendaAberto, setTextoAgendaAberto] = useState(false)
  const [statusAcao, setStatusAcao] = useState('')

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
        await carregarTorneios(dataHoje(), dataMaisDias(30), '')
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

  function abrirTextoDia(grupo: (typeof grupos)[number]) {
    setTextoAgenda(textoDoDia(grupo))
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
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      setStatusAcao('A geração de imagem está disponível na versão web do app.')
      return
    }
    setStatusAcao('Gerando imagem…')
    try {
      const largura = 1200
      const colunas = [216, 431, 283, 270]
      const topo = 92
      const alturaCartao = 148
      const altura = topo + grupo.torneios.length * alturaCartao + 28
      const acumuladas = [0, colunas[0], colunas[0] + colunas[1], colunas[0] + colunas[1] + colunas[2]]
      const linhas = grupo.torneios.map((torneio, indice) => {
        const y = topo + indice * alturaCartao
        const clube = torneio.clube_nome.toLowerCase()
        const cor = corDoClube(clube, torneio.clube_cor)
        const texto = (x: number, ty: number, conteudo: string, tamanho = 17, peso = 500, fill = '#39443F') => `<text x="${x}" y="${ty}" font-family="Arial,sans-serif" font-size="${tamanho}" font-weight="${peso}" fill="${fill}">${escaparSvg(conteudo)}</text>`
        const box = `<rect x="0.5" y="${y + 0.5}" width="1199" height="137" rx="12" fill="#fff" stroke="#DCE3DE"/><path d="M6 ${y + 1}v136" stroke="${cor}" stroke-width="6"/>`
        const grid = [1, 2, 3].map((n) => `<path d="M${acumuladas[n]} ${y + 1}v136" stroke="#E3E8E4"/>`).join('')
        const gtd = texto(108, y + 64, garantidoCurto(torneio.garantido), 29, 700, '#000000')
        const nome = torneio.nome.length > 36 ? `${torneio.nome.slice(0, 35)}…` : torneio.nome
        const clubeLabel = torneio.clube_nome.length > 36 ? `${torneio.clube_nome.slice(0, 35)}…` : torneio.clube_nome
        const info = [
          torneio.buyin_valor !== null && torneio.buyin_valor !== undefined ? `Buy-in${torneio.buyin_promo_valor != null ? ` (Promo. ${moeda(torneio.buyin_promo_valor)})` : ''}: ${moeda(torneio.buyin_valor)}` : '',
          torneio.addon_valor != null ? `Add-on: ${moeda(torneio.addon_valor)}` : '',
          torneio.taxa_valor != null ? `Taxa: ${moeda(torneio.taxa_valor)}` : '',
          torneio.bonus_chip_valor != null ? `Bônus chip: ${moeda(torneio.bonus_chip_valor)}` : ''
        ].filter(Boolean)
        const custos = info.map((linha, i) => texto(acumuladas[2] + 18, y + 34 + i * 25, linha, 15, 500)).join('')
        const blocoClube = `<rect x="${acumuladas[1] + 8}" y="${y + 8}" width="${colunas[1] - 16}" height="120" rx="10" fill="${corComOpacidade(cor, 0.18)}" stroke="${corComOpacidade(cor, 0.85)}"/>`
        return `${box}${grid}<rect x="7" y="${y + 1}" width="${colunas[0] - 7}" height="136" fill="#F3F6F3"/>${blocoClube}${gtd}${texto(acumuladas[1] + 20, y + 37, nome, 18, 700, '#202923')}${texto(acumuladas[1] + 20, y + 68, clubeLabel, 14, 600, cor)}${texto(acumuladas[1] + 20, y + 98, `Início: ${horaCurta(torneio.hora_inicio)}`, 14)}${custos}${texto(acumuladas[3] + 18, y + 46, 'BUY-IN + ADD-ON', 13, 700)}${texto(acumuladas[3] + 18, y + 75, moeda(torneio.buyin_total), 21, 700, '#000000')}${texto(acumuladas[3] + 18, y + 113, `Late até: ${horaCurta(torneio.hora_late)}`, 16, 700, '#202923')}`
      }).join('')
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}"><rect width="100%" height="100%" fill="#F5F7F5"/><text x="12" y="36" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#173F35">AGENDA DE TORNEIOS</text><text x="12" y="67" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#606C65">${escaparSvg(grupo.rotulo.toLocaleUpperCase('pt-BR'))}</text>${linhas}</svg>`
      const imagem = new Image()
      const png = await new Promise<Blob>((resolve, reject) => {
        imagem.onload = () => {
          const canvas = document.createElement('canvas')
          canvas.width = largura
          canvas.height = altura
          const contexto = canvas.getContext('2d')
          if (!contexto) return reject(new Error('Não foi possível preparar a imagem.'))
          contexto.drawImage(imagem, 0, 0)
          canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem para PNG.')), 'image/png')
        }
        imagem.onerror = () => reject(new Error('Não foi possível gerar a imagem da agenda.'))
        imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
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

  return <View style={styles.container}>
    <View style={styles.heading}>
      <View style={styles.headingIcon}><Ionicons name="calendar-outline" size={18} color={colors.primary} /></View>
      <View style={{ flex: 1 }}><Text style={styles.title}>Agenda de torneios</Text><Text style={styles.subtitle}>Torneios publicados no NHOST_FIN, agrupados por data.</Text></View>
    </View>

    <View style={[styles.filters, desktop && styles.filtersDesktop]}>
      <View style={styles.filterField}>
        <Text style={styles.label}>Data inicial</Text>
        <TextInput value={dataDe} onChangeText={setDataDe} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" style={styles.input} accessibilityLabel="Data inicial" />
      </View>
      <View style={styles.filterField}>
        <Text style={styles.label}>Data final</Text>
        <TextInput value={dataAte} onChangeText={setDataAte} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" style={styles.input} accessibilityLabel="Data final" />
      </View>
      <View style={styles.filterField}>
        <Text style={styles.label}>Clube</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: clubeMenuAberto }} onPress={() => setClubeMenuAberto(true)} style={styles.clubSelect}>
          <Text numberOfLines={1} style={styles.clubSelectText}>{nomeClubeSelecionado}</Text><Ionicons name="chevron-down" size={16} color={colors.muted} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity accessibilityRole="button" disabled={carregando} onPress={() => void atualizar()} style={[styles.applyButton, carregando && styles.applyButtonDisabled]}>
        {carregando ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="search-outline" size={16} color="#fff" />}
        <Text style={styles.applyButtonText}>{carregando ? 'Carregando' : 'Filtrar agenda'}</Text>
      </TouchableOpacity>
    </View>

    {erro ? <View style={styles.messageError}><Text style={styles.messageText}>{erro}</Text></View>
      : carregando ? <View style={styles.empty}><ActivityIndicator color={colors.primary} /><Text style={styles.emptyText}>Carregando torneios…</Text></View>
        : grupos.length ? grupos.map((grupo) => <View key={grupo.data} style={styles.group}>
          <View style={styles.groupHeading}>
            <Text style={styles.groupTitle}>{grupo.rotulo}</Text>
            <View style={styles.dayActions}>
              <TouchableOpacity accessibilityRole="button" onPress={() => void gerarImagemDia(grupo)} style={styles.shareButton}>
                <Ionicons name="image-outline" size={15} color={colors.primary} /><Text style={styles.shareButtonText}>Gerar imagem</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => abrirTextoDia(grupo)} style={styles.shareButton}>
                <Ionicons name="copy-outline" size={15} color={colors.primary} /><Text style={styles.shareButtonText}>Texto para WhatsApp</Text>
              </TouchableOpacity>
            </View>
          </View>
          {statusAcao ? <Text accessibilityRole="status" style={styles.actionStatus}>{statusAcao}</Text> : null}
          <View style={styles.cards}>
            {grupo.torneios.map((torneio) => {
              const nome = torneio.clube_nome.toLowerCase()
              const cor = corDoClube(nome, torneio.clube_cor)
              return <TouchableOpacity key={torneio.id} accessibilityRole="button" accessibilityLabel={`Abrir detalhes de ${torneio.nome}`} onPress={() => navigation.navigate('DetalheTorneio', { torneioId: torneio.id })} style={[styles.card, { borderLeftColor: cor }, desktop && styles.cardDesktop]}>
                <View style={[styles.cardColumn, desktop && styles.desktopCardPadding, styles.guaranteeColumn, desktop && styles.cardDesktopColumn, desktop && styles.guaranteeDesktopColumn]}>
                  <Text style={styles.guaranteeLabel}>Garantido</Text><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.guaranteeValue, desktop && styles.guaranteeDesktopText]}>{garantidoCurto(torneio.garantido)}</Text>
                </View>
                <View style={[styles.cardColumn, desktop && styles.desktopCardPadding, styles.tournamentColumn, desktop && styles.cardDesktopColumn, desktop && styles.tournamentDesktopColumn]}>
                  <View style={[styles.tournamentInfoBox, { backgroundColor: corComOpacidade(cor, 0.18), borderColor: corComOpacidade(cor, 0.85) }]}>
                    <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tournamentName, desktop && styles.tournamentDesktopName]}>{torneio.nome}</Text>
                    <Text style={[styles.clubTag, { color: cor, borderColor: corComOpacidade(cor, 0.9), backgroundColor: corComOpacidade(cor, 0.18) }]}>{torneio.clube_nome}</Text>
                    <Text style={[styles.startTime, desktop && styles.desktopSecondaryText]}>Início: {horaCurta(torneio.hora_inicio)}</Text>
                  </View>
                </View>
                <View style={[styles.cardColumn, desktop && styles.desktopCardPadding, styles.costColumn, desktop && styles.cardDesktopColumn, desktop && styles.costDesktopColumn]}>
                  {torneio.buyin_valor !== null && torneio.buyin_valor !== undefined && <View style={styles.infoRow}><Text style={styles.infoLabel}>{torneio.buyin_promo_valor !== null && torneio.buyin_promo_valor !== undefined ? `Buy-in (Promo. ${moeda(torneio.buyin_promo_valor)})` : 'Buy-in'}</Text><Text style={styles.infoValue}>{moeda(torneio.buyin_valor)}</Text></View>}
                  {torneio.addon_valor !== null && torneio.addon_valor !== undefined && <View style={styles.infoRow}><Text style={styles.infoLabel}>Add-on</Text><Text style={styles.infoValue}>{moeda(torneio.addon_valor)}</Text></View>}
                  {torneio.taxa_valor !== null && torneio.taxa_valor !== undefined && <View style={styles.infoRow}><Text style={styles.infoLabel}>Taxa</Text><Text style={styles.infoValue}>{moeda(torneio.taxa_valor)}</Text></View>}
                  {torneio.bonus_chip_valor !== null && torneio.bonus_chip_valor !== undefined && <View style={styles.infoRow}><Text style={styles.infoLabel}>Bônus chip</Text><Text style={styles.infoValue}>{moeda(torneio.bonus_chip_valor)}</Text></View>}
                </View>
                <View style={[styles.cardColumn, desktop && styles.desktopCardPadding, styles.totalColumn, desktop && styles.cardDesktopColumn, desktop && styles.totalDesktopColumn]}>
                  <View style={styles.totalRow}><Text style={styles.totalLabel}>Buy-in + Add-on</Text><Text style={styles.totalValue}>{moeda(torneio.buyin_total)}</Text></View>
                  <View style={styles.lateRow}><Text style={styles.lateLabel}>Late até</Text><Text style={styles.lateValue}>{horaCurta(torneio.hora_late)}</Text></View>
                </View>
              </TouchableOpacity>
            })}
          </View>
        </View>)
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
          <TouchableOpacity style={styles.clubOption} onPress={() => { setClubeId(''); setClubeMenuAberto(false) }}><Text style={styles.clubOptionText}>Todos os clubes</Text></TouchableOpacity>
          {clubes.map((clube) => <TouchableOpacity key={clube.id} style={styles.clubOption} onPress={() => { setClubeId(clube.id); setClubeMenuAberto(false) }}><Text style={styles.clubOptionText}>{clube.nome}</Text></TouchableOpacity>)}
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
  subtitle: { fontSize: 11, color: colors.muted, marginTop: 2 },
  filters: { gap: 10, padding: 12, backgroundColor: colors.surface, borderRadius: 13, borderWidth: 1, borderColor: colors.border } as const,
  filtersDesktop: { flexDirection: 'row', alignItems: 'flex-end' } as const,
  filterField: { flex: 1, minWidth: 112, gap: 4 } as const,
  label: { fontSize: 11, fontWeight: '700' as const, color: colors.textSecondary },
  input: { minHeight: 40, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, backgroundColor: colors.background, fontSize: 12 } as const,
  clubSelect: { minHeight: 40, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 } as const,
  clubSelectText: { flex: 1, fontSize: 12, fontWeight: '600' as const, color: colors.text },
  applyButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.primary } as const,
  applyButtonDisabled: { opacity: 0.7 },
  applyButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' as const },
  group: { gap: 8, marginTop: 4 },
  groupHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  dayActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 } as const,
  groupTitle: { color: colors.textSecondary, fontSize: 13, fontWeight: '800' as const, textTransform: 'uppercase' as const, letterSpacing: 0.4 },
  actionStatus: { color: colors.muted, fontSize: 11, paddingVertical: 3 } as const,
  shareButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface } as const,
  shareButtonText: { color: colors.primary, fontSize: 10, fontWeight: '700' as const },
  cards: { gap: 9 },
  card: { borderWidth: 1, borderColor: colors.border, borderLeftWidth: 5, borderRadius: 13, backgroundColor: colors.surface, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 } as const,
  cardDesktop: { flexDirection: 'row', alignItems: 'stretch', minHeight: 112 } as const,
  cardColumn: { minWidth: 0, paddingHorizontal: 13, paddingVertical: 11, gap: 6 } as const,
  cardDesktopColumn: { justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.border } as const,
  guaranteeColumn: { backgroundColor: '#F3F6F3' },
  guaranteeDesktopColumn: { flex: 0.8, alignItems: 'center' } as const,
  desktopCardPadding: { paddingHorizontal: 20, paddingVertical: 16 } as const,
  guaranteeDesktopText: { fontSize: 38 } as const,
  guaranteeLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  guaranteeValue: { color: '#000000', fontSize: 21, fontWeight: '800' as const },
  tournamentColumn: { gap: 5 },
  tournamentDesktopColumn: { flex: 1.6 } as const,
  tournamentInfoBox: { flex: 1, minHeight: 76, justifyContent: 'center', gap: 5, padding: 10, borderWidth: 1, borderRadius: 10 } as const,
  tournamentDesktopName: { fontSize: 16, lineHeight: 19 } as const,
  tournamentName: { color: colors.text, fontSize: 14, lineHeight: 18, fontWeight: '800' as const },
  clubTag: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3, fontSize: 10, fontWeight: '700' as const, overflow: 'hidden' as const },
  startTime: { color: colors.muted, fontSize: 11 },
  desktopSecondaryText: { fontSize: 14 } as const,
  costColumn: { gap: 4 },
  costDesktopColumn: { flex: 1.05 } as const,
  infoRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 } as const,
  infoLabel: { flex: 1, color: colors.muted, fontSize: 10 },
  infoValue: { color: colors.text, fontSize: 11, fontWeight: '700' as const },
  totalColumn: { gap: 8 },
  totalDesktopColumn: { flex: 1 } as const,
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 } as const,
  totalLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, textTransform: 'uppercase' as const },
  totalValue: { color: '#000000', fontSize: 16, fontWeight: '800' as const },
  lateRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7, backgroundColor: '#F5EDDF' } as const,
  lateLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, textTransform: 'uppercase' as const },
  lateValue: { color: colors.text, fontSize: 13, fontWeight: '800' as const },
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
  modalClose: { alignSelf: 'flex-end', marginTop: 10, padding: 8 },
  modalCloseText: { color: colors.primary, fontSize: 12, fontWeight: '800' as const }
}
