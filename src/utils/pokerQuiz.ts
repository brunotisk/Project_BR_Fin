// Gerador de perguntas do Quiz de odds (Texas Hold'em e PLO5).
// Usa o mesmo avaliador de mãos da calculadora (ploEquity) e calcula a equidade
// de forma exata no flop e no turn e por Monte Carlo no pré-flop.

import {
  COMBINATIONS_7_CHOOSE_5,
  evaluate5Cards,
  evaluateOmahaHand,
  getHandCategory,
  getHandPairs,
  getRequiredCardCount,
  HAND_CATEGORY_NAMES
} from './ploEquity'
import type { PokerGameVariant } from './ploEquity'

export type QuizGame = 'holdem' | 'plo5'
export type QuizStreet = 'preflop' | 'flop' | 'turn'
// equidade: % de cada mão; outs: quantas cartas colocam o jogador X na frente;
// vencedor: quem está ganhando a mão agora (e com qual jogo).
export type QuizTipo = 'equidade' | 'outs' | 'vencedor'

export const QUIZ_TOTAL_PERGUNTAS = 20
export const QUIZ_OPCOES_NUM_PERGUNTAS = [5, 10, 15, 20, 30, 50]
const CHAVE_NUM_PERGUNTAS_QUIZ = '@fin_poker_quiz_num_perguntas'

export function carregarNumPerguntasQuizPoker(): number {
  try {
    if (typeof localStorage !== 'undefined') {
      const salvo = Number(localStorage.getItem(CHAVE_NUM_PERGUNTAS_QUIZ))
      if (QUIZ_OPCOES_NUM_PERGUNTAS.includes(salvo)) return salvo
    }
  } catch (erro) {
    console.warn('Erro ao ler o número de perguntas do quiz:', erro)
  }
  return QUIZ_TOTAL_PERGUNTAS
}

// Distribuição de quantos jogadores aparecem em cada pergunta.
export type QuizDistJogadores = 'so2' | '70-30' | '90-10' | '70-20-10'
export const QUIZ_OPCOES_JOGADORES: { id: QuizDistJogadores; label: string; pesos: Record<number, number> }[] = [
  { id: 'so2', label: 'Somente 2 jogadores', pesos: { 2: 100 } },
  { id: '70-30', label: '70% com 2 · 30% com 3', pesos: { 2: 70, 3: 30 } },
  { id: '90-10', label: '90% com 2 · 10% com 3', pesos: { 2: 90, 3: 10 } },
  { id: '70-20-10', label: '70% com 2 · 20% com 3 · 10% com 4', pesos: { 2: 70, 3: 20, 4: 10 } }
]
const QUIZ_DIST_JOGADORES_PADRAO: QuizDistJogadores = '70-30'
const CHAVE_DIST_JOGADORES_QUIZ = '@fin_poker_quiz_dist_jogadores'

export function carregarDistJogadoresQuizPoker(): QuizDistJogadores {
  try {
    if (typeof localStorage !== 'undefined') {
      const salvo = localStorage.getItem(CHAVE_DIST_JOGADORES_QUIZ)
      const opcao = QUIZ_OPCOES_JOGADORES.find((o) => o.id === salvo)
      if (opcao) return opcao.id
    }
  } catch (erro) {
    console.warn('Erro ao ler a quantidade de jogadores do quiz:', erro)
  }
  return QUIZ_DIST_JOGADORES_PADRAO
}

export function salvarDistJogadoresQuizPoker(dist: QuizDistJogadores): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_DIST_JOGADORES_QUIZ, dist)
  } catch (erro) {
    console.warn('Erro ao salvar a quantidade de jogadores do quiz:', erro)
  }
}

