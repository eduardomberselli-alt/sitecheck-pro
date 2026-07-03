
-- Revoga execução pública das funções SECURITY DEFINER
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.has_any_admin_role(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.calc_horas_trabalhadas() FROM public, anon, authenticated;

-- Storage RLS: colaborador vê/escreve arquivos das atividades a que tem acesso
-- Formato do path: <atividade_id>/<filename>
CREATE POLICY "Fotos storage: leitura autenticada"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'atividade-fotos' AND
    EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id::text = split_part(name, '/', 1)
        AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))
    )
  );

CREATE POLICY "Fotos storage: upload autenticado"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'atividade-fotos' AND
    EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id::text = split_part(name, '/', 1)
        AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))
    )
  );

CREATE POLICY "Fotos storage: delete próprio"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'atividade-fotos' AND owner = auth.uid());

CREATE POLICY "Audios storage: leitura autenticada"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'atividade-audios' AND
    EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id::text = split_part(name, '/', 1)
        AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))
    )
  );

CREATE POLICY "Audios storage: upload autenticado"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'atividade-audios' AND
    EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id::text = split_part(name, '/', 1)
        AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))
    )
  );

CREATE POLICY "Audios storage: delete próprio"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'atividade-audios' AND owner = auth.uid());
