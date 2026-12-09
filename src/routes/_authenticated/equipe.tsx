import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, User } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, type AppRole } from "@/hooks/use-role";
import { definirPapel } from "@/lib/equipe.functions";

export const Route = createFileRoute("/_authenticated/equipe")({
  head: () => ({
    meta: [{ title: "Equipe — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: Equipe,
});

const ROLE_LABEL: Record<AppRole, string> = {
  colaborador: "Colaborador",
  supervisor: "Supervisor",
  administrador: "Administrador",
  super_admin: "Super Administrador",
};

const PESO: Record<AppRole, number> = {
  colaborador: 0,
  supervisor: 1,
  administrador: 2,
  super_admin: 3,
};

function papelPrincipal(roles: AppRole[]): AppRole {
  return roles.reduce<AppRole>((acc, r) => (PESO[r] > PESO[acc] ? r : acc), "colaborador");
}

function Equipe() {
  const { user } = useSession();
  const qc = useQueryClient();
  const meus = useMyRoles(user?.id);
  const meuPapel = papelPrincipal(meus.data ?? []);
  const podeGerenciar = PESO[meuPapel] >= PESO.administrador;
  const souSuper = meuPapel === "super_admin";

  const equipe = useQuery({
    queryKey: ["equipe"],
    enabled: podeGerenciar,
    queryFn: async () => {
      const [perfis, papeis] = await Promise.all([
        supabase.from("profiles").select("id, nome, telefone").order("nome"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (perfis.error) throw perfis.error;
      if (papeis.error) throw papeis.error;
      return (perfis.data ?? []).map((p) => ({
        ...p,
        papel: papelPrincipal(
          (papeis.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as AppRole),
        ),
      }));
    },
  });

  const mut = useMutation({
    mutationFn: (v: { userId: string; papel: AppRole }) => definirPapel({ data: v }),
    onSuccess: () => {
      toast.success("Papel atualizado");
      qc.invalidateQueries({ queryKey: ["equipe"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (meus.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  if (!podeGerenciar) {
    return (
      <AppShell title="Equipe">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <h2 className="font-display text-lg font-semibold">Área restrita</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Apenas administradores podem gerenciar a equipe.
          </p>
        </div>
      </AppShell>
    );
  }

  const opcoes: AppRole[] = souSuper
    ? ["colaborador", "supervisor", "administrador", "super_admin"]
    : ["colaborador", "supervisor"];

  return (
    <AppShell title="Equipe" subtitle="Defina quem é colaborador ou supervisor">
      <Link
        to="/gestao"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Gestão
      </Link>

      <p className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
        Novos cadastros entram como <strong>Colaborador</strong>. Peça para a pessoa criar a conta
        no app e depois ajuste o papel aqui.
      </p>

      {equipe.isLoading && (
        <div className="flex justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}
      {equipe.error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Erro ao carregar a equipe.
        </div>
      )}

      <div className="space-y-2.5">
        {(equipe.data ?? []).map((p) => {
          const euMesmo = p.id === user?.id;
          const bloqueado = euMesmo || (!souSuper && PESO[p.papel] >= PESO.administrador);
          return (
            <div key={p.id} className="rounded-2xl border bg-card p-4 shadow-card">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted">
                  <User className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {p.nome || "Sem nome"}
                    {euMesmo ? " (você)" : ""}
                  </p>
                  {p.telefone && (
                    <p className="truncate text-xs text-muted-foreground">{p.telefone}</p>
                  )}
                </div>
              </div>
              <div className="mt-3">
                {bloqueado ? (
                  <p className="text-sm font-medium text-primary">{ROLE_LABEL[p.papel]}</p>
                ) : (
                  <Select
                    value={p.papel}
                    onValueChange={(v) => mut.mutate({ userId: p.id, papel: v as AppRole })}
                    disabled={mut.isPending}
                  >
                    <SelectTrigger className="h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcoes.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABEL[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
