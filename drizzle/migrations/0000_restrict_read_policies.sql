DROP POLICY IF EXISTS "Autenticados leem clientes" ON public.clientes;

DROP POLICY IF EXISTS "Autenticados leem condominios" ON public.condominios;
DROP POLICY IF EXISTS "Admins gerenciam condominios" ON public.condominios;
CREATE POLICY "Condominios: ver admin ou com atividade" ON public.condominios FOR SELECT TO authenticated
USING ((select public.has_any_admin_role((select auth.uid())))
  OR id IN (SELECT a.condominio_id FROM public.atividades a WHERE a.responsavel_id = (select auth.uid())));
CREATE POLICY "Condominios: admins inserem" ON public.condominios FOR INSERT TO authenticated
WITH CHECK ((select public.has_any_admin_role((select auth.uid()))));
CREATE POLICY "Condominios: admins atualizam" ON public.condominios FOR UPDATE TO authenticated
USING ((select public.has_any_admin_role((select auth.uid())))) WITH CHECK ((select public.has_any_admin_role((select auth.uid()))));
CREATE POLICY "Condominios: admins deletam" ON public.condominios FOR DELETE TO authenticated
USING ((select public.has_any_admin_role((select auth.uid()))));

DROP POLICY IF EXISTS "Profiles visíveis aos autenticados" ON public.profiles;
CREATE POLICY "Profiles: proprio, admin ou colegas de atividade" ON public.profiles FOR SELECT TO authenticated
USING (id = (select auth.uid())
  OR (select public.has_any_admin_role((select auth.uid())))
  OR id IN (SELECT a.created_by FROM public.atividades a WHERE a.responsavel_id = (select auth.uid()))
  OR id IN (SELECT ap.aprovador_id FROM public.atividade_aprovacoes ap JOIN public.atividades a ON a.id = ap.atividade_id WHERE a.responsavel_id = (select auth.uid())));