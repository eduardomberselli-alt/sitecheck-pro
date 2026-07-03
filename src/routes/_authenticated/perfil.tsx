import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LogOut, Mail, Shield, User } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { useMyRoles } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({
    meta: [
      { title: "Perfil — PredialOS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Perfil,
});

const ROLE_LABEL: Record<string, string> = {
  colaborador: "Colaborador",
  supervisor: "Supervisor",
  administrador: "Administrador",
  super_admin: "Super Administrador",
};

function Perfil() {
  const { user } = useSession();
  const navigate = useNavigate();
  const roles = useMyRoles(user?.id);

  const profile = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("nome, telefone")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <AppShell title="Perfil" subtitle="Sua conta PredialOS">
      <div className="rounded-2xl border bg-card p-5 shadow-card">
        <div className="flex items-center gap-3">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-navy text-navy-foreground">
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold">
              {profile.data?.nome || "Sem nome"}
            </h2>
            <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
              <Mail className="h-3.5 w-3.5" />
              {user?.email}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {(roles.data ?? []).map((r) => (
            <span
              key={r}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
            >
              <Shield className="h-3 w-3" />
              {ROLE_LABEL[r] ?? r}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-2xl border bg-card p-5 shadow-card">
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Sobre o PredialOS
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Plataforma para engenharia, manutenção predial, inspeção e facilities.
          Registre serviços em campo, aprove atividades e gere relatórios.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Instale o app pelo menu do navegador ("Adicionar à tela inicial").
        </p>
      </div>

      <Button
        onClick={logout}
        variant="outline"
        className="mt-4 h-12 w-full text-base"
      >
        <LogOut className="mr-2 h-4 w-4" />
        Sair
      </Button>
    </AppShell>
  );
}