// Quantidade de jogadores de cada pergunta, na proporção escolhida (maiores restos) e embaralhada.
export function sortearJogadoresQuiz(dist: QuizDistJogadores, total: number): number[] {
  const pesos = (QUIZ_OPCOES_JOGADORES.find((o) => o.id === dist) ?? QUIZ_OPCOES_JOGADORES[0]).pesos
  const chaves = Object.keys(pesos).map(Number)
  const ideais = chaves.map((k) => (pesos[k] / 100) * total)
  const contagem = ideais.map(Math.floor)
  let resto = total - contagem.reduce((a, b) => a + b, 0)
  const ordem = ideais.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac)
  for (let k = 0; resto > 0; k = (k + 1) % ordem.length, resto--) contagem[ordem[k].i]++
  const lista: number[] = []
  chaves.forEach((k, i) => { for (let n = 0; n < contagem[i]; n++) lista.push(k) })
  return embaralhar(lista)
}

export function salvarNumPerguntasQuizPoker(total: number): void {
  if (!QUIZ_OPCOES_NUM_PERGUNTAS.includes(total)) return
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_NUM_PERGUNTAS_QUIZ, String(total))
  } catch (erro) {
    console.warn('Erro ao salvar o número de perguntas do quiz:', erro)
  }
}
export const QUIZ_NUM_ALTERNATIVAS = 5

export const STREET_LABELS: Record<QuizStreet, string> = {
  preflop: 'Pré-flop',
  flop: 'Flop',
  turn: 'Turn'
}

export const QUIZ_TIPOS: { id: QuizTipo; label: string; descricao: string }[] = [
  { id: 'equidade', label: 'Equidade', descricao: 'Qual a % de cada mão' },
  { id: 'outs', label: 'Número de outs', descricao: 'Quantas cartas colocam o jogador X na frente' },
  { id: 'vencedor', label: 'Quem está ganhando', descricao: 'Quem lidera a mão agora e com qual jogo' }
]
const QUIZ_TIPOS_PADRAO: QuizTipo[] = ['equidade', 'outs', 'vencedor']
const CHAVE_TIPOS_QUIZ = '@fin_poker_quiz_tipos'

// Preferência local (mesmo esquema de localStorage das outras opções da aba Poker).
export function carregarTiposQuizPoker(): QuizTipo[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const salvo = localStorage.getItem(CHAVE_TIPOS_QUIZ)
      if (salvo) {
        const lista = JSON.parse(salvo)
        const validos = Array.isArray(lista) ? QUIZ_TIPOS_PADRAO.filter((t) => lista.includes(t)) : []
        if (validos.length > 0) return validos
      }
    }
  } catch (erro) {
    console.warn('Erro ao ler os tipos de pergunta do quiz:', erro)
  }
  return QUIZ_TIPOS_PADRAO
}

export function salvarTiposQuizPoker(tipos: QuizTipo[]): void {
  if (tipos.length === 0) return
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE_TIPOS_QUIZ, JSON.stringify(tipos))
  } catch (erro) {
    console.warn('Erro ao salvar os tipos de pergunta do quiz:', erro)
  }
}

export interface QuizAlternativa {
  correta: boolean
  // tipo equidade: equidade de cada mão, em pontos percentuais inteiros (soma 100).
  valores?: number[]
  // tipo outs: número de outs.
  outs?: number
  // tipo vencedor: índice do jogador (null = empate) e nome do jogo dele.
  jogador?: number | null
  categoria?: string
}

export interface QuizPergunta {
  tipo: QuizTipo
  game: QuizGame
  street: QuizStreet
  maos: number[][]
  board: number[]
  // Equidade exata/simulada de cada mão (0 a 100, com uma casa decimal).
  equidades: number[]
  winPct: number[]
  tiePct: number[]
  alternativas: QuizAlternativa[]
  simulacoes: number
  exata: boolean
  // Nome do jogo atual de cada mão (flop/turn).
  categorias: string[]
  // tipo outs: jogador perguntado e as cartas que são outs.
  alvo?: number
  outsCartas?: number[]
  // tipo vencedor: quem lidera agora (null = empate).
  vencedor?: number | null
}

const BOARD_SIZE: Record<QuizStreet, number> = { preflop: 0, flop: 3, turn: 4 }
const MONTE_CARLO_PREFLOP: Record<QuizGame, number> = { holdem: 12000, plo5: 5000 }

