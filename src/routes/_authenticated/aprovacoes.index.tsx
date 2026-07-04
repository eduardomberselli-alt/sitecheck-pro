import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Camera,
  Mic,
  ShieldCheck,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/aprovacoes/")({
  head: () => ({
    meta: [
      { title: "Aprovações — PredialOS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AprovacoesList,
});

type Row = {
  id: string;
  titulo: string;
  status: string;
  categoria: string;
  bloco: string | null;
  local: string | null;
  horario_inicio: string | null;
  horario_termino: string | null;
  horas_trabalhadas: number | null;
  data_prevista: string | null;
  updated_at: string;
  responsavel_id: string | null;
  condominios: { nome: string; clientes: { nome: string } | null } | null;
  fotos_count: { count: number }[];
  audios_count: { count: number }[];
  responsavelNome?: string | null;
};

function AprovacoesList() {
  const { user, loading } = useSession();
  const roles = useMyRoles(user?.id);
  const canApprove = isAdminRole(roles.data);
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !roles.isLoading && !canApprove) {
      navigate({ to: "/app", replace: true });
    }
  }, [loading, roles.isLoading, canApprove, navigate]);

  const query = useQuery({
    queryKey: ["aprovacoes-list"],
    enabled: canApprove,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividades")
        .select(
          "id, titulo, status, categoria, bloco, local, horario_inicio, horario_termino, horas_trabalhadas, data_prevista, updated_at, responsavel_id, condominios(nome, clientes(nome)), fotos_count:atividade_fotos(count), audios_count:atividade_audios(count)",
        )
        .eq("status", "aguardando_aprovacao")
        .order("updated_at", { ascending: true });
      if (error) throw error;
      const rows = (data ?? []) as unknown as Row[];
      const ids = Array.from(
        new Set(rows.map((r) => r.responsavel_id).filter((v): v is string => !!v)),
      );
      if (ids.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, nome")
          .in("id", ids);
        const map = new Map((profs ?? []).map((p) => [p.id, p.nome]));
        rows.forEach((r) => {
          r.responsavelNome = r.responsavel_id ? map.get(r.responsavel_id) ?? null : null;
        });
      }
      return rows;
    },
  });

  if (roles.isLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const rows = query.data ?? [];

  return (
    <AppShell
      title="Aprovações"
      subtitle={
        rows.length
          ? `${rows.length} aguardando revisão`
          : "Nenhuma pendência no momento"
      }
    >
      {query.isLoading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}

      {!query.isLoading && rows.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed bg-card p-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted">
            <ShieldCheck className="h-7 w-7 text-muted-foreground" />
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold">Fila zerada</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Todas as atividades enviadas já foram revisadas.
          </p>
        </div>
      )}

      <div className="space-y-2.5">
        {rows.map((r) => {
          const fotos = r.fotos_count?.[0]?.count ?? 0;
          const audios = r.audios_count?.[0]?.count ?? 0;
          return (
            <Link
              key={r.id}
              to="/aprovacoes/$id"
              params={{ id: r.id }}
              className="block rounded-2xl border bg-card p-4 shadow-card transition active:scale-[0.99]"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={r.status} />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                      {CATEGORIA_LABEL[r.categoria] ?? r.categoria}
                    </span>
                  </div>
                  <h3 className="mt-2 line-clamp-2 font-display text-base font-semibold leading-snug">
                    {r.titulo}
                  </h3>
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {r.condominios?.nome && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {r.condominios.nome}
                          {r.condominios.clientes?.nome
                            ? ` · ${r.condominios.clientes.nome}`
                            : ""}
                          {r.bloco ? ` · Bloco ${r.bloco}` : ""}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {r.horas_trabalhadas != null
                          ? `${r.horas_trabalhadas.toFixed(2)}h`
                          : "—"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Camera className="h-3.5 w-3.5" /> {fotos}
                      </span>
                      {audios > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Mic className="h-3.5 w-3.5" /> {audios}
                        </span>
                      )}
                      {r.responsavel?.nome && (
                        <span className="truncate">
                          por {r.responsavel.nome}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground/80">
                      Enviado{" "}
                      {formatDistanceToNow(new Date(r.updated_at), {
                        addSuffix: true,
                        locale: ptBR,
                      })}
                    </div>
                  </div>
                </div>
                <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
              </div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
