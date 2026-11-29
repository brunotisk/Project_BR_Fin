import { useEffect, useRef } from 'react'
import { Animated, Platform, Pressable, StyleSheet } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { colors } from '../theme'

const LARGURA = 44
const ALTURA = 26
const PADDING = 3
const BOLINHA = 20
const DESLOCAMENTO = LARGURA - BOLINHA - PADDING * 2

type ToggleProps = {
  value: boolean
  onValueChange?: (valor: boolean) => void
  disabled?: boolean
  accessibilityLabel?: string
  /** Cor do trilho ligado (padrão: colors.primary). */
  corAtiva?: string
  style?: StyleProp<ViewStyle>
}

/**
 * Interruptor liga/desliga com a mesma aparência no Web e no celular.
 * Substitui o `Switch` do React Native, que no Web pinta a bolinha ligada de verde-água
 * e maior que o trilho.
 */
export function Toggle({ value, onValueChange, disabled = false, accessibilityLabel, corAtiva = colors.primary, style }: ToggleProps) {
  const posicao = useRef(new Animated.Value(value ? 1 : 0)).current

  useEffect(() => {
    Animated.timing(posicao, { toValue: value ? 1 : 0, duration: 150, useNativeDriver: Platform.OS !== 'web' }).start()
  }, [posicao, value])

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange?.(!value)}
      style={[styles.trilho, { backgroundColor: value ? corAtiva : '#CBD5E1' }, disabled && styles.desativado, style]}
    >
      <Animated.View
        style={[styles.bolinha, { transform: [{ translateX: posicao.interpolate({ inputRange: [0, 1], outputRange: [0, DESLOCAMENTO] }) }] }]}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  trilho: {
    width: LARGURA,
    height: ALTURA,
    borderRadius: ALTURA / 2,
    padding: PADDING,
    justifyContent: 'center'
  },
  desativado: {
    opacity: 0.5
  },
  bolinha: {
    width: BOLINHA,
    height: BOLINHA,
    borderRadius: BOLINHA / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2
  }
})
