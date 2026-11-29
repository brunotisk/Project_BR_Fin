alter table public.preferencias_acesso_modulos add column if not exists poker_ativo boolean not null default true;
update public.preferencias_acesso_modulos set poker_ativo = financeiro_ativo;
