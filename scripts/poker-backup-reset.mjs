// Backup e reset dos dados antigos de Poker (Nhost).
//
// 1) Backup (não apaga nada):
//    node --env-file=.env scripts/poker-backup-reset.mjs backup
//    Grava backups/poker-<data>/ com um JSON por tabela, as fotos do bucket
//    poker-fotos e um manifest.json com as contagens por usuário.
//
// 2) Simulação do reset (não apaga nada):
//    node --env-file=.env scripts/poker-backup-reset.mjs reset --backup=backups/poker-<data> --usuario=<email>
//    (ou --todos no lugar de --usuario)
//
// 3) Reset de verdade: o mesmo comando com --confirmar.
//    Só roda se o backup informado existir, estiver íntegro e cobrir todas as
//    linhas que serão apagadas. Apaga tudo numa transação e depois remove as
//    fotos do Storage.
//
// 4) Aplicar o schema novo (só cria tabelas, não apaga):
//    node --env-file=.env scripts/poker-backup-reset.mjs schema
//
// 5) Aplicar outra migração de Poker (ex.: 006):
//    node --env-file=.env scripts/poker-backup-reset.mjs migrar nhost/migrations/006_poker_movimentos_ajuste.sql
import pg from 'pg'
import fs from 'node:fs'
import path from 'node:path'

const { Pool } = pg
const subdomain = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN
const region = process.env.EXPO_PUBLIC_NHOST_REGION
const adminSecret = process.env.ADM_SECRET_HASURA_NHOST
const connectionString = process.env.EXPO_CS_NHOST
if (!subdomain || !region || !adminSecret || !connectionString) {
  throw new Error('Configure os endpoints Nhost, ADM_SECRET_HASURA_NHOST e EXPO_CS_NHOST no .env local.')
}

const TABELAS = ['lancamentos_ma', 'poker_sessoes', 'poker_sessoes_cashout', 'poker_dias_bloqueados', 'poker_sessao_fotos']
// Ordem de exclusão: fotos e dependentes primeiro.
const ORDEM_EXCLUSAO = ['poker_sessao_fotos', 'poker_sessoes_cashout', 'poker_sessoes', 'poker_dias_bloqueados', 'lancamentos_ma']
const BUCKET = 'poker-fotos'
const storageUrl = `https://${subdomain}.storage.${region}.nhost.run/v1/files`

const [modo, ...resto] = process.argv.slice(2)
const args = Object.fromEntries(resto.map((item) => {
  const [chave, ...valor] = item.replace(/^--/, '').split('=')
  return [chave, valor.length ? valor.join('=') : true]
}))

const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 })

async function tabelaExiste(nome) {
  const { rows } = await pool.query("select to_regclass($1) is not null as existe", [`public.${nome}`])
  return rows[0].existe
}

async function contagensPorUsuario() {
  const resultado = {}
  for (const tabela of TABELAS) {
    if (!(await tabelaExiste(tabela))) { resultado[tabela] = null; continue }
    const { rows } = await pool.query(
      `select coalesce(u.email, t.usuario_id::text) as usuario, count(*)::int as linhas
         from public.${tabela} t left join auth.users u on u.id = t.usuario_id
        group by 1 order by 1`
    )
    resultado[tabela] = Object.fromEntries(rows.map((row) => [row.usuario, row.linhas]))
  }
  const { rows } = await pool.query('select count(*)::int as n from storage.files where bucket_id = $1', [BUCKET])
  resultado['storage:poker-fotos'] = rows[0].n
  return resultado
}

function nomeSeguro(texto) {
  return String(texto).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120)
}

