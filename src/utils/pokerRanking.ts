// Ranking de mãos (aba Learn): sorteia 4 mãos iniciais e o jogador ordena da mais forte para a mais fraca.
// A força é a equidade de cada mão num all-in pré-flop entre as 4 (mesmo cálculo do Quiz/Calculadora).

import { calcularEquidadeQuiz } from './pokerQuiz'
import type { QuizGame } from './pokerQuiz'
import { getRequiredCardCount } from './ploEquity'
import type { PokerGameVariant } from './ploEquity'

export type RankingGame = QuizGame

export const RANKING_NUM_MAOS = 4
export const RANKING_TOTAL_RODADAS = 10
// Mãos com equidades a menos de 2 p.p. contam como empate técnico: qualquer ordem entre elas vale.
export const RANKING_TOLERANCIA = 2

export interface RankingRodada {
  game: RankingGame
  maos: number[][] // na ordem em que aparecem na tela
  equidades: number[] // % de cada mão no all-in entre as 4
  ordemCorreta: number[] // índices de maos, da melhor para a pior
  simulacoes: number
}

export interface RankingCorrecao {
  posicoesCertas: boolean[] // por posição escolhida (1º, 2º, ...)
  acertos: number
  perfeita: boolean
}

export function gerarRodadaRanking(game: RankingGame): RankingRodada {
  const cartasPorMao = getRequiredCardCount(game as PokerGameVariant)
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  const maos: number[][] = []
  for (let m = 0; m < RANKING_NUM_MAOS; m++) {
    maos.push(deck.slice(m * cartasPorMao, (m + 1) * cartasPorMao).sort((a, b) => b - a))
  }
  const calc = calcularEquidadeQuiz(game, maos, [])
  const ordemCorreta = maos.map((_, i) => i).sort((a, b) => calc.equidades[b] - calc.equidades[a])
  return { game, maos, equidades: calc.equidades, ordemCorreta, simulacoes: calc.simulacoes }
}

// A posição k está certa se a mão escolhida ali tem a equidade da k-ésima melhor (com tolerância de empate técnico).
export function corrigirRanking(rodada: RankingRodada, ordemEscolhida: number[]): RankingCorrecao {
  const posicoesCertas = ordemEscolhida.map((maoIdx, k) => {
    const esperada = rodada.equidades[rodada.ordemCorreta[k]]
    return Math.abs(rodada.equidades[maoIdx] - esperada) < RANKING_TOLERANCIA
  })
  const acertos = posicoesCertas.filter(Boolean).length
  return { posicoesCertas, acertos, perfeita: acertos === ordemEscolhida.length }
}
