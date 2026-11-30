-- Cadastro compartilhado de clubes/locais usado pelo app financeiro e pelo coletor.
CREATE TABLE IF NOT EXISTS public.poker_clubes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  cor text NOT NULL DEFAULT '#475569',
  storage_path text,
  aliases text[] NOT NULL DEFAULT '{}',
  aplica_taxa boolean NOT NULL DEFAULT true,
  ordem_exibicao integer NOT NULL DEFAULT 0,
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.poker_clubes
  ADD COLUMN IF NOT EXISTS criado_por uuid REFERENCES auth.users(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS poker_clubes_nome_lower_key
  ON public.poker_clubes (lower(nome));

-- Migra preferências de locais antigas para o cadastro compartilhado, se existirem.
DO $migration$
DECLARE
  profile_row record;
  local_config jsonb;
  gerente_id uuid;
BEGIN
  SELECT id INTO gerente_id FROM auth.users WHERE lower(email) = lower('bruno.ishikawa@gmail.com') LIMIT 1;
  IF gerente_id IS NULL THEN
    RAISE EXCEPTION 'Não encontrei a conta autorizada para gerenciar clubes no NHOST.';
  END IF;
  FOR profile_row IN SELECT id, metadata->'poker_locais_config' AS configs FROM auth.users
  LOOP
    IF jsonb_typeof(profile_row.configs) = 'array' THEN
      FOR local_config IN SELECT value FROM jsonb_array_elements(profile_row.configs)
      LOOP
        IF NULLIF(btrim(local_config->>'nome'), '') IS NULL THEN
          CONTINUE;
        END IF;
        INSERT INTO public.poker_clubes
          (nome, cor, storage_path, aliases, aplica_taxa, ordem_exibicao, criado_por)
        VALUES (
          NULLIF(btrim(local_config->>'nome'), ''),
          COALESCE(NULLIF(local_config->>'cor', ''), '#475569'),
          NULLIF(local_config->>'storage_path', ''),
          ARRAY(SELECT jsonb_array_elements_text(COALESCE(local_config->'aliases', '[]'::jsonb))),
          COALESCE((local_config->>'aplica_taxa')::boolean, true),
          COALESCE((local_config->>'ordem_exibicao')::integer, 0),
          gerente_id
        ) ON CONFLICT (lower(nome)) DO NOTHING;
      END LOOP;
    END IF;
  END LOOP;
  UPDATE public.poker_clubes SET criado_por = gerente_id WHERE criado_por IS NULL;
  ALTER TABLE public.poker_clubes ALTER COLUMN criado_por SET NOT NULL;
END
$migration$;
