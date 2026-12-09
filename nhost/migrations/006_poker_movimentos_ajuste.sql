-- Poker: permite o movimento "ajuste" (valor positivo ou negativo, lançado depois
-- do cashout final na tela de detalhes do jogo). Só troca as regras (CHECK) da
-- tabela poker_movimentos; não apaga nem altera dados.
-- Reversão: rode de novo os CHECKs da 005 depois de excluir os ajustes.
DO $$
DECLARE
  regra record;
BEGIN
  FOR regra IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.poker_movimentos'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.poker_movimentos DROP CONSTRAINT %I', regra.conname);
  END LOOP;
END $$;

ALTER TABLE public.poker_movimentos
  ADD CONSTRAINT poker_movimentos_tipo_check CHECK (tipo IN ('entrada', 'cashout')),
  ADD CONSTRAINT poker_movimentos_subtipo_check CHECK (subtipo IN (
    'buyin', 'late', 'double_late', 'rebuy', 'addon', 'fichas',
    'cashout_parcial', 'cashout_final', 'premio_itm', 'ajuste', 'legado'
  )),
  ADD CONSTRAINT poker_movimentos_valor_check CHECK (subtipo = 'ajuste' OR valor >= 0),
  ADD CONSTRAINT poker_movimentos_forma_pagamento_check CHECK (forma_pagamento IN ('debito', 'credito', 'pix')),
  ADD CONSTRAINT poker_movimentos_tipo_subtipo_check CHECK (
    (tipo = 'entrada' AND subtipo IN ('buyin', 'late', 'double_late', 'rebuy', 'addon', 'fichas', 'legado'))
    OR (tipo = 'cashout' AND subtipo IN ('cashout_parcial', 'cashout_final', 'premio_itm', 'ajuste', 'legado'))
  );
