
-- 1) Novos valores no enum de status
ALTER TYPE public.atividade_status ADD VALUE IF NOT EXISTS 'concluida';
ALTER TYPE public.atividade_status ADD VALUE IF NOT EXISTS 'necessita_ajustes';
ALTER TYPE public.atividade_status ADD VALUE IF NOT EXISTS 'rejeitada';

-- 2) Enum das ações de aprovação
DO $$ BEGIN
  CREATE TYPE public.aprovacao_acao AS ENUM ('aprovada', 'ajustes_solicitados', 'rejeitada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3) Tabela de histórico de aprovações
CREATE TABLE IF NOT EXISTS public.atividade_aprovacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  atividade_id UUID NOT NULL REFERENCES public.atividades(id) ON DELETE CASCADE,
  aprovador_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  acao public.aprovacao_acao NOT NULL,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_aprov_ativ ON public.atividade_aprovacoes(atividade_id);
CREATE INDEX IF NOT EXISTS idx_aprov_created ON public.atividade_aprovacoes(created_at DESC);

GRANT SELECT, INSERT ON public.atividade_aprovacoes TO authenticated;
GRANT ALL ON public.atividade_aprovacoes TO service_role;

ALTER TABLE public.atividade_aprovacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Aprovacoes: admins veem todas"
  ON public.atividade_aprovacoes FOR SELECT TO authenticated
  USING (public.has_any_admin_role(auth.uid()));

CREATE POLICY "Aprovacoes: colaborador ve as suas"
  ON public.atividade_aprovacoes FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.atividades a
    WHERE a.id = atividade_id AND a.responsavel_id = auth.uid()
  ));

CREATE POLICY "Aprovacoes: admins criam"
  ON public.atividade_aprovacoes FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_admin_role(auth.uid())
    AND aprovador_id = auth.uid()
  );
