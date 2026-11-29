import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { carregarCategoria, carregarGruposCategorias, salvarCategoria } from '../services/categoriasService'
import { GrupoCategoria } from '../types'
import { colors } from '../theme'
import { Input } from '../components/Input'
import { Button } from '../components/Button'
import { notify } from '../utils/notify'
import type { RootStackParamList } from '../navigation/AppNavigator'

const ICONES_SUGERIDOS: (keyof typeof Ionicons.glyphMap)[] = [
  'cart-outline', 'restaurant-outline', 'car-outline', 'home-outline',
  'cash-outline', 'fitness-outline', 'airplane-outline', 'medical-outline',
  'school-outline', 'game-controller-outline', 'gift-outline', 'briefcase-outline'
]

const CORES_CATEGORIA = [
  '#EF4444', '#F97316', '#F59E0B', '#10B981', '#06B6D4',
  '#2563EB', '#6366F1', '#8B5CF6', '#EC4899', '#64748B'
]

export function NovaCategoriaScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<any>>()
  const route = useRoute<RouteProp<RootStackParamList, 'NovaCategoria'>>()
  const categoriaId = route.params?.categoriaId
  const editando = Boolean(categoriaId)

  const [nome, setNome] = useState('')
  // Esta tela cadastra só categorias de despesa; receitas não são criadas por aqui.
  const [icone, setIcone] = useState<string>('cart-outline')
  const [cor, setCor] = useState(CORES_CATEGORIA[0])
  const [grupoId, setGrupoId] = useState<string | null>(route.params?.grupoId ?? null)
  const [grupos, setGrupos] = useState<GrupoCategoria[]>([])
  const [gruposDisponiveis, setGruposDisponiveis] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    async function carregar() {
      try {
        const [resGrupos, categoria] = await Promise.all([
          carregarGruposCategorias(),
          categoriaId ? carregarCategoria(categoriaId) : Promise.resolve(null)
        ])
        if (!ativo) return
        setGrupos(resGrupos.grupos)
        setGruposDisponiveis(resGrupos.disponivel)
        if (categoria) {
          setNome(categoria.nome)
          if (categoria.icone) setIcone(categoria.icone)
          if (categoria.cor) setCor(categoria.cor)
          setGrupoId(categoria.grupo_id ?? null)
        }
      } catch (err: any) {
        if (ativo) notify('Erro ao carregar', err?.message || 'Não foi possível carregar a categoria.')
      } finally {
        if (ativo) setCarregando(false)
      }
    }
    void carregar()
    return () => { ativo = false }
  }, [categoriaId])

  useEffect(() => {
    navigation.setOptions({ title: editando ? 'Editar categoria' : 'Nova categoria' })
  }, [editando, navigation])

  async function handleSalvar() {
    if (!nome.trim()) {
      setErro('Informe o nome da categoria')
      return
    }

    setLoading(true)
    setErro('')

    try {
      // Grupo só é enviado se a migration de grupos estiver aplicada.
      const grupoValido = grupoId && grupos.some((grupo) => grupo.id === grupoId) ? grupoId : null
      await salvarCategoria({ nome, icone, cor, grupo_id: grupoValido }, { id: categoriaId, comGrupo: gruposDisponiveis })
      notify('Sucesso!', editando ? 'Categoria atualizada.' : 'Categoria criada com sucesso.')
      navigation.goBack()
    } catch (err: any) {
      notify('Erro ao salvar categoria', err?.message || 'Falha ao salvar a categoria.')
    } finally {
      setLoading(false)
    }
  }

  if (carregando) {
    return <View style={[styles.container, { alignItems: 'center', justifyContent: 'center', flex: 1 }]}><ActivityIndicator color={colors.primary} /></View>
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.form}>
        <Input
          label="Nome da categoria *"
          placeholder="Ex: Mercado, Transporte, Lazer"
          value={nome}
          onChangeText={setNome}
          error={erro}
        />

        {gruposDisponiveis ? (
          <View style={styles.section}>
            <Text style={styles.label}>Grupo</Text>
            <View style={styles.chips}>
              {[{ id: null as string | null, nome: 'Sem grupo' }, ...grupos.map((grupo) => ({ id: grupo.id as string | null, nome: grupo.nome }))].map((opcao) => {
                const selecionado = grupoId === opcao.id
                return (
                  <TouchableOpacity
                    key={opcao.id ?? 'sem-grupo'}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selecionado }}
                    accessibilityLabel={`Grupo ${opcao.nome}`}
                    onPress={() => setGrupoId(opcao.id)}
                    style={[styles.chip, selecionado && styles.chipSelecionado]}
                  >
                    <Ionicons name={opcao.id ? 'folder-open-outline' : 'albums-outline'} size={14} color={selecionado ? '#fff' : colors.muted} />
                    <Text numberOfLines={1} style={[styles.chipTexto, selecionado && styles.chipTextoSelecionado]}>{opcao.nome}</Text>
                  </TouchableOpacity>
                )
              })}
            </View>
            {grupos.length === 0 && <Text style={styles.dica}>Crie grupos na tela de categorias.</Text>}
          </View>
        ) : (
          <Text style={styles.dica}>Rode a migração de grupos para habilitar os grupos de categorias.</Text>
        )}

        <View style={styles.section}>
          <Text style={styles.label}>Ícone</Text>
          <View style={styles.iconesGrid}>
            {ICONES_SUGERIDOS.map((item) => (
              <TouchableOpacity
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: icone === item }}
                accessibilityLabel={`Ícone ${item}`}
                onPress={() => setIcone(item)}
                style={[
                  styles.iconeBtn,
                  icone === item && { backgroundColor: cor + '20', borderColor: cor }
                ]}
              >
                <Ionicons name={item} size={22} color={icone === item ? cor : colors.muted} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Cor</Text>
          <View style={styles.coresGrid}>
            {CORES_CATEGORIA.map((c) => (
              <TouchableOpacity
                key={c}
                accessibilityRole="button"
                accessibilityState={{ selected: cor === c }}
                accessibilityLabel={`Cor ${c}`}
                onPress={() => setCor(c)}
                style={[styles.circuloCor, { backgroundColor: c }, cor === c && styles.circuloSelecionado]}
              />
            ))}
          </View>
        </View>

        <View style={styles.actions}>
          <Button title={editando ? 'Salvar alterações' : 'Salvar categoria'} onPress={handleSalvar} loading={loading} />
          <Button title="Cancelar" onPress={() => navigation.goBack()} variant="secondary" />
        </View>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: colors.background, minHeight: '100%' },
  form: { backgroundColor: colors.surface, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 14 },
  section: { gap: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  dica: { fontSize: 12, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 32, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  chipSelecionado: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipTexto: { flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: colors.textSecondary },
  chipTextoSelecionado: { color: '#fff' },
  iconesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconeBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  coresGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  circuloCor: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  circuloSelecionado: { borderColor: colors.text, transform: [{ scale: 1.15 }] },
  actions: { marginTop: 6, gap: 10 }
})
