import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import { getCardData } from '../utils/ploEquity'
import {
  corrigirRanking,
  gerarRodadaRanking,
  RANKING_NUM_MAOS,
  RANKING_TOLERANCIA,
  RANKING_TOTAL_RODADAS,
  RankingCorrecao,
  RankingGame,
  RankingRodada
} from '../utils/pokerRanking'

const JOGOS: { id: RankingGame; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'holdem', label: "Texas Hold'em", sub: '2 cartas por mão', icon: 'diamond-outline' },
  { id: 'plo5', label: 'Omaha 5 (PLO5)', sub: '5 cartas por mão', icon: 'layers-outline' }
]

const VERDE = '#16A34A'
const VERMELHO = '#DC2626'

type Fase = 'inicio' | 'jogando' | 'fim'

function Carta({ cardId, pequena }: { cardId: number; pequena?: boolean }) {
  const card = getCardData(cardId)
  return (
    <View style={[styles.carta, pequena && styles.cartaPequena]}>
      <Text style={[styles.cartaRank, pequena && styles.cartaRankPequena, { color: card.color }]}>{card.rank}</Text>
      <Text style={[styles.cartaNaipe, pequena && styles.cartaNaipePequena, { color: card.color }]}>{card.symbol}</Text>
    </View>
  )
}