function embaralhar<T>(lista: T[]): T[] {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = lista[i]
    lista[i] = lista[j]
    lista[j] = tmp
  }
  return lista
}

function sortearInteiro(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}

function avaliador(game: QuizGame, maos: number[][]) {
  if (game === 'holdem') {
    // Mesmo laço da calculadora (21 combinações de 7 cartas), sem alocar arrays a cada runout.
    const pool7 = [0, 0, 0, 0, 0, 0, 0]
    const five = [0, 0, 0, 0, 0]
    return (mao: number[], _idx: number, board: number[]) => {
      pool7[0] = mao[0]
      pool7[1] = mao[1]
      for (let i = 0; i < 5; i++) pool7[2 + i] = board[i]
      let melhor = -1
      for (let c = 0; c < 21; c++) {
        const combo = COMBINATIONS_7_CHOOSE_5[c]
        for (let k = 0; k < 5; k++) five[k] = pool7[combo[k]]
        const s = evaluate5Cards(five)
        if (s > melhor) melhor = s
      }
      return melhor
    }
  }
  const pares = maos.map((m) => getHandPairs(m.length))
  return (mao: number[], idx: number, board: number[]) => evaluateOmahaHand(mao, board, pares[idx])
}

export interface EquidadeCalculada {
  equidades: number[]
  winPct: number[]
  tiePct: number[]
  simulacoes: number
  exata: boolean
}

// Calcula a equidade das mãos: enumera todos os runouts quando faltam até 2 cartas
// (flop e turn) e usa Monte Carlo no pré-flop.
export function calcularEquidadeQuiz(game: QuizGame, maos: number[][], board: number[], iteracoesMonteCarlo?: number): EquidadeCalculada {
  const usadas = new Set<number>()
  maos.forEach((m) => m.forEach((c) => usadas.add(c)))
  board.forEach((c) => usadas.add(c))
  const baralho: number[] = []
  for (let c = 0; c < 52; c++) if (!usadas.has(c)) baralho.push(c)

  const n = maos.length
  const avaliar = avaliador(game, maos)
  const vitorias = new Array(n).fill(0)
  const empates = new Array(n).fill(0)
  const scores = new Array(n).fill(0)
  const full = [...board, 0, 0, 0, 0, 0].slice(0, 5)
  let total = 0

  const contar = () => {
    let melhor = -1
    for (let p = 0; p < n; p++) {
      scores[p] = avaliar(maos[p], p, full)
      if (scores[p] > melhor) melhor = scores[p]
    }
    let vencedores = 0
    for (let p = 0; p < n; p++) if (scores[p] === melhor) vencedores++
    for (let p = 0; p < n; p++) {
      if (scores[p] !== melhor) continue
      if (vencedores === 1) vitorias[p]++
      else empates[p] += 1 / vencedores
    }
    total++
  }

  const faltam = 5 - board.length
  let exata = true
  if (faltam === 0) {
    contar()
  } else if (faltam === 1) {
    for (let i = 0; i < baralho.length; i++) {
      full[4] = baralho[i]
      contar()
    }
  } else if (faltam === 2) {
    for (let i = 0; i < baralho.length; i++) {
      full[3] = baralho[i]
      for (let j = i + 1; j < baralho.length; j++) {
        full[4] = baralho[j]
        contar()
      }
    }
  } else {
    exata = false
    // Com mais mãos cada runout custa mais: reduz as iterações para manter o tempo (margem segue bem abaixo de 5 p.p.).
    const iteracoes = iteracoesMonteCarlo ?? Math.round(MONTE_CARLO_PREFLOP[game] * Math.min(1, 2.5 / n))
    const deck = [...baralho]
    for (let it = 0; it < iteracoes; it++) {
      // Embaralha só as primeiras posições necessárias (Fisher-Yates parcial).
      for (let k = 0; k < faltam; k++) {
        const j = k + Math.floor(Math.random() * (deck.length - k))
        const tmp = deck[k]
        deck[k] = deck[j]
        deck[j] = tmp
        full[board.length + k] = deck[k]
      }
      contar()
    }
  }

  const winPct = vitorias.map((v) => (v / total) * 100)
  const tiePct = empates.map((e) => (e / total) * 100)
  const equidades = winPct.map((w, i) => w + tiePct[i])
  const r1 = (x: number) => Math.round(x * 10) / 10
  return {
    equidades: equidades.map(r1),
    winPct: winPct.map(r1),
    tiePct: tiePct.map(r1),
    simulacoes: total,
    exata
  }
}

