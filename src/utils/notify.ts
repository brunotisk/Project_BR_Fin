import { Alert, Platform } from 'react-native'

/**
 * Mostra um aviso ao usuário em qualquer plataforma.
 * No Web, `Alert.alert` do React Native não faz nada, então usamos `window.alert`.
 */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title
    globalThis.alert(text)
    return
  }
  Alert.alert(title, message)
}

/**
 * Pede confirmação ao usuário em qualquer plataforma. Resolve `true` se ele confirmar.
 * No Web usa `window.confirm`; no celular, `Alert.alert` com Cancelar e a ação.
 */
export function confirmar(title: string, message: string, textoConfirmar = 'Confirmar', destrutivo = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm(`${title}\n\n${message}`))
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: textoConfirmar, style: destrutivo ? 'destructive' : 'default', onPress: () => resolve(true) }
    ], { cancelable: true, onDismiss: () => resolve(false) })
  })
}