function formatarTempo(ms: number) {
  const totalSeg = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(totalSeg / 60)).padStart(2, '0')}:${String(totalSeg % 60).padStart(2, '0')}`
}

function formatarPct(valor: number) {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

export function PokerRanking({ onEmJogoChange }: { onEmJogoChange?: (emJogo: boolean) => void } = {}) {
  const [fase, setFase] = useState<Fase>('inicio')

  // Durante o jogo (e na tela de resultado) a aba esconde o cabeçalho; volta ao clicar em Sair/Trocar jogo.
  useEffect(() => {
    onEmJogoChange?.(fase !== 'inicio')
  }, [fase, onEmJogoChange])
  useEffect(() => () => onEmJogoChange?.(false), [onEmJogoChange])
  const [jogo, setJogo] = useState<RankingGame>('holdem')
  const [rodadas, setRodadas] = useState<(RankingRodada | undefined)[]>([])
  const [indice, setIndice] = useState(0)
  const [ordem, setOrdem] = useState<number[]>([])
  const [correcao, setCorrecao] = useState<RankingCorrecao | null>(null)
  const [historico, setHistorico] = useState<RankingCorrecao[]>([])
  const [inicioMs, setInicioMs] = useState(0)
  const [fimMs, setFimMs] = useState<number | null>(null)
  const [agoraMs, setAgoraMs] = useState(Date.now())

  const sessaoRef = useRef(0)
  const gerandoRef = useRef<Set<number>>(new Set())

  const rodada = rodadas[indice]

  useEffect(() => {
    if (fase !== 'jogando') return
    const intervalo = setInterval(() => setAgoraMs(Date.now()), 1000)
    return () => clearInterval(intervalo)
  }, [fase])

  // Gera a rodada atual e adianta a próxima em segundo plano (mesmo esquema do Quiz).
  useEffect(() => {
    if (fase !== 'jogando') return
    const sessao = sessaoRef.current
    const alvo = rodadas[indice] ? indice + 1 : indice
    if (alvo >= RANKING_TOTAL_RODADAS || rodadas[alvo] || gerandoRef.current.has(alvo)) return
    gerandoRef.current.add(alvo)
    const timer = setTimeout(() => {
      if (sessaoRef.current !== sessao) return
      const nova = gerarRodadaRanking(jogo)
      gerandoRef.current.delete(alvo)
      if (sessaoRef.current !== sessao) return
      setRodadas((anteriores) => {
        const proximas = [...anteriores]
        proximas[alvo] = nova
        return proximas
      })
    }, alvo === indice ? 30 : 350)
    return () => {
      clearTimeout(timer)
      gerandoRef.current.delete(alvo)
    }
  }, [fase, indice, rodadas, jogo])

  const iniciar = (jogoEscolhido: RankingGame) => {
    sessaoRef.current++
    gerandoRef.current = new Set()
    setJogo(jogoEscolhido)
    setRodadas([])
    setIndice(0)
    setOrdem([])
    setCorrecao(null)
    setHistorico([])
    const agora = Date.now()
    setInicioMs(agora)
    setAgoraMs(agora)
    setFimMs(null)
    setFase('jogando')
  }

  const sair = () => {
    sessaoRef.current++
    gerandoRef.current = new Set()
    setFase('inicio')
  }

  // Toque escolhe a próxima posição; tocar numa mão já escolhida tira ela (e as seguintes andam uma casa).
  const tocarMao = (idx: number) => {
    if (correcao) return
    setOrdem((atual) => (atual.includes(idx) ? atual.filter((i) => i !== idx) : [...atual, idx]))
  }

  const conferir = () => {
    if (!rodada || ordem.length !== RANKING_NUM_MAOS) return
    const resultado = corrigirRanking(rodada, ordem)
    setCorrecao(resultado)
    setHistorico((h) => [...h, resultado])
  }

  const avancar = () => {
    if (indice + 1 >= RANKING_TOTAL_RODADAS) {
      setFimMs(Date.now())
      setFase('fim')
      return
    }
    setIndice((i) => i + 1)
    setOrdem([])
    setCorrecao(null)
  }

  const nomeJogo = JOGOS.find((j) => j.id === jogo)?.label ?? ''
  const perfeitas = historico.filter((h) => h.perfeita).length

  if (fase === 'inicio') {
    return (
      <View style={styles.container}>
        <View style={styles.introCard}>
          <View style={styles.introIcon}>
            <Ionicons name="podium-outline" size={26} color={colors.primary} />
          </View>
          <Text style={styles.titulo}>Ranking de mãos</Text>
          <Text style={styles.introTexto}>
            {RANKING_TOTAL_RODADAS} rodadas com {RANKING_NUM_MAOS} mãos iniciais cada. Ordene da mais forte para a mais fraca. A força é a
            equidade de cada mão se as {RANKING_NUM_MAOS} fossem all-in no pré-flop, simulada com o mesmo cálculo da aba Odds.
          </Text>
          <Text style={styles.secaoLabel}>Escolha o jogo</Text>
          <View style={styles.jogosRow}>
            {JOGOS.map((j) => (
              <TouchableOpacity key={j.id} accessibilityRole="button" onPress={() => iniciar(j.id)} style={styles.jogoBotao} activeOpacity={0.8}>
                <Ionicons name={j.icon} size={22} color={colors.primary} />
                <Text style={styles.jogoBotaoTitulo}>{j.label}</Text>
                <Text style={styles.jogoBotaoSub}>{j.sub}</Text>
                <View style={styles.jogoBotaoCta}>
                  <Text style={styles.jogoBotaoCtaTexto}>Começar</Text>
                  <Ionicons name="arrow-forward" size={13} color="#fff" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    )
  }

  if (fase === 'fim') {
    const posicoes = historico.reduce((total, h) => total + h.acertos, 0)
    const tempoTotal = (fimMs ?? Date.now()) - inicioMs
    return (
      <View style={styles.container}>
        <View style={styles.introCard}>
          <View style={styles.introIcon}>
            <Ionicons name="trophy-outline" size={26} color={colors.primary} />
          </View>
          <Text style={styles.titulo}>{nomeJogo}</Text>
          <Text style={styles.placarGrande}>{perfeitas}/{RANKING_TOTAL_RODADAS}</Text>
          <Text style={styles.introTexto}>
            ordens perfeitas · {posicoes} de {RANKING_TOTAL_RODADAS * RANKING_NUM_MAOS} posições certas
          </Text>
          <View style={styles.tempoFinal}>
            <Ionicons name="stopwatch-outline" size={16} color={colors.primary} />
            <Text style={styles.tempoFinalTexto}>
              Tempo total {formatarTempo(tempoTotal)} · média de {Math.round(tempoTotal / 1000 / RANKING_TOTAL_RODADAS)} s por rodada
            </Text>
          </View>
          <View style={styles.acoesFimRow}>
            <TouchableOpacity accessibilityRole="button" onPress={() => iniciar(jogo)} style={styles.botaoPrimario}>
              <Ionicons name="refresh" size={15} color="#fff" />
              <Text style={styles.botaoPrimarioTexto}>Jogar de novo</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={sair} style={styles.botaoSecundario}>
              <Text style={styles.botaoSecundarioTexto}>Trocar jogo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <View style={styles.topoRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.topoTitulo}>{nomeJogo} · Rodada {indice + 1}/{RANKING_TOTAL_RODADAS}</Text>
          <Text style={styles.topoSub}>Ordens perfeitas: {perfeitas} de {historico.length}</Text>
        </View>
        <View style={styles.relogio}>
          <Ionicons name="stopwatch-outline" size={14} color={colors.primary} />
          <Text style={styles.relogioTexto}>{formatarTempo(agoraMs - inicioMs)}</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" onPress={sair} style={styles.botaoSair}>
          <Ionicons name="close" size={14} color={colors.textSecondary} />
          <Text style={styles.botaoSairTexto}>Sair</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.progressoTrilho}>
        <View style={[styles.progressoBarra, { width: `${((indice + (correcao ? 1 : 0)) / RANKING_TOTAL_RODADAS) * 100}%` }]} />
      </View>

      {!rodada ? (
        <View style={styles.carregando}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.carregandoTexto}>Separando as mãos…</Text>
        </View>
      ) : (
        <>
          {/* Mãos ainda não ordenadas */}
          {!correcao && ordem.length < RANKING_NUM_MAOS && (
            <>
              <Text style={styles.pergunta}>Mãos para ordenar</Text>
              <Text style={styles.dica}>Toque da mais forte para a mais fraca. Elas vão para a sua ordem logo abaixo.</Text>
              <View style={styles.maosContainer}>
                {rodada.maos.map((mao, idx) => ordem.includes(idx) ? null : (
                  <TouchableOpacity key={idx} accessibilityRole="button" onPress={() => tocarMao(idx)} activeOpacity={0.8} style={styles.maoCard}>
                    <View style={styles.maoCartas}>
                      {mao.map((c) => <Carta key={c} cardId={c} pequena={mao.length > 2} />)}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {/* Sua ordem: posições fixas da mais forte (topo) para a mais fraca */}
          <Text style={styles.pergunta}>{correcao ? 'Sua ordem' : 'Sua ordem de força (toque numa mão para devolvê-la)'}</Text>
          <View style={styles.listaOrdem}>
            {Array.from({ length: RANKING_NUM_MAOS }, (_, k) => {
              const maoIdx = ordem[k]
              const preenchida = maoIdx !== undefined
              const certa = correcao ? correcao.posicoesCertas[k] : null
              const corBorda = certa === null ? (preenchida ? colors.primary : colors.border) : certa ? VERDE : VERMELHO
              return (
                <View key={k} style={styles.slotLinha}>
                  <View style={[styles.slotPosicao, { backgroundColor: preenchida ? corBorda : colors.background }]}>
                    <Text style={[styles.slotPosicaoNum, preenchida && { color: '#fff' }]}>{k + 1}º</Text>
                    {(k === 0 || k === RANKING_NUM_MAOS - 1) && (
                      <Text style={[styles.slotPosicaoRotulo, preenchida && { color: '#fff' }]}>{k === 0 ? 'mais forte' : 'mais fraca'}</Text>
                    )}
                  </View>
                  {preenchida ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Tirar a mão da ${k + 1}ª posição`}
                      disabled={!!correcao}
                      onPress={() => tocarMao(maoIdx)}
                      activeOpacity={0.8}
                      style={[styles.slotMao, { borderColor: corBorda }]}
                    >
                      <View style={styles.maoCartas}>
                        {rodada.maos[maoIdx].map((c) => <Carta key={c} cardId={c} pequena />)}
                      </View>
                      {correcao ? (
                        <View style={styles.slotInfo}>
                          <Text style={styles.slotEquidade}>{formatarPct(rodada.equidades[maoIdx])}</Text>
                          <Ionicons name={certa ? 'checkmark-circle' : 'close-circle'} size={20} color={certa ? VERDE : VERMELHO} />
                        </View>
                      ) : (
                        <Ionicons name="close" size={16} color={colors.muted} />
                      )}
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.slotVazio}>
                      <Text style={styles.slotVazioTexto}>{k === ordem.length ? 'Toque numa mão acima' : ''}</Text>
                    </View>
                  )}
                </View>
              )
            })}
          </View>

          {/* Ordem certa, depois de conferir */}
          {correcao && (
            <>
              <Text style={styles.pergunta}>Ordem certa</Text>
              <View style={styles.listaOrdem}>
                {rodada.ordemCorreta.map((maoIdx, k) => (
                  <View key={maoIdx} style={styles.slotLinha}>
                    <View style={[styles.slotPosicao, { backgroundColor: colors.primary }]}>
                      <Text style={[styles.slotPosicaoNum, { color: '#fff' }]}>{k + 1}º</Text>
                    </View>
                    <View style={[styles.slotMao, { borderColor: colors.border }]}>
                      <View style={styles.maoCartas}>
                        {rodada.maos[maoIdx].map((c) => <Carta key={c} cardId={c} pequena />)}
                      </View>
                      <Text style={styles.slotEquidade}>{formatarPct(rodada.equidades[maoIdx])}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}

          {!correcao ? (
            <View style={styles.acoesRow}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setOrdem([])} disabled={ordem.length === 0} style={[styles.botaoSecundario, ordem.length === 0 && { opacity: 0.5 }]}>
                <Text style={styles.botaoSecundarioTexto}>Limpar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={conferir}
                disabled={ordem.length !== RANKING_NUM_MAOS}
                style={[styles.botaoPrimario, { flex: 1, justifyContent: 'center' }, ordem.length !== RANKING_NUM_MAOS && { opacity: 0.5 }]}
              >
                <Text style={styles.botaoPrimarioTexto}>
                  {ordem.length === RANKING_NUM_MAOS ? 'Conferir' : `Escolha mais ${RANKING_NUM_MAOS - ordem.length}`}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.feedback}>
              <Text style={[styles.feedbackTitulo, { color: correcao.perfeita ? '#15803D' : '#B91C1C' }]}>
                {correcao.perfeita ? 'Ordem perfeita!' : `${correcao.acertos} de ${RANKING_NUM_MAOS} posições certas.`}
              </Text>
              <Text style={styles.feedbackTexto}>
                Equidade num all-in pré-flop entre as {RANKING_NUM_MAOS} mãos ({rodada.simulacoes.toLocaleString('pt-BR')} runouts simulados).
                Mãos a menos de {RANKING_TOLERANCIA} p.p. uma da outra valem em qualquer ordem.
              </Text>
              <TouchableOpacity accessibilityRole="button" onPress={avancar} style={[styles.botaoPrimario, { alignSelf: 'stretch', justifyContent: 'center', marginTop: 10 }]}>
                <Text style={styles.botaoPrimarioTexto}>{indice + 1 >= RANKING_TOTAL_RODADAS ? 'Ver resultado' : 'Próxima rodada'}</Text>
                <Ionicons name="arrow-forward" size={15} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: 4, paddingBottom: 40 },
  titulo: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  introCard: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 18, alignItems: 'center', gap: 8 },
  introIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  introTexto: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 19, maxWidth: 520 },
  secaoLabel: { marginTop: 8, fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  jogosRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', alignSelf: 'stretch' },
  jogoBotao: { flexGrow: 1, flexBasis: 150, maxWidth: 260, alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderFocus, backgroundColor: colors.primaryLight },
  jogoBotaoTitulo: { fontSize: 15, fontWeight: '800', color: colors.primary },
  jogoBotaoSub: { fontSize: 11, color: colors.muted },
  jogoBotaoCta: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  jogoBotaoCtaTexto: { color: '#fff', fontSize: 12, fontWeight: '700' },
  placarGrande: { fontSize: 40, fontWeight: '900', color: colors.primary },
  tempoFinal: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tempoFinalTexto: { fontSize: 13, fontWeight: '700', color: colors.text },
  acoesFimRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  botaoPrimario: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  botaoPrimarioTexto: { color: '#fff', fontSize: 13, fontWeight: '800' },
  botaoSecundario: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  botaoSecundarioTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  topoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  topoTitulo: { fontSize: 14, fontWeight: '800', color: colors.text },
  topoSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  relogio: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.primaryLight },
  relogioTexto: { fontSize: 13, fontWeight: '800', color: colors.primary, fontVariant: ['tabular-nums'] },
  botaoSair: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  botaoSairTexto: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  progressoTrilho: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden', marginBottom: 12 },
  progressoBarra: { height: 6, backgroundColor: colors.primary },
  carregando: { paddingVertical: 50, alignItems: 'center', gap: 10 },
  carregandoTexto: { fontSize: 12, color: colors.muted },
  pergunta: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 4 },
  dica: { fontSize: 12, color: colors.muted, marginBottom: 8 },
  maosContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, marginBottom: 12 },
  listaOrdem: { gap: 6, marginTop: 4, marginBottom: 14 },
  slotLinha: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  slotPosicao: { width: 64, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  slotPosicaoNum: { fontSize: 16, fontWeight: '900', color: colors.muted },
  slotPosicaoRotulo: { fontSize: 10, fontWeight: '700', color: colors.muted },
  slotMao: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 2, padding: 6 },
  slotInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotEquidade: { fontSize: 13, fontWeight: '800', color: colors.text },
  slotVazio: { flex: 1, minHeight: 64, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  slotVazioTexto: { fontSize: 12, color: colors.muted },
  maoCard: { flexGrow: 1, flexBasis: 220, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 2, borderColor: colors.border, padding: 10, gap: 8 },
  maoCartas: { flexDirection: 'row', gap: 4 },
  carta: { width: 44, height: 58, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center' },
  cartaPequena: { width: 38, height: 50 },
  cartaRank: { fontSize: 17, fontWeight: '900', lineHeight: 20 },
  cartaRankPequena: { fontSize: 15, lineHeight: 17 },
  cartaNaipe: { fontSize: 16, fontWeight: '800', lineHeight: 18 },
  cartaNaipePequena: { fontSize: 14, lineHeight: 16 },
  acoesRow: { flexDirection: 'row', gap: 8 },
  feedback: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12 },
  feedbackTitulo: { fontSize: 15, fontWeight: '900' },
  feedbackTexto: { fontSize: 12, color: colors.textSecondary, marginTop: 4, lineHeight: 17 }
})
