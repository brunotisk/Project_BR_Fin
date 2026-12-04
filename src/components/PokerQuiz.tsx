import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import { getCardData } from '../utils/ploEquity'
import {
  carregarDistJogadoresQuizPoker,
  carregarNumPerguntasQuizPoker,
  carregarTiposQuizPoker,
  gerarPerguntaQuiz,
  QUIZ_TIPOS,
  QuizAlternativa,
  QuizGame,
  QuizPergunta,
  QuizStreet,
  QuizTipo,
  sortearPlanoQuiz,
  STREET_LABELS
} from '../utils/pokerQuiz'

// Cores dos jogadores (tons um pouco mais escuros que os da calculadora, para o texto branco ter contraste).
const PLAYER_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED']
const COR_EMPATE = '#64748B'
const LETRAS = ['A', 'B', 'C', 'D', 'E']

const JOGOS: { id: QuizGame; label: string; sub: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'holdem', label: "Texas Hold'em", sub: '2 cartas por mão', icon: 'diamond-outline' },
  { id: 'plo5', label: 'Omaha 5 (PLO5)', sub: '5 cartas por mão', icon: 'layers-outline' }
]

const PROXIMA_RUA: Record<QuizStreet, string> = { preflop: 'flop', flop: 'turn', turn: 'river' }

type Fase = 'inicio' | 'jogando' | 'fim'

interface Resposta {
  tipo: QuizTipo
  street: QuizStreet
  acertou: boolean
}

function Carta({ cardId, pequena }: { cardId: number; pequena?: boolean }) {
  const card = getCardData(cardId)
  return (
    <View style={[styles.carta, pequena && styles.cartaPequena]}>
      <Text style={[styles.cartaRank, pequena && styles.cartaRankPequena, { color: card.color }]}>{card.rank}</Text>
      <Text style={[styles.cartaNaipe, pequena && styles.cartaNaipePequena, { color: card.color }]}>{card.symbol}</Text>
    </View>
  )
}