async function backup() {
  const carimbo = new Date().toISOString().replace(/[:.]/g, '-')
  const pasta = path.resolve('backups', `poker-${carimbo}`)
  fs.mkdirSync(path.join(pasta, 'fotos'), { recursive: true })
  const manifest = { criado_em: new Date().toISOString(), tabelas: {}, fotos: { esperadas: 0, baixadas: 0, falhas: [] } }

  for (const tabela of TABELAS) {
    if (!(await tabelaExiste(tabela))) { manifest.tabelas[tabela] = { existe: false }; continue }
    const { rows } = await pool.query(`select * from public.${tabela}`)
    const arquivo = path.join(pasta, `${tabela}.json`)
    fs.writeFileSync(arquivo, JSON.stringify(rows, null, 2))
    const relido = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
    if (relido.length !== rows.length) throw new Error(`Backup de ${tabela} ficou incompleto.`)
    manifest.tabelas[tabela] = { existe: true, linhas: rows.length, ids: rows.map((row) => row.id) }
    console.log(`${tabela}: ${rows.length} linhas`)
  }

  const { rows: arquivos } = await pool.query(
    'select id, name, mime_type, size, uploaded_by_user_id, created_at from storage.files where bucket_id = $1',
    [BUCKET]
  )
  fs.writeFileSync(path.join(pasta, 'storage-files.json'), JSON.stringify(arquivos, null, 2))
  manifest.fotos.esperadas = arquivos.length
  for (const arquivo of arquivos) {
    const resposta = await fetch(`${storageUrl}/${arquivo.id}`, { headers: { 'x-hasura-admin-secret': adminSecret } })
    if (!resposta.ok) { manifest.fotos.falhas.push({ id: arquivo.id, status: resposta.status }); continue }
    const bytes = Buffer.from(await resposta.arrayBuffer())
    fs.writeFileSync(path.join(pasta, 'fotos', `${arquivo.id}__${nomeSeguro(arquivo.name)}`), bytes)
    manifest.fotos.baixadas += 1
  }
  console.log(`fotos: ${manifest.fotos.baixadas}/${manifest.fotos.esperadas} baixadas`)

  manifest.contagens_por_usuario = await contagensPorUsuario()
  fs.writeFileSync(path.join(pasta, 'manifest.json'), JSON.stringify(manifest, null, 2))
  console.log(JSON.stringify(manifest.contagens_por_usuario, null, 2))
  if (manifest.fotos.falhas.length) {
    console.log(`ATENÇÃO: ${manifest.fotos.falhas.length} fotos não baixaram. Não rode o reset com este backup.`)
    process.exitCode = 2
  }
  console.log(`Backup gravado em ${pasta}`)
}

