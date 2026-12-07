import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { getCardData, SUIT_NAMES } from '../utils/ploEquity'

// Carta de baralho 4 cores usada no Learn (Quiz e Ranking).
// Índice no canto (valor + naipe pequeno) e naipe grande no canto oposto, com ícones vetoriais
// (os símbolos ♠♥♦♣ em texto viram emoji em alguns aparelhos e mudam de tamanho/cor).

const ICONE_NAIPE: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  s: 'cards-spade',
  h: 'cards-heart',
  d: 'cards-diamond',
  c: 'cards-club'
}

// Fundo levemente tingido com a cor do naipe, para reconhecer o naipe de relance.
const FUNDO_NAIPE: Record<string, string> = {
  s: '#F8FAFC',
  h: '#FFF5F5',
  d: '#F3F7FF',
  c: '#F2FBF5'
}

const BORDA_NAIPE: Record<string, string> = {
  s: '#CBD5E1',
  h: '#FCA5A5',
  d: '#93C5FD',
  c: '#86EFAC'
}

type Tamanho = 'normal' | 'pequena'

const MEDIDAS: Record<Tamanho, { w: number; h: number; rank: number; naipeCanto: number; naipeGrande: number; raio: number }> = {
  normal: { w: 48, h: 66, rank: 21, naipeCanto: 12, naipeGrande: 28, raio: 8 },
  pequena: { w: 40, h: 56, rank: 18, naipeCanto: 10, naipeGrande: 22, raio: 7 }
}

export function PlayingCard({ cardId, pequena }: { cardId: number; pequena?: boolean }) {
  const card = getCardData(cardId)
  const m = MEDIDAS[pequena ? 'pequena' : 'normal']
  const valor = card.rank === 'T' ? '10' : card.rank
  return (
    <View
      accessibilityLabel={`${valor} de ${SUIT_NAMES[card.suit]}`}
      style={[
        styles.carta,
        { width: m.w, height: m.h, borderRadius: m.raio, backgroundColor: FUNDO_NAIPE[card.suit], borderColor: BORDA_NAIPE[card.suit] }
      ]}
    >
      <View style={styles.indice}>
        <Text
          style={[styles.rank, { fontSize: valor === '10' ? m.rank - 3 : m.rank, lineHeight: m.rank + 1, color: card.color, letterSpacing: valor === '10' ? -1.5 : 0 }]}
          allowFontScaling={false}
        >
          {valor}
        </Text>
        <MaterialCommunityIcons name={ICONE_NAIPE[card.suit]} size={m.naipeCanto} color={card.color} style={styles.naipeCanto} />
      </View>
      <MaterialCommunityIcons name={ICONE_NAIPE[card.suit]} size={m.naipeGrande} color={card.color} style={styles.naipeGrande} />
    </View>
  )
}

const styles = StyleSheet.create({
  carta: {
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2
  },
  indice: {
    position: 'absolute',
    top: 3,
    left: 4,
    alignItems: 'center'
  },
  rank: {
    fontWeight: '900',
    includeFontPadding: false
  },
  naipeCanto: {
    marginTop: -1
  },
  naipeGrande: {
    position: 'absolute',
    right: 3,
    bottom: 2
  }
})