// Arredonda para inteiros que somam exatamente 100 (maiores restos).
export function arredondarPara100(valores: number[]): number[] {
  const soma = valores.reduce((a, b) => a + b, 0) || 1
  const escalados = valores.map((v) => (v / soma) * 100)
  const base = escalados.map((v) => Math.floor(v))
  let resto = 100 - base.reduce((a, b) => a + b, 0)
  const ordem = escalados.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac)
  for (let k = 0; resto > 0 && k < ordem.length; k++, resto--) base[ordem[k].i]++
  return base
}

function distancia(a: number[], b: number[]): number {
  let max = 0
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]))
  return max
}

// Gera 4 alternativas erradas, plausíveis e bem separadas da correta (pelo menos 5 p.p.).
export function gerarAlternativas(correta: number[]): QuizAlternativa[] {
  const n = correta.length
  const escolhidas: number[][] = [correta]
  const valida = (cand: number[]) =>
    cand.every((v) => v >= 0 && v <= 100) &&
    cand.reduce((a, b) => a + b, 0) === 100 &&
    distancia(cand, correta) >= 5 &&
    escolhidas.every((e) => distancia(cand, e) >= 4)

  // Distrator "clássico": inverte as equidades da mão favorita e da azarona.
  const iMax = correta.indexOf(Math.max(...correta))
  const iMin = correta.indexOf(Math.min(...correta))
  if (iMax !== iMin && Math.random() < 0.5) {
    const inv = [...correta]
    inv[iMax] = correta[iMin]
    inv[iMin] = correta[iMax]
    if (valida(inv)) escolhidas.push(inv)
  }

  let tentativas = 0
  while (escolhidas.length < QUIZ_NUM_ALTERNATIVAS && tentativas < 2000) {
    tentativas++
    // Parte de uma alternativa já escolhida (não só da correta), para a resposta certa
    // não ficar sempre no "centro" das opções.
    const cand = [...escolhidas[Math.floor(Math.random() * escolhidas.length)]]
    // Quanto mais tentativas falharem, maior o deslocamento permitido.
    const maxDesvio = Math.min(40, 18 + Math.floor(tentativas / 50))
    const desvio = sortearInteiro(5, maxDesvio)
    const de = Math.floor(Math.random() * n)
    let para = Math.floor(Math.random() * (n - 1))
    if (para >= de) para++
    cand[de] -= desvio
    cand[para] += desvio
    if (n === 3 && Math.random() < 0.4) {
      // Pequeno ajuste extra na terceira mão para não parecer só uma troca entre duas.
      const outro = 3 - de - para
      const ajuste = sortearInteiro(-4, 4)
      cand[outro] += ajuste
      cand[para] -= ajuste
    }
    if (valida(cand)) escolhidas.push(cand)
  }

  return embaralhar(escolhidas.map((valores, idx) => ({ valores, correta: idx === 0 })))
}

function sortearMaosEBoard(game: QuizGame, rua: QuizStreet, jogadores: number) {
  const cartasPorMao = getRequiredCardCount(game as PokerGameVariant)
  const deck = embaralhar(Array.from({ length: 52 }, (_, i) => i))
  let pos = 0
  const maos: number[][] = []
  for (let p = 0; p < jogadores; p++) {
    maos.push(deck.slice(pos, pos + cartasPorMao).sort((a, b) => b - a))
    pos += cartasPorMao
  }
  const board = deck.slice(pos, pos + BOARD_SIZE[rua])
  return { maos, board }
}

