import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import { PokerQuiz } from './PokerQuiz'
import { PokerRanking } from './PokerRanking'

type ModoLearn = 'quiz' | 'ranking'

const MODOS: { id: ModoLearn; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'quiz', label: 'Quiz', icon: 'help-circle-outline' },
  { id: 'ranking', label: 'Ranking de mãos', icon: 'podium-outline' }
]

// Aba Learn do Poker: alterna entre o Quiz e o Ranking de mãos.
// onFocoChange avisa a tela do Poker quando um jogo começa/termina, para esconder o cabeçalho e os botões.
export function PokerLearn({ onFocoChange }: { onFocoChange?: (emJogo: boolean) => void }) {
  const [modo, setModo] = useState<ModoLearn>('quiz')
  const [emJogo, setEmJogo] = useState(false)

  useEffect(() => {
    onFocoChange?.(emJogo)
  }, [emJogo, onFocoChange])

  // Ao sair da aba Learn, devolve o cabeçalho.
  useEffect(() => () => onFocoChange?.(false), [onFocoChange])

  return (
    <View>
      {!emJogo && <View style={styles.seletor}>
        {MODOS.map((m) => {
          const ativo = modo === m.id
          return (
            <TouchableOpacity
              key={m.id}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              onPress={() => setModo(m.id)}
              style={[styles.opcao, ativo && styles.opcaoAtiva]}
            >
              <Ionicons name={m.icon} size={15} color={ativo ? colors.primary : colors.muted} />
              <Text style={[styles.opcaoTexto, ativo && styles.opcaoTextoAtivo]}>{m.label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>}
      {modo === 'quiz' ? <PokerQuiz onEmJogoChange={setEmJogo} /> : <PokerRanking onEmJogoChange={setEmJogo} />}
    </View>
  )
}

const styles = StyleSheet.create({
  seletor: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    backgroundColor: colors.border,
    borderRadius: 10,
    padding: 3,
    gap: 3,
    marginBottom: 12
  },
  opcao: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8
  },
  opcaoAtiva: {
    backgroundColor: colors.surface
  },
  opcaoTexto: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted
  },
  opcaoTextoAtivo: {
    color: colors.primary
  }
})