async function reset() {
  if (!args.backup) throw new Error('Informe --backup=<pasta do backup>.')
  if (!args.usuario && !args.todos) throw new Error('Informe --usuario=<email> ou --todos.')
  const pasta = path.resolve(String(args.backup))
  const manifest = JSON.parse(fs.readFileSync(path.join(pasta, 'manifest.json'), 'utf8'))
  if (manifest.fotos.falhas.length) throw new Error('O backup tem fotos que não baixaram. Faça um novo backup.')

  let usuarioId = null
  if (args.usuario) {
    const { rows } = await pool.query('select id::text as id from auth.users where lower(email) = lower($1)', [String(args.usuario)])
    if (rows.length !== 1) throw new Error(`Usuário ${args.usuario} não encontrado (ou duplicado).`)
    usuarioId = rows[0].id
  }
  const filtro = usuarioId ? 'where usuario_id = $1' : ''
  const params = usuarioId ? [usuarioId] : []

  // Todas as linhas a apagar precisam estar no backup.
  const plano = {}
  for (const tabela of ORDEM_EXCLUSAO) {
    if (!manifest.tabelas[tabela]?.existe) continue
    const { rows } = await pool.query(`select id from public.${tabela} ${filtro}`, params)
    const noBackup = new Set(manifest.tabelas[tabela].ids)
    const fora = rows.filter((row) => !noBackup.has(row.id))
    if (fora.length) throw new Error(`${tabela}: ${fora.length} linhas novas desde o backup. Faça um novo backup antes do reset.`)
    plano[tabela] = rows.length
  }

  const { rows: fotos } = await pool.query(
    `select storage_path, thumbnail_path from public.poker_sessao_fotos ${filtro}`, params
  ).catch(() => ({ rows: [] }))
  const nomesFotos = [...new Set(fotos.flatMap((foto) => [foto.storage_path, foto.thumbnail_path]).filter(Boolean))]
  const { rows: arquivos } = usuarioId
    ? await pool.query('select id, name from storage.files where bucket_id = $1 and name = any($2)', [BUCKET, nomesFotos])
    : await pool.query('select id, name from storage.files where bucket_id = $1', [BUCKET])
  const backupArquivos = new Set(JSON.parse(fs.readFileSync(path.join(pasta, 'storage-files.json'), 'utf8')).map((item) => item.id))
  const arquivosFora = arquivos.filter((arquivo) => !backupArquivos.has(arquivo.id))
  if (arquivosFora.length) throw new Error(`${arquivosFora.length} fotos novas desde o backup. Faça um novo backup antes do reset.`)
  plano['storage:poker-fotos'] = arquivos.length

  console.log(`Escopo: ${usuarioId ? args.usuario : 'TODOS os usuários'}`)
  console.log('Linhas que serão apagadas:', JSON.stringify(plano, null, 2))
  if (!args.confirmar) { console.log('Simulação apenas. Nada foi apagado. Use --confirmar para executar.'); return }

  const cliente = await pool.connect()
  try {
    await cliente.query('begin')
    for (const tabela of ORDEM_EXCLUSAO) {
      if (!(tabela in plano)) continue
      const { rowCount } = await cliente.query(`delete from public.${tabela} ${filtro}`, params)
      if (rowCount !== plano[tabela]) throw new Error(`${tabela}: esperava apagar ${plano[tabela]}, apagaria ${rowCount}. Cancelado.`)
      console.log(`${tabela}: ${rowCount} apagadas`)
    }
    await cliente.query('commit')
  } catch (erro) {
    await cliente.query('rollback')
    throw erro
  } finally {
    cliente.release()
  }

  let removidas = 0
  for (const arquivo of arquivos) {
    const resposta = await fetch(`${storageUrl}/${arquivo.id}`, { method: 'DELETE', headers: { 'x-hasura-admin-secret': adminSecret } })
    if (resposta.ok) removidas += 1
    else console.log(`Falha ao remover foto ${arquivo.id} (${resposta.status})`)
  }
  console.log(`fotos removidas: ${removidas}/${arquivos.length}`)
  console.log('Contagens depois do reset:', JSON.stringify(await contagensPorUsuario(), null, 2))
}

async function schema() {
  const sql = fs.readFileSync(path.resolve('nhost/migrations/005_poker_sessoes_jogos.sql'), 'utf8')
  await pool.query(sql)
  for (const tabela of ['poker_sessoes_clube', 'poker_jogos', 'poker_movimentos']) {
    console.log(`${tabela}: ${(await tabelaExiste(tabela)) ? 'ok' : 'NÃO criada'}`)
  }
  console.log('Agora rode: npm run nhost:metadata')
}

try {
  if (modo === 'backup') await backup()
  else if (modo === 'reset') await reset()
  else if (modo === 'schema') await schema()
  else if (modo === 'migrar') {
    const arquivo = resto[0]
    if (!arquivo || !/^nhost\/migrations\/0\d\d_poker_[\w-]+\.sql$/.test(arquivo)) throw new Error('Informe o arquivo: nhost/migrations/0NN_poker_*.sql')
    await pool.query(fs.readFileSync(path.resolve(arquivo), 'utf8'))
    console.log(`${arquivo}: aplicado`)
  }
  else if (modo === 'contagens') console.log(JSON.stringify(await contagensPorUsuario(), null, 2))
  else throw new Error('Use: backup | reset | schema | contagens')
} finally {
  await pool.end()
}