// Placar de cada mão com o board atual (3 a 5 cartas).
function placarAtual(game: QuizGame, maos: number[][], board: number[]): number[] {
  if (game === 'holdem') {
    return maos.map((mao) => {
      const pool = [...mao, ...board]
      let melhor = -1
      const five = [0, 0, 0, 0, 0]
      const n = pool.length
      // Todas as combinações de 5 cartas do pool (5 a 7 cartas).
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        five[0] = pool[a]; five[1] = pool[b]; five[2] = pool[c]; five[3] = pool[d]; five[4] = pool[e]
        const s = evaluate5Cards(five)
        if (s > melhor) melhor = s
      }
      return melhor
    })
  }
  return maos.map((mao) => evaluateOmahaHand(mao, board, getHandPairs(mao.length)))
}

function nomeCategoria(score: number) {
  return HAND_CATEGORY_NAMES[getHandCategory(score)] || 'Carta Alta'
}

// Cartas que, saindo na próxima rua, deixam o jogador alvo sozinho na frente.
export function calcularOuts(game: QuizGame, maos: number[][], board: number[], alvo: number): number[] {
  const usadas = new Set<number>([...maos.flat(), ...board])
  const outs: number[] = []
  for (let c = 0; c < 52; c++) {
    if (usadas.has(c)) continue
    const placar = placarAtual(game, maos, [...board, c])
    if (placar.every((s, i) => i === alvo || placar[alvo] > s)) outs.push(c)
  }
  return outs
}

function gerarAlternativasOuts(correto: number): QuizAlternativa[] {
  const deslocamentos = embaralhar([-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].filter((d) => correto + d >= 0))
  // Prefere distratores próximos (±1 a ±4), que são os erros de contagem mais comuns.
  deslocamentos.sort((a, b) => (Math.abs(a) > 4 ? 1 : 0) - (Math.abs(b) > 4 ? 1 : 0))
  const valores = [correto, ...deslocamentos.slice(0, QUIZ_NUM_ALTERNATIVAS - 1).map((d) => correto + d)]
  return valores.sort((a, b) => a - b).map((outs) => ({ outs, correta: outs === correto }))
}

function gerarAlternativasVencedor(vencedor: number | null, categorias: string[]): QuizAlternativa[] {
  const chave = (j: number | null, cat: string) => `${j}|${cat}`
  const correta = { jogador: vencedor, categoria: vencedor === null ? categorias[0] : categorias[vencedor] }
  const vistos = new Set([chave(correta.jogador, correta.categoria)])
  const candidatos: { jogador: number | null; categoria: string }[] = []
  const adicionar = (jogador: number | null, categoria: string) => {
    const k = chave(jogador, categoria)
    if (vistos.has(k) || !categoria) return
    vistos.add(k)
    candidatos.push({ jogador, categoria })
  }
  const idxCat = HAND_CATEGORY_NAMES.indexOf(correta.categoria)
  // Distratores fortes primeiro: o jogo real de cada adversário e o vencedor com um jogo vizinho.
  categorias.forEach((cat, j) => { if (j !== vencedor) adicionar(j, cat) })
  categorias.forEach((_, j) => { if (j !== vencedor) adicionar(j, correta.categoria) })
  if (vencedor !== null) adicionar(null, correta.categoria)
  ;[idxCat - 1, idxCat + 1].forEach((k) => {
    if (k >= 0 && k < HAND_CATEGORY_NAMES.length) adicionar(vencedor, HAND_CATEGORY_NAMES[k])
  })
  const fortes = embaralhar(candidatos.splice(0))
  // Preenchimento: outros jogadores com jogos próximos.
  for (let delta = 1; delta <= 3; delta++) {
    categorias.forEach((_, j) => {
      ;[idxCat - delta, idxCat + delta].forEach((k) => {
        if (k >= 0 && k < HAND_CATEGORY_NAMES.length) adicionar(j, HAND_CATEGORY_NAMES[k])
      })
    })
  }
  const escolhidos = [...fortes, ...embaralhar(candidatos)].slice(0, QUIZ_NUM_ALTERNATIVAS - 1)
  return embaralhar([{ ...correta, correta: true }, ...escolhidos.map((c) => ({ ...c, correta: false }))])
}

