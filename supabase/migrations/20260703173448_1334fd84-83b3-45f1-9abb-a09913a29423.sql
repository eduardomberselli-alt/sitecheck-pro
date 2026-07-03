
-- Enums
CREATE TYPE public.app_role AS ENUM ('colaborador', 'supervisor', 'administrador', 'super_admin');
CREATE TYPE public.atividade_status AS ENUM ('pendente', 'em_andamento', 'aguardando_aprovacao', 'aprovada', 'devolvida');
CREATE TYPE public.atividade_prioridade AS ENUM ('baixa', 'media', 'alta', 'urgente');
CREATE TYPE public.atividade_categoria AS ENUM ('eletrica', 'hidraulica', 'pintura', 'fachada', 'impermeabilizacao', 'jardinagem', 'limpeza', 'preventiva', 'corretiva', 'outra');

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT '',
  telefone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles visíveis aos autenticados" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Usuário atualiza próprio perfil" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Usuário insere próprio perfil" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- User roles
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE OR REPLACE FUNCTION public.has_any_admin_role(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('supervisor','administrador','super_admin')) $$;

CREATE POLICY "Usuário vê próprios papéis" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_any_admin_role(auth.uid()));

-- Trigger para criar profile + role padrão
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'colaborador');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at trigger util
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Clientes
CREATE TABLE public.clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cnpj TEXT,
  contato TEXT,
  email TEXT,
  telefone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados leem clientes" ON public.clientes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins gerenciam clientes" ON public.clientes FOR ALL TO authenticated USING (public.has_any_admin_role(auth.uid())) WITH CHECK (public.has_any_admin_role(auth.uid()));
CREATE TRIGGER trg_clientes_updated BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Condomínios
CREATE TABLE public.condominios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID REFERENCES public.clientes(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  endereco TEXT,
  sindico TEXT,
  administradora TEXT,
  numero_blocos INT DEFAULT 1,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.condominios TO authenticated;
GRANT ALL ON public.condominios TO service_role;
ALTER TABLE public.condominios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Autenticados leem condominios" ON public.condominios FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins gerenciam condominios" ON public.condominios FOR ALL TO authenticated USING (public.has_any_admin_role(auth.uid())) WITH CHECK (public.has_any_admin_role(auth.uid()));
CREATE TRIGGER trg_cond_updated BEFORE UPDATE ON public.condominios FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Atividades
CREATE TABLE public.atividades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  condominio_id UUID REFERENCES public.condominios(id) ON DELETE SET NULL,
  bloco TEXT,
  local TEXT,
  categoria atividade_categoria NOT NULL DEFAULT 'outra',
  prioridade atividade_prioridade NOT NULL DEFAULT 'media',
  status atividade_status NOT NULL DEFAULT 'pendente',
  titulo TEXT NOT NULL,
  descricao TEXT,
  observacoes_supervisor TEXT,
  responsavel_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  data_prevista DATE,
  horario_inicio TIMESTAMPTZ,
  horario_termino TIMESTAMPTZ,
  horas_trabalhadas NUMERIC(6,2),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_atividades_responsavel ON public.atividades(responsavel_id);
CREATE INDEX idx_atividades_status ON public.atividades(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.atividades TO authenticated;
GRANT ALL ON public.atividades TO service_role;
ALTER TABLE public.atividades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Responsável vê suas atividades" ON public.atividades FOR SELECT TO authenticated
  USING (responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()));
CREATE POLICY "Responsável atualiza suas atividades" ON public.atividades FOR UPDATE TO authenticated
  USING (responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))
  WITH CHECK (responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()));
CREATE POLICY "Admins criam atividades" ON public.atividades FOR INSERT TO authenticated
  WITH CHECK (public.has_any_admin_role(auth.uid()));
CREATE POLICY "Admins deletam atividades" ON public.atividades FOR DELETE TO authenticated
  USING (public.has_any_admin_role(auth.uid()));

CREATE OR REPLACE FUNCTION public.calc_horas_trabalhadas()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF NEW.horario_inicio IS NOT NULL AND NEW.horario_termino IS NOT NULL THEN
    NEW.horas_trabalhadas := ROUND(EXTRACT(EPOCH FROM (NEW.horario_termino - NEW.horario_inicio))::numeric / 3600, 2);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_ativ_calc BEFORE INSERT OR UPDATE ON public.atividades FOR EACH ROW EXECUTE FUNCTION public.calc_horas_trabalhadas();

-- Fotos
CREATE TABLE public.atividade_fotos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  atividade_id UUID NOT NULL REFERENCES public.atividades(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  legenda TEXT,
  tipo TEXT DEFAULT 'durante',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fotos_ativ ON public.atividade_fotos(atividade_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.atividade_fotos TO authenticated;
GRANT ALL ON public.atividade_fotos TO service_role;
ALTER TABLE public.atividade_fotos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Fotos: ver quem vê a atividade" ON public.atividade_fotos FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))));
CREATE POLICY "Fotos: criar quem edita" ON public.atividade_fotos FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))));
CREATE POLICY "Fotos: deletar quem editou" ON public.atividade_fotos FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_any_admin_role(auth.uid()));

-- Áudios
CREATE TABLE public.atividade_audios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  atividade_id UUID NOT NULL REFERENCES public.atividades(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  duracao_seg INT,
  transcricao TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audios_ativ ON public.atividade_audios(atividade_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.atividade_audios TO authenticated;
GRANT ALL ON public.atividade_audios TO service_role;
ALTER TABLE public.atividade_audios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Audios: ver quem vê a atividade" ON public.atividade_audios FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))));
CREATE POLICY "Audios: criar quem edita" ON public.atividade_audios FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.atividades a WHERE a.id = atividade_id AND (a.responsavel_id = auth.uid() OR public.has_any_admin_role(auth.uid()))));
CREATE POLICY "Audios: deletar quem criou" ON public.atividade_audios FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_any_admin_role(auth.uid()));