function formatarPct(valor: number) {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function formatarTempo(ms: number) {
  const totalSeg = Math.max(0, Math.floor(ms / 1000))
  const min = Math.floor(totalSeg / 60)
  const seg = totalSeg % 60
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`
}

function textoPergunta(p: QuizPergunta) {
  if (p.tipo === 'outs') return `Quantos outs o Jogador ${(p.alvo ?? 0) + 1} tem para o ${PROXIMA_RUA[p.street]}?`
  if (p.tipo === 'vencedor') return 'Quem está ganhando a mão agora?'
  return 'Qual é a equidade de cada mão?'
}

function conteudoAlternativa(p: QuizPergunta, alt: QuizAlternativa) {
  if (p.tipo === 'outs') {
    const cor = PLAYER_COLORS[p.alvo ?? 0]
    return (
      <View style={[styles.altChip, { backgroundColor: cor }]}>
        <Text style={styles.altChipTexto}>{alt.outs} {alt.outs === 1 ? 'out' : 'outs'}</Text>
      </View>
    )
  }
  if (p.tipo === 'vencedor') {
    const empate = alt.jogador === null || alt.jogador === undefined
    return (
      <View style={styles.altVencedor}>
        <View style={[styles.altChip, { backgroundColor: empate ? COR_EMPATE : PLAYER_COLORS[alt.jogador as number] }]}>
          <Text style={styles.altChipTexto}>{empate ? 'Empate' : `Jogador ${(alt.jogador as number) + 1}`}</Text>
        </View>
        <Text style={styles.altCategoria}>{empate ? `com ${alt.categoria}` : alt.categoria}</Text>
      </View>
    )
  }
  const valores = alt.valores ?? []
  return (
    <View style={styles.altEquidade}>
      <View style={styles.altChipsRow}>
        {valores.map((v, i) => (
          <View key={i} style={[styles.altChip, { backgroundColor: PLAYER_COLORS[i] }]}>
            <Text style={styles.altChipTexto}>{v}%</Text>
          </View>
        ))}
      </View>
      {/* Barra empilhada com a proporção de cada mão */}
      <View style={styles.altBarra}>
        {valores.map((v, i) => v > 0 && (
          <View key={i} style={{ flex: v, backgroundColor: PLAYER_COLORS[i] }} />
        ))}
      </View>
    </View>
  )
}

export function PokerQuiz({ onEmJogoChange }: { onEmJogoChange?: (emJogo: boolean) => void } = {}) {
  const [fase, setFase] = useState<Fase>('inicio')

  // Durante o jogo (e na tela de resultado) a aba esconde o cabeçalho; volta ao clicar em Sair/Trocar jogo.
  useEffect(() => {
    onEmJogoChange?.(fase !== 'inicio')
  }, [fase, onEmJogoChange])
  useEffect(() => () => onEmJogoChange?.(false), [onEmJogoChange])
  const [jogo, setJogo] = useState<QuizGame>('holdem')
  const [tiposAtivos, setTiposAtivos] = useState<QuizTipo[]>(carregarTiposQuizPoker())
  const [total, setTotal] = useState<number>(carregarNumPerguntasQuizPoker())
  const [plano, setPlano] = useState<{ tipo: QuizTipo; street: QuizStreet; jogadores: number }[]>([])
  const [perguntas, setPerguntas] = useState<(QuizPergunta | undefined)[]>([])
  const [indice, setIndice] = useState(0)
  const [escolha, setEscolha] = useState<number | null>(null)
  const [respostas, setRespostas] = useState<Resposta[]>([])

  // Timer: início da rodada, fim (ao terminar) e um "tick" por segundo para atualizar o relógio.
  const [inicioMs, setInicioMs] = useState(0)
  const [fimMs, setFimMs] = useState<number | null>(null)
  const [agoraMs, setAgoraMs] = useState(Date.now())

  // Identifica a rodada atual: cálculos agendados de uma rodada antiga são descartados.
  const rodadaRef = useRef(0)
  const gerandoRef = useRef<Set<number>>(new Set())

  const perguntaAtual = perguntas[indice]
  const acertos = respostas.filter((r) => r.acertou).length

  useEffect(() => {
    if (fase !== 'jogando') return
    const intervalo = setInterval(() => setAgoraMs(Date.now()), 1000)
    return () => clearInterval(intervalo)
  }, [fase])

  // Gera a pergunta atual (se ainda não existe) e, depois, adianta a próxima em segundo plano.
  useEffect(() => {
    if (fase !== 'jogando') return
    const rodada = rodadaRef.current
    const alvo = perguntas[indice] ? indice + 1 : indice
    if (alvo >= total || perguntas[alvo] || gerandoRef.current.has(alvo)) return
    gerandoRef.current.add(alvo)
    // Pequeno atraso para a tela pintar antes do cálculo (que roda na thread do JS).
    const timer = setTimeout(() => {
      if (rodadaRef.current !== rodada) return
      const item = plano[alvo]
      const pergunta = gerarPerguntaQuiz(jogo, item?.street, item?.jogadores, item?.tipo ?? 'equidade')
      gerandoRef.current.delete(alvo)
      if (rodadaRef.current !== rodada) return
      setPerguntas((anteriores) => {
        const proximas = [...anteriores]
        proximas[alvo] = pergunta
        return proximas
      })
    }, alvo === indice ? 30 : 350)
    return () => {
      clearTimeout(timer)
      gerandoRef.current.delete(alvo)
    }
  }, [fase, indice, perguntas, jogo, plano, total])

  const iniciar = (jogoEscolhido: QuizGame) => {
    rodadaRef.current++
    gerandoRef.current = new Set()
    // Relê a preferência de Configurações > Poker a cada rodada.
    const tipos = carregarTiposQuizPoker()
    const totalPerguntas = carregarNumPerguntasQuizPoker()
    setTiposAtivos(tipos)
    setTotal(totalPerguntas)
    setJogo(jogoEscolhido)
    setPlano(sortearPlanoQuiz(tipos, totalPerguntas, carregarDistJogadoresQuizPoker()))
    setPerguntas([])
    setIndice(0)
    setEscolha(null)
    setRespostas([])
    const agora = Date.now()
    setInicioMs(agora)
    setAgoraMs(agora)
    setFimMs(null)
    setFase('jogando')
  }

  const sair = () => {
    rodadaRef.current++
    gerandoRef.current = new Set()
    setTiposAtivos(carregarTiposQuizPoker())
    setTotal(carregarNumPerguntasQuizPoker())
    setFase('inicio')
  }

  const responder = (idx: number) => {
    if (!perguntaAtual || escolha !== null) return
    setEscolha(idx)
    setRespostas((anteriores) => [...anteriores, { tipo: perguntaAtual.tipo, street: perguntaAtual.street, acertou: perguntaAtual.alternativas[idx].correta }])
  }

  const avancar = () => {
    if (indice + 1 >= total) {
      setFimMs(Date.now())
      setFase('fim')
      return
    }
    setIndice((i) => i + 1)
    setEscolha(null)
  }

  const nomeJogo = JOGOS.find((j) => j.id === jogo)?.label ?? ''

  // ---------- Tela inicial ----------
  if (fase === 'inicio') {
    return (
      <View style={styles.container}>
        <View style={styles.introCard}>
          <View style={styles.introIcon}>
            <Ionicons name="school-outline" size={26} color={colors.primary} />
          </View>
          <Text style={styles.titulo}>Quiz de poker</Text>
          <Text style={styles.introTexto}>
            {total} perguntas com 2 a 4 mãos e um board. Escolha a alternativa certa entre 5 opções, calculadas com o
            mesmo avaliador da Calculadora. O tempo total da rodada é cronometrado.
          </Text>
          <View style={styles.tiposRow}>
            {QUIZ_TIPOS.filter((t) => tiposAtivos.includes(t.id)).map((t) => (
              <View key={t.id} style={styles.tipoTag}>
                <Text style={styles.tipoTagTexto}>{t.label}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.introDica}>Tipos, número de perguntas e de jogadores são escolhidos em Configurações › Poker.</Text>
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

  // ---------- Resultado final ----------
  if (fase === 'fim') {
    const pct = Math.round((acertos / total) * 100)
    const mensagem = pct >= 85 ? 'Excelente leitura!' : pct >= 65 ? 'Muito bom, continue treinando.' : pct >= 40 ? 'No caminho certo.' : 'Bora treinar mais um pouco.'
    const tempoTotal = (fimMs ?? Date.now()) - inicioMs
    const tiposDaRodada = QUIZ_TIPOS.filter((t) => respostas.some((r) => r.tipo === t.id))
    // Com mais de um tipo, o detalhamento é por tipo de pergunta; com um só, por rua.
    const detalhes = tiposDaRodada.length > 1
      ? tiposDaRodada.map((t) => {
          const lista = respostas.filter((r) => r.tipo === t.id)
          return { chave: t.id, label: t.label, total: lista.length, acertos: lista.filter((r) => r.acertou).length }
        })
      : (['preflop', 'flop', 'turn'] as QuizStreet[])
          .map((rua) => {
            const lista = respostas.filter((r) => r.street === rua)
            return { chave: rua, label: STREET_LABELS[rua], total: lista.length, acertos: lista.filter((r) => r.acertou).length }
          })
          .filter((d) => d.total > 0)
    return (
      <View style={styles.container}>
        <View style={styles.introCard}>
          <View style={styles.introIcon}>
            <Ionicons name="trophy-outline" size={26} color={colors.primary} />
          </View>
          <Text style={styles.titulo}>{nomeJogo}</Text>
          <Text style={styles.placarGrande}>{acertos}/{total}</Text>
          <Text style={styles.introTexto}>{pct}% de acertos. {mensagem}</Text>
          <View style={styles.tempoFinal}>
            <Ionicons name="stopwatch-outline" size={16} color={colors.primary} />
            <Text style={styles.tempoFinalTexto}>
              Tempo total {formatarTempo(tempoTotal)} · média de {Math.round(tempoTotal / 1000 / total)} s por pergunta
            </Text>
          </View>
          <View style={styles.porRuaRow}>
            {detalhes.map((d) => (
              <View key={d.chave} style={styles.porRuaItem}>
                <Text style={styles.porRuaLabel}>{d.label}</Text>
                <Text style={styles.porRuaValor}>{d.acertos}/{d.total}</Text>
              </View>
            ))}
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

  // ---------- Pergunta ----------
  const respondida = escolha !== null
  const p = perguntaAtual
  const altEscolhida = p && escolha !== null ? p.alternativas[escolha] : null
  return (
    <View style={styles.container}>
      <View style={styles.topoRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.topoTitulo}>{nomeJogo} · Pergunta {indice + 1}/{total}</Text>
          <Text style={styles.topoSub}>Acertos: {acertos} de {respostas.length}</Text>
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
        <View style={[styles.progressoBarra, { width: `${((indice + (respondida ? 1 : 0)) / total) * 100}%` }]} />
      </View>

      {!p ? (
        <View style={styles.carregando}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.carregandoTexto}>Montando a mão…</Text>
        </View>
      ) : (
        <>
          {/* Board */}
          <View style={styles.boardCard}>
            <View style={styles.boardHeader}>
              <View style={styles.ruaBadge}>
                <Text style={styles.ruaBadgeTexto}>{STREET_LABELS[p.street]}</Text>
              </View>
              <Text style={styles.boardInfo}>{QUIZ_TIPOS.find((t) => t.id === p.tipo)?.label} · {p.maos.length} jogadores</Text>
            </View>
            {p.board.length > 0 ? (
              <View style={styles.boardCartas}>
                {p.board.map((c) => <Carta key={c} cardId={c} />)}
              </View>
            ) : (
              <Text style={styles.boardVazio}>Sem cartas na mesa: todas as 5 ainda vão sair.</Text>
            )}
          </View>

          {/* Mãos */}
          <View style={styles.maosContainer}>
            {p.maos.map((mao, i) => {
              const ehAlvo = p.tipo === 'outs' && p.alvo === i
              return (
                <View key={i} style={[styles.maoCard, { borderColor: PLAYER_COLORS[i], backgroundColor: `${PLAYER_COLORS[i]}1A` }, ehAlvo && styles.maoCardAlvo]}>
                  <View style={[styles.maoHeader, { backgroundColor: PLAYER_COLORS[i] }]}>
                    <Text style={styles.maoNome}>Jogador {i + 1}{ehAlvo ? '  · pergunta' : ''}</Text>
                    {respondida && (
                      <Text style={styles.maoEquidade}>{formatarPct(p.equidades[i])}</Text>
                    )}
                  </View>
                  <View style={styles.maoCartas}>
                    {mao.map((c) => <Carta key={c} cardId={c} pequena={mao.length > 2} />)}
                  </View>
                  {respondida && (
                    <Text style={styles.maoDetalhe}>
                      {p.categorias[i] ? `${p.categorias[i]} · ` : ''}Vitória {formatarPct(p.winPct[i])} · Empate {formatarPct(p.tiePct[i])}
                    </Text>
                  )}
                </View>
              )
            })}
          </View>

          {/* Alternativas */}
          <Text style={styles.pergunta}>{textoPergunta(p)}</Text>
          {p.tipo === 'outs' && (
            <Text style={styles.perguntaDica}>
              Outs são as cartas que, se saírem no {PROXIMA_RUA[p.street]}, deixam o Jogador {(p.alvo ?? 0) + 1} sozinho na frente.
            </Text>
          )}
          <View style={styles.alternativas}>
            {p.alternativas.map((alt, idx) => {
              const escolhida = escolha === idx
              const estilo = respondida
                ? alt.correta
                  ? styles.altCorreta
                  : escolhida
                  ? styles.altErrada
                  : styles.altApagada
                : null
              return (
                <TouchableOpacity
                  key={idx}
                  accessibilityRole="button"
                  disabled={respondida}
                  onPress={() => responder(idx)}
                  style={[styles.alt, estilo]}
                  activeOpacity={0.75}
                >
                  <View style={[styles.altLetra, respondida && alt.correta && styles.altLetraCorreta, respondida && escolhida && !alt.correta && styles.altLetraErrada]}>
                    <Text style={[styles.altLetraTexto, respondida && (alt.correta || escolhida) && { color: '#fff' }]}>{LETRAS[idx]}</Text>
                  </View>
                  <View style={styles.altValores}>{conteudoAlternativa(p, alt)}</View>
                  {respondida && alt.correta && <Ionicons name="checkmark-circle" size={20} color="#16A34A" />}
                  {respondida && escolhida && !alt.correta && <Ionicons name="close-circle" size={20} color="#DC2626" />}
                </TouchableOpacity>
              )
            })}
          </View>

          {respondida && altEscolhida && (
            <View style={styles.feedback}>
              <Text style={[styles.feedbackTitulo, { color: altEscolhida.correta ? '#15803D' : '#B91C1C' }]}>
                {altEscolhida.correta ? 'Acertou!' : 'Não foi dessa vez.'}
              </Text>
              {p.tipo === 'outs' && p.outsCartas && (
                <>
                  <Text style={styles.feedbackTexto}>
                    {p.outsCartas.length} {p.outsCartas.length === 1 ? 'carta coloca' : 'cartas colocam'} o Jogador {(p.alvo ?? 0) + 1} na frente no {PROXIMA_RUA[p.street]}:
                  </Text>
                  <View style={styles.outsCartas}>
                    {p.outsCartas.map((c) => <Carta key={c} cardId={c} pequena />)}
                  </View>
                </>
              )}
              {p.tipo === 'vencedor' && (
                <Text style={styles.feedbackTexto}>
                  {p.vencedor === null || p.vencedor === undefined
                    ? `As mãos estão empatadas agora com ${p.categorias[0]}.`
                    : `O Jogador ${p.vencedor + 1} lidera com ${p.categorias[p.vencedor]}.`}
                  {' '}A equidade de cada mão até o river aparece nos boxes acima.
                </Text>
              )}
              {p.tipo === 'equidade' && (
                <Text style={styles.feedbackTexto}>
                  {p.exata
                    ? `Cálculo exato: ${p.simulacoes.toLocaleString('pt-BR')} runouts possíveis.`
                    : `Simulação Monte Carlo com ${p.simulacoes.toLocaleString('pt-BR')} runouts (margem de ~1 p.p.).`}
                </Text>
              )}
              <TouchableOpacity accessibilityRole="button" onPress={avancar} style={[styles.botaoPrimario, { alignSelf: 'stretch', justifyContent: 'center', marginTop: 10 }]}>
                <Text style={styles.botaoPrimarioTexto}>{indice + 1 >= total ? 'Ver resultado' : 'Próxima pergunta'}</Text>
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
  container: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingTop: 4,
    paddingBottom: 40
  },
  titulo: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center'
  },

  /* Início / fim */
  introCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    alignItems: 'center',
    gap: 8
  },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  introTexto: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 520
  },
  secaoLabel: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6
  },
  jogosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    alignSelf: 'stretch'
  },
  jogoBotao: {
    flexGrow: 1,
    flexBasis: 150,
    maxWidth: 260,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderFocus,
    backgroundColor: colors.primaryLight
  },
  jogoBotaoTitulo: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary
  },
  jogoBotaoSub: {
    fontSize: 11,
    color: colors.muted
  },
  jogoBotaoCta: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8
  },
  jogoBotaoCtaTexto: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700'
  },
  placarGrande: {
    fontSize: 40,
    fontWeight: '900',
    color: colors.primary
  },
  porRuaRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4
  },
  porRuaItem: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.background,
    minWidth: 80
  },
  porRuaLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '700'
  },
  porRuaValor: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text
  },
  acoesFimRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8
  },
  botaoPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10
  },
  botaoPrimarioTexto: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800'
  },
  botaoSecundario: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  botaoSecundarioTexto: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700'
  },

  /* Topo da pergunta */
  topoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8
  },
  topoTitulo: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text
  },
  topoSub: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2
  },
  botaoSair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  botaoSairTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary
  },
  progressoTrilho: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginBottom: 12
  },
  progressoBarra: {
    height: 6,
    backgroundColor: colors.primary
  },
  carregando: {
    paddingVertical: 50,
    alignItems: 'center',
    gap: 10
  },
  carregandoTexto: {
    fontSize: 12,
    color: colors.muted
  },

  /* Board */
  boardCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155'
  },
  boardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  ruaBadge: {
    backgroundColor: 'rgba(250,204,21,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999
  },
  ruaBadgeTexto: {
    color: '#FACC15',
    fontWeight: '800',
    fontSize: 12
  },
  boardInfo: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600'
  },
  boardCartas: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6
  },
  boardVazio: {
    color: '#CBD5E1',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 14
  },

  /* Cartas */
  carta: {
    width: 44,
    height: 58,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center'
  },
  cartaPequena: {
    width: 38,
    height: 50
  },
  cartaRank: {
    fontSize: 17,
    fontWeight: '900',
    lineHeight: 20
  },
  cartaRankPequena: {
    fontSize: 15,
    lineHeight: 17
  },
  cartaNaipe: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 18
  },
  cartaNaipePequena: {
    fontSize: 14,
    lineHeight: 16
  },

  /* Mãos */
  maosContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  maoCard: {
    flexGrow: 1,
    flexBasis: 220,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    paddingBottom: 10,
    gap: 8
  },
  maoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  maoNome: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#fff'
  },
  maoEquidade: {
    fontSize: 15,
    fontWeight: '900',
    color: '#fff'
  },
  maoCartas: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10
  },
  maoDetalhe: {
    fontSize: 11,
    color: colors.textSecondary,
    paddingHorizontal: 10
  },

  /* Alternativas */
  pergunta: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 8
  },
  alternativas: {
    gap: 7
  },
  alt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10
  },
  altCorreta: {
    borderColor: '#16A34A',
    backgroundColor: '#F0FDF4'
  },
  altErrada: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2'
  },
  altApagada: {
    opacity: 0.55
  },
  altLetra: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  altLetraCorreta: {
    backgroundColor: '#16A34A'
  },
  altLetraErrada: {
    backgroundColor: '#DC2626'
  },
  altLetraTexto: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.primary
  },
  altValores: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  altChip: {
    minWidth: 58,
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  altChipTexto: {
    fontSize: 15,
    fontWeight: '900',
    color: '#fff'
  },

  /* Feedback */
  feedback: {
    marginTop: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12
  },
  feedbackTitulo: {
    fontSize: 15,
    fontWeight: '900'
  },
  feedbackTexto: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4
  },
  /* Tipos, timer e novos tipos de pergunta */
  tiposRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center'
  },
  tipoTag: {
    backgroundColor: colors.primaryLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  tipoTagTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary
  },
  introDica: {
    fontSize: 11,
    color: colors.muted
  },
  relogio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.primaryLight
  },
  relogioTexto: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
    fontVariant: ['tabular-nums']
  },
  tempoFinal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  tempoFinalTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text
  },
  maoCardAlvo: {
    borderWidth: 3,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4
  },
  perguntaDica: {
    fontSize: 12,
    color: colors.muted,
    marginTop: -4,
    marginBottom: 8
  },
  altEquidade: {
    flex: 1,
    gap: 7
  },
  altChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  altBarra: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
    backgroundColor: colors.border
  },
  altVencedor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  altCategoria: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text
  },
  outsCartas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 8
  }
})
