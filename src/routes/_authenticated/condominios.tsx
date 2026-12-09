import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, ChevronRight, Loader2, Users2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import { periodoSearchSchema, searchDoPeriodo } from "@/lib/periodo";

/** Clientes → condomínios. Tocar num condomínio abre as atividades dele. */
export const Route = createFileRoute("/_authenticated/condominios")({
  validateSearch: periodoSearchSchema,
  head: () => ({
    meta: [{ title: "Clientes e condomínios — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: Condominios,
});

type Cond = {
  id: string;
  nome: string;
  endereco: string | null;
  cliente_id: string | null;
  abertas: number;
  total: number;
};

function Condominios() {
  const search = Route.useSearch();
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const canManage = isAdminRole(roles.data);

  const dados = useQuery({
    queryKey: ["clientes-condominios"],
    enabled: canManage,
    queryFn: async () => {
      const [cli, cond, ativ] = await Promise.all([
        supabase.from("clientes").select("id, nome, contato, telefone").order("nome"),
        supabase.from("condominios").select("id, nome, endereco, cliente_id").order("nome"),
        supabase.from("atividades").select("condominio_id, status"),
      ]);
      if (cli.error) throw cli.error;
      if (cond.error) throw cond.error;
      const abertasStatus = new Set([
        "pendente",
        "em_andamento",
        "aguardando_aprovacao",
        "devolvida",
        "necessita_ajustes",
      ]);
      const conds: Cond[] = (cond.data ?? []).map((c) => {
        const doCond = (ativ.data ?? []).filter((a) => a.condominio_id === c.id);
        return {
          ...c,
          total: doCond.length,
          abertas: doCond.filter((a) => abertasStatus.has(a.status)).length,
        };
      });
      const clientes = (cli.data ?? []).map((cl) => ({
        ...cl,
        condominios: conds.filter((c) => c.cliente_id === cl.id),
      }));
      const semCliente = conds.filter((c) => !c.cliente_id);
      return { clientes, semCliente };
    },
  });

  if (roles.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }
  if (!canManage) {
    return (
      <AppShell title="Clientes">
        <div className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Área para supervisores e administradores.
        </div>
      </AppShell>
    );
  }

  const grupos = [
    ...(dados.data?.clientes ?? []),
    ...(dados.data?.semCliente.length
      ? [
          {
            id: "sem",
            nome: "Sem cliente vinculado",
            contato: null,
            telefone: null,
            condominios: dados.data.semCliente,
          },
        ]
      : []),
  ];

  return (
    <AppShell title="Clientes e condomínios" subtitle="Toque num condomínio para ver as atividades">
      <Link
        to="/gestao"
        search={searchDoPeriodo(search)}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Gestão
      </Link>

      {dados.isLoading && (
        <div className="flex justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}

      <div className="space-y-4">
        {grupos.map((g) => (
          <section key={g.id} className="rounded-2xl border bg-card shadow-card">
            <div className="flex items-center gap-3 border-b p-4">
              <Users2 className="h-5 w-5 text-primary" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{g.nome}</p>
                {(g.contato || g.telefone) && (
                  <p className="truncate text-xs text-muted-foreground">
                    {[g.contato, g.telefone].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            </div>
            {g.condominios.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Nenhum condomínio.</p>
            ) : (
              <ul className="divide-y">
                {g.condominios.map((c) => (
                  <li key={c.id}>
                    <Link
                      to="/relatorio"
                      search={{ filtro: "todas", periodo: "30d", condominio: c.id }}
                      className="flex items-center gap-3 p-4 active:bg-muted"
                    >
                      <Building2 className="h-5 w-5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{c.nome}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.abertas} em aberto · {c.total} no total
                          {c.endereco ? ` · ${c.endereco}` : ""}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </AppShell>
  );
}