// Sorteia mãos e board para uma pergunta e calcula a resposta.
export function gerarPerguntaQuiz(game: QuizGame, street?: QuizStreet, numJogadores?: number, tipo: QuizTipo = 'equidade'): QuizPergunta {
  // Outs e "quem está ganhando" só fazem sentido com board (flop ou turn).
  const ruasValidas: QuizStreet[] = tipo === 'equidade' ? ['preflop', 'flop', 'turn'] : ['flop', 'turn']
  const rua: QuizStreet = street && ruasValidas.includes(street) ? street : ruasValidas[Math.floor(Math.random() * ruasValidas.length)]
  const jogadores = numJogadores ?? (Math.random() < 0.6 ? 2 : 3)

  let maos: number[][] = []
  let board: number[] = []
  let alvo: number | undefined
  let outsCartas: number[] | undefined
  let placar: number[] = []

  for (let tentativa = 0; tentativa < 300; tentativa++) {
    ;({ maos, board } = sortearMaosEBoard(game, rua, jogadores))
    placar = rua === 'preflop' ? [] : placarAtual(game, maos, board)
    if (tipo !== 'outs') break
    // Escolhe um jogador que está atrás e precisa de 1 a 20 outs (pergunta "contável").
    const melhor = Math.max(...placar)
    const atras = embaralhar(placar.map((s, i) => (s < melhor ? i : -1)).filter((i) => i >= 0))
    let achou = false
    for (const j of atras) {
      const outs = calcularOuts(game, maos, board, j)
      if (outs.length >= 1 && outs.length <= 20) {
        alvo = j
        outsCartas = outs
        achou = true
        break
      }
    }
    if (achou) break
  }

  const categorias = placar.map(nomeCategoria)
  const calc = calcularEquidadeQuiz(game, maos, board)
  let alternativas: QuizAlternativa[]
  let vencedor: number | null | undefined

  if (tipo === 'outs' && alvo !== undefined && outsCartas) {
    alternativas = gerarAlternativasOuts(outsCartas.length)
  } else if (tipo === 'vencedor') {
    const melhor = Math.max(...placar)
    const lideres = placar.map((s, i) => (s === melhor ? i : -1)).filter((i) => i >= 0)
    vencedor = lideres.length === 1 ? lideres[0] : null
    alternativas = gerarAlternativasVencedor(vencedor, categorias)
  } else {
    // Fallback raro (não achou spot de outs): vira pergunta de equidade.
    tipo = 'equidade'
    alternativas = gerarAlternativas(arredondarPara100(calc.equidades))
  }

  return {
    tipo,
    game,
    street: rua,
    maos,
    board,
    equidades: calc.equidades,
    winPct: calc.winPct,
    tiePct: calc.tiePct,
    alternativas,
    simulacoes: calc.simulacoes,
    exata: calc.exata,
    categorias,
    alvo,
    outsCartas,
    vencedor
  }
}

// Monta o roteiro das perguntas: tipos selecionados em rodízio e ruas equilibradas.
export function sortearPlanoQuiz(
  tipos: QuizTipo[],
  total = QUIZ_TOTAL_PERGUNTAS,
  dist: QuizDistJogadores = QUIZ_DIST_JOGADORES_PADRAO
): { tipo: QuizTipo; street: QuizStreet; jogadores: number }[] {
  const lista = tipos.length > 0 ? tipos : ['equidade' as QuizTipo]
  const jogadores = sortearJogadoresQuiz(dist, total)
  const tiposSorteados = embaralhar(Array.from({ length: total }, (_, i) => lista[i % lista.length]))
  let contEq = Math.floor(Math.random() * 3)
  let contOutros = Math.floor(Math.random() * 2)
  return tiposSorteados.map((tipo, i) => {
    if (tipo === 'equidade') return { tipo, street: (['preflop', 'flop', 'turn'] as QuizStreet[])[contEq++ % 3], jogadores: jogadores[i] }
    return { tipo, street: (['flop', 'turn'] as QuizStreet[])[contOutros++ % 2], jogadores: jogadores[i] }
  })
}
