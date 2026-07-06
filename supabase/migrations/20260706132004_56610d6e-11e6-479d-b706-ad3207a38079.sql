
-- Nova tabela: registros de execução (agrupam fotos+áudios+descrição gerados durante o serviço)
CREATE TABLE public.atividade_execucoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  atividade_id UUID NOT NULL REFERENCES public.atividades(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  transcricao TEXT,
  descricao_ia TEXT,
  observacao TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_execucoes_ativ ON public.atividade_execucoes(atividade_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.atividade_execucoes TO authenticated;
GRANT ALL ON public.atividade_execucoes TO service_role;
ALTER TABLE public.atividade_execucoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Execucoes: ver quem vê a atividade" ON public.atividade_execucoes FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (
    a.responsavel_id = auth.uid()
    OR a.created_by = auth.uid()
    OR public.has_any_admin_role(auth.uid())
  ))
);
CREATE POLICY "Execucoes: criar quem edita" ON public.atividade_execucoes FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (
    a.responsavel_id = auth.uid()
    OR a.created_by = auth.uid()
    OR public.has_any_admin_role(auth.uid())
  ))
);
CREATE POLICY "Execucoes: atualizar quem criou ou admin" ON public.atividade_execucoes FOR UPDATE TO authenticated
USING (created_by = auth.uid() OR public.has_any_admin_role(auth.uid()));
CREATE POLICY "Execucoes: deletar quem criou ou admin" ON public.atividade_execucoes FOR DELETE TO authenticated
USING (created_by = auth.uid() OR public.has_any_admin_role(auth.uid()));

CREATE TRIGGER trg_execucoes_updated_at BEFORE UPDATE ON public.atividade_execucoes
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Vincular fotos e áudios existentes opcionalmente a uma execução
ALTER TABLE public.atividade_fotos ADD COLUMN IF NOT EXISTS execucao_id UUID REFERENCES public.atividade_execucoes(id) ON DELETE SET NULL;
ALTER TABLE public.atividade_audios ADD COLUMN IF NOT EXISTS execucao_id UUID REFERENCES public.atividade_execucoes(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_fotos_exec ON public.atividade_fotos(execucao_id);
CREATE INDEX IF NOT EXISTS idx_audios_exec ON public.atividade_audios(execucao_id);
