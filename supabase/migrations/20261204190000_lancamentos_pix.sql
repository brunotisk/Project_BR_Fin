-- Lançamentos PIX do simulador de caixa (Cartões), com data e clube/local.
-- Pendentes aparecem no simulador; ao atualizar a conta corrente viram
-- "transferido" e ao zerar o simulador viram "cancelado" (histórico preservado).
create table if not exists public.lancamentos_pix (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  data date,
  clube text,
  descricao text not null default '',
  valor numeric(14, 2) not null check (valor <> 0),
  status text not null default 'pendente' check (status in ('pendente', 'transferido', 'cancelado')),
  transferido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists lancamentos_pix_usuario_status_idx
  on public.lancamentos_pix (usuario_id, status, criado_em);
create index if not exists lancamentos_pix_usuario_data_idx
  on public.lancamentos_pix (usuario_id, data);

alter table public.lancamentos_pix enable row level security;
drop policy if exists "Usuário gerencia seus lançamentos PIX" on public.lancamentos_pix;
create policy "Usuário gerencia seus lançamentos PIX"
  on public.lancamentos_pix
  for all
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
