-- Poker: sessões, jogos e movimentos (hierarquia Sessão -> Jogos -> Movimentos).
-- SÓ CRIA tabelas novas. Não altera nem apaga lancamentos_ma, poker_sessoes,
-- poker_sessoes_cashout, poker_dias_bloqueados nem poker_sessao_fotos.
-- NÃO APLICAR antes da confirmação do plano (backup + migrar/resetar).
-- Depois de aplicar no SQL editor do Nhost, rode `npm run nhost:metadata`
-- para o Hasura rastrear as tabelas e criar as permissões por usuario_id.
-- Reversão: DROP TABLE public.poker_movimentos, public.poker_jogos,
--           public.poker_sessoes_clube;

CREATE OR REPLACE FUNCTION public.poker_set_atualizado_em()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.atualizado_em = now();
  RETURN NEW;
END;
$$;

-- 1) Sessão: um dia de jogo em um clube.
CREATE TABLE IF NOT EXISTS public.poker_sessoes_clube (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data date NOT NULL,
  mes_base text,
  local text NOT NULL,
  clube_id uuid,
  status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'encerrada')),
  iniciada_em timestamptz NOT NULL DEFAULT now(),
  encerrada_em timestamptz,
  origem text NOT NULL DEFAULT 'app' CHECK (origem IN ('app', 'legado')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- No máximo uma sessão ativa por usuário (mesma regra do app).
CREATE UNIQUE INDEX IF NOT EXISTS poker_sessoes_clube_uma_ativa_idx
  ON public.poker_sessoes_clube (usuario_id) WHERE status = 'ativa';
CREATE INDEX IF NOT EXISTS poker_sessoes_clube_usuario_data_idx
  ON public.poker_sessoes_clube (usuario_id, data);

-- 2) Jogo: um cash game ou torneio dentro da sessão.
CREATE TABLE IF NOT EXISTS public.poker_jogos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sessao_id uuid NOT NULL REFERENCES public.poker_sessoes_clube(id) ON DELETE CASCADE,
  modalidade text NOT NULL CHECK (modalidade IN ('cash', 'torneio', 'legado')),
  variante text CHECK (variante IN ('texas', 'omaha')),
  torneio_id text,
  torneio_nome text,
  torneio_hora text,
  valor_buyin numeric(14, 2),
  valor_addon numeric(14, 2),
  valor_rebuy numeric(14, 2),
  valor_taxa numeric(14, 2),
  valor_double_late numeric(14, 2),
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'finalizado')),
  itm boolean,
  ordem integer NOT NULL DEFAULT 0,
  iniciado_em timestamptz NOT NULL DEFAULT now(),
  finalizado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS poker_jogos_sessao_idx
  ON public.poker_jogos (sessao_id, ordem);
CREATE INDEX IF NOT EXISTS poker_jogos_usuario_idx
  ON public.poker_jogos (usuario_id, status);

-- 3) Movimento: cada entrada (buy-in, late, rebuy, add-on, fichas...) ou cashout.
CREATE TABLE IF NOT EXISTS public.poker_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  jogo_id uuid NOT NULL REFERENCES public.poker_jogos(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('entrada', 'cashout')),
  subtipo text NOT NULL CHECK (subtipo IN (
    'buyin', 'late', 'double_late', 'rebuy', 'addon', 'fichas',
    'cashout_parcial', 'cashout_final', 'premio_itm', 'legado'
  )),
  descricao text NOT NULL DEFAULT '',
  valor numeric(14, 2) NOT NULL DEFAULT 0 CHECK (valor >= 0),
  taxa_cartao numeric(14, 2) NOT NULL DEFAULT 0,
  forma_pagamento text CHECK (forma_pagamento IN ('debito', 'credito', 'pix')),
  cartao_nome text,
  mes_base text,
  lancamento_ma_id uuid REFERENCES public.lancamentos_ma(id) ON DELETE SET NULL,
  ocorrido_em timestamptz NOT NULL DEFAULT now(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (tipo = 'entrada' AND subtipo IN ('buyin', 'late', 'double_late', 'rebuy', 'addon', 'fichas', 'legado'))
    OR (tipo = 'cashout' AND subtipo IN ('cashout_parcial', 'cashout_final', 'premio_itm', 'legado'))
  )
);

CREATE INDEX IF NOT EXISTS poker_movimentos_jogo_idx
  ON public.poker_movimentos (jogo_id, ocorrido_em);
CREATE INDEX IF NOT EXISTS poker_movimentos_usuario_idx
  ON public.poker_movimentos (usuario_id, ocorrido_em);
CREATE INDEX IF NOT EXISTS poker_movimentos_lancamento_idx
  ON public.poker_movimentos (lancamento_ma_id);

DROP TRIGGER IF EXISTS poker_sessoes_clube_atualizado_em ON public.poker_sessoes_clube;
CREATE TRIGGER poker_sessoes_clube_atualizado_em BEFORE UPDATE ON public.poker_sessoes_clube
  FOR EACH ROW EXECUTE FUNCTION public.poker_set_atualizado_em();
DROP TRIGGER IF EXISTS poker_jogos_atualizado_em ON public.poker_jogos;
CREATE TRIGGER poker_jogos_atualizado_em BEFORE UPDATE ON public.poker_jogos
  FOR EACH ROW EXECUTE FUNCTION public.poker_set_atualizado_em();
DROP TRIGGER IF EXISTS poker_movimentos_atualizado_em ON public.poker_movimentos;
CREATE TRIGGER poker_movimentos_atualizado_em BEFORE UPDATE ON public.poker_movimentos
  FOR EACH ROW EXECUTE FUNCTION public.poker_set_atualizado_em();
