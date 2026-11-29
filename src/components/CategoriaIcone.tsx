import { StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'

type NomeIonicons = keyof typeof Ionicons.glyphMap

// As categorias padrão do banco usam nomes de outra família (Feather/Lucide), que não existem
// no Ionicons e viravam "?" de tamanho diferente. Mapeia para o equivalente no Ionicons.
const EQUIVALENTES: Record<string, NomeIonicons> = {
  utensils: 'restaurant-outline',
  gamepad: 'game-controller-outline',
  'shopping-bag': 'bag-handle-outline',
  'more-horizontal': 'ellipsis-horizontal',
  'plus-circle': 'add-circle-outline',
  dollar: 'cash-outline',
  'dollar-sign': 'cash-outline',
  'credit-card': 'card-outline',
  coffee: 'cafe-outline',
  film: 'film-outline',
  gift: 'gift-outline',
  zap: 'flash-outline',
  activity: 'pulse-outline'
}

const FALLBACK: NomeIonicons = 'pricetag-outline'

export type IconeResolvido = { tipo: 'ionicons'; nome: NomeIonicons } | { tipo: 'emoji'; texto: string }

const existe = (nome: string): nome is NomeIonicons => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, nome)

/** Converte o valor salvo em `categorias.icone` em algo que sempre renderiza do mesmo tamanho. */
export function resolverIconeCategoria(icone: string | null | undefined, padrao: NomeIonicons = FALLBACK): IconeResolvido {
  const valor = (icone || '').trim()
  if (!valor) return { tipo: 'ionicons', nome: padrao }
  // Emoji ou outro símbolo fora do ASCII.
  if (/[^\x00-\x7F]/.test(valor)) return { tipo: 'emoji', texto: valor }
  const nome = valor.toLowerCase()
  if (EQUIVALENTES[nome]) return { tipo: 'ionicons', nome: EQUIVALENTES[nome] }
  // Prefere a versão contornada, para todos terem o mesmo peso visual.
  if (!nome.endsWith('-outline') && existe(`${nome}-outline`)) return { tipo: 'ionicons', nome: `${nome}-outline` as NomeIonicons }
  if (existe(nome)) return { tipo: 'ionicons', nome }
  return { tipo: 'ionicons', nome: padrao }
}

/** Só o desenho do ícone da categoria (sem fundo), já com o nome corrigido. */
export function IconeCategoria({ icone, size, color, padrao }: { icone: string | null | undefined; size: number; color: string; padrao?: NomeIonicons }) {
  const resolvido = resolverIconeCategoria(icone, padrao)
  if (resolvido.tipo === 'emoji') {
    return <Text style={[styles.emoji, { fontSize: size - 1, lineHeight: size + 2, width: size + 2 }]}>{resolvido.texto}</Text>
  }
  return <Ionicons name={resolvido.nome} size={size} color={color} />
}

type CategoriaIconeProps = {
  icone: string | null | undefined
  cor?: string | null
  /** Quando o chip está selecionado com fundo escuro. */
  invertido?: boolean
  style?: StyleProp<ViewStyle>
}

/** Ícone de categoria num círculo de 22px, igual para emoji, Ionicons ou nome inválido. */
export function CategoriaIcone({ icone, cor, invertido = false, style }: CategoriaIconeProps) {
  const corIcone = invertido ? '#FFFFFF' : cor || colors.primary
  const fundo = invertido ? 'rgba(255,255,255,0.22)' : cor ? `${cor}26` : colors.primaryLight
  const resolvido = resolverIconeCategoria(icone)
  return (
    <View style={[styles.slot, { backgroundColor: fundo }, style]}>
      {resolvido.tipo === 'emoji'
        ? <Text style={styles.emojiSlot}>{resolvido.texto}</Text>
        : <Ionicons name={resolvido.nome} size={14} color={corIcone} />}
    </View>
  )
}

const styles = StyleSheet.create({
  slot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  emojiSlot: { fontSize: 13, lineHeight: 16, textAlign: 'center', includeFontPadding: false },
  emoji: { textAlign: 'center', includeFontPadding: false }
})
