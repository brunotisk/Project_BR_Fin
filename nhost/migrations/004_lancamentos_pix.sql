-- Lançamentos PIX do simulador de caixa (Cartões), com data e clube/local.
-- Pendentes aparecem no simulador; ao atualizar a conta corrente viram
-- "transferido" e ao zerar o simulador viram "cancelado" (histórico preservado).
-- Depois de aplicar, rode `npm run nhost:metadata` para o Hasura rastrear a
-- tabela e criar as permissões por usuario_id.
CREATE TABLE IF NOT EXISTS public.lancamentos_pix (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data date,
  clube text,
  descricao text NOT NULL DEFAULT '',
  valor numeric(14, 2) NOT NULL CHECK (valor <> 0),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'transferido', 'cancelado')),
  transferido_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lancamentos_pix_usuario_status_idx
  ON public.lancamentos_pix (usuario_id, status, criado_em);
CREATE INDEX IF NOT EXISTS lancamentos_pix_usuario_data_idx
  ON public.lancamentos_pix (usuario_id, data);
