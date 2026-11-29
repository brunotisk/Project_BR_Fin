-- Grupos de categorias: o usuário cria grupos e liga cada categoria de despesa a um grupo.

create table if not exists public.grupos_categorias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  nome text not null,
  cor text,
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  constraint grupos_categorias_nome_not_empty check (length(trim(nome)) > 0)
);

comment on table public.grupos_categorias is 'Grupos que organizam as categorias de despesa do usuário.';

create unique index if not exists grupos_categorias_usuario_nome_unico
  on public.grupos_categorias (usuario_id, lower(nome));

alter table public.grupos_categorias enable row level security;
drop policy if exists "Usuário gerencia os próprios grupos de categorias" on public.grupos_categorias;
create policy "Usuário gerencia os próprios grupos de categorias"
  on public.grupos_categorias
  for all
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

-- Ao excluir um grupo, as categorias dele ficam "Sem grupo".
alter table public.categorias
  add column if not exists grupo_id uuid references public.grupos_categorias(id) on delete set null;

create index if not exists categorias_grupo_id_idx on public.categorias (grupo_id);
