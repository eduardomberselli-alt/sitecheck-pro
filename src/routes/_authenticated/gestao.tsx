import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { restaurarDemo } from "@/lib/demo.functions";
import {
  Building2,
  Users2,
  Briefcase,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  RotateCcw,
  Timer,
  Clock,
  UserCog,
  ChevronRight,
  RefreshCw,
  XCircle,
  AlertTriangle,
  Hammer,
} from "lucide-react";
import { PeriodoFiltro } from "@/components/PeriodoFiltro";
import { hojeInputDate } from "@/lib/datas";
import { periodoSearchSchema, resolverPeriodo, searchDoPeriodo } from "@/lib/periodo";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/gestao")({
  validateSearch: periodoSearchSchema,
  head: () => ({
    meta: [{ title: "Gestão — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: Gestao,
});

function Gestao() {
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const canManage = isAdminRole(roles.data);
  const isDemo = !!user?.email?.endsWith(".demo@example.com");
  const qc = useQueryClient();
  const restaurarMut = useMutation({
    mutationFn: () => restaurarDemo(),
    onSuccess: () => {
      toast.success("Demonstração restaurada");
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/gestao" });
  const intervalo = resolverPeriodo(search);
  const per = searchDoPeriodo(search);

  const stats = useQuery({
    queryKey: ["gestao-stats", intervalo.inicioIso, intervalo.fimIso],
    enabled: canManage,
    queryFn: async () => {
      const { inicioIso, fimIso } = intervalo;
      const eventos = (acao: "aprovada" | "ajustes_solicitados" | "rejeitada") =>
        supabase
          .from("atividade_aprovacoes")
          .select("created_at, atividades!inner(responsavel_id, horario_termino)")
          .eq("acao", acao)
          .gte("created_at", inicioIso)
          .lt("created_at", fimIso);

      const [cli, cond, criadas, agora, concl, aprov, devolv, rejeit, perfis] = await Promise.all([
        supabase.from("clientes").select("id", { count: "exact", head: true }),
        supabase.from("condominios").select("id", { count: "exact", head: true }),
        supabase
          .from("atividades")
          .select("id", { count: "exact", head: true })
          .gte("created_at", inicioIso)
          .lt("created_at", fimIso),
        // Situação atual (não depende do período)
        supabase
          .from("atividades")
          .select("status, data_prevista")
          .in("status", [
            "pendente",
            "em_andamento",
            "aguardando_aprovacao",
            "devolvida",
            "necessita_ajustes",
          ]),
        supabase
          .from("atividades")
          .select("responsavel_id, horas_trabalhadas")
          .eq("status", "concluida")
          .gte("horario_termino", inicioIso)
          .lt("horario_termino", fimIso),
        eventos("aprovada"),
        eventos("ajustes_solicitados"),
        eventos("rejeitada"),
        supabase.from("profiles").select("id, nome"),
      ]);

      type Ev = {
        created_at: string;
        atividades: { responsavel_id: string | null; horario_termino: string | null } | null;
      };
      const aprovEv = (aprov.data ?? []) as unknown as Ev[];
      const devolvEv = (devolv.data ?? []) as unknown as Ev[];

      const tempos = aprovEv
        .map((r) =>
          r.atividades?.horario_termino
            ? (new Date(r.created_at).getTime() -
                new Date(r.atividades.horario_termino).getTime()) /
              3600000
            : null,
        )
        .filter((v): v is number => v != null && v >= 0);

      const hoje = hojeInputDate();
      const atuais = agora.data ?? [];

      // Ranking da equipe no período
      const nomePorId = Object.fromEntries((perfis.data ?? []).map((p) => [p.id, p.nome]));
      const rank: Record<
        string,
        { id: string; nome: string; concluidas: number; horas: number; devolvidas: number }
      > = {};
      const linha = (id: string) =>
        (rank[id] ??= {
          id,
          nome: nomePorId[id] || "Sem nome",
          concluidas: 0,
          horas: 0,
          devolvidas: 0,
        });
      for (const a of concl.data ?? []) {
        if (!a.responsavel_id) continue;
        const r = linha(a.responsavel_id);
        r.concluidas += 1;
        r.horas += Number(a.horas_trabalhadas ?? 0);
      }
      for (const e of devolvEv) {
        const id = e.atividades?.responsavel_id;
        if (id) linha(id).devolvidas += 1;
      }
      const ranking = Object.values(rank).sort(
        (a, b) => b.concluidas - a.concluidas || b.horas - a.horas,
      );

      return {
        clientes: cli.count ?? 0,
        condominios: cond.count ?? 0,
        criadas: criadas.count ?? 0,
        aguardando: atuais.filter((a) => a.status === "aguardando_aprovacao").length,
        andamento: atuais.filter((a) => a.status === "em_andamento").length,
        atrasadas: atuais.filter(
          (a) =>
            ["pendente", "devolvida", "necessita_ajustes"].includes(a.status) &&
            !!a.data_prevista &&
            a.data_prevista < hoje,
        ).length,
        concluidas: (concl.data ?? []).length,
        horas: (concl.data ?? []).reduce((acc, r) => acc + Number(r.horas_trabalhadas ?? 0), 0),
        aprovadas: aprovEv.length,
        devolvidas: devolvEv.length,
        rejeitadas: (rejeit.data ?? []).length,
        tempoMedioH: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : 0,
        ranking,
      };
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
      <AppShell title="Gestão">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <h2 className="font-display text-lg font-semibold">Área restrita</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            A área de gestão é para supervisores e administradores.
          </p>
        </div>
      </AppShell>
    );
  }

  const s = stats.data;

  return (
    <AppShell title="Gestão" subtitle="Visão geral da operação">
      <PeriodoFiltro value={search} onChange={(p) => navigate({ search: p, replace: true })} />

      <Link
        to="/aprovacoes"
        className="mb-4 flex items-center justify-between rounded-2xl bg-gradient-primary p-4 text-primary-foreground shadow-elevated"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
            Fila de aprovações
          </p>
          <p className="mt-1 font-display text-3xl font-bold">{s?.aguardando ?? 0}</p>
        </div>
        <ShieldCheck className="h-8 w-8 opacity-90" />
      </Link>

      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        No período · {intervalo.label}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={CheckCircle2}
          label="Aprovadas"
          value={s?.aprovadas ?? 0}
          to={{ filtro: "aprovadas", ...per }}
        />
        <StatCard
          icon={RotateCcw}
          label="Devolvidas"
          value={s?.devolvidas ?? 0}
          to={{ filtro: "devolvidas", ...per }}
        />
        <StatCard
          icon={Clock}
          label="Horas trabalhadas"
          value={s ? `${s.horas.toFixed(1)}h` : "—"}
          hint={s ? `${s.concluidas} concluídas` : undefined}
          to={{ filtro: "concluidas", ...per }}
        />
        <StatCard
          icon={XCircle}
          label="Rejeitadas"
          value={s?.rejeitadas ?? 0}
          to={{ filtro: "rejeitadas", ...per }}
        />
        <StatCard
          icon={Briefcase}
          label="Novas atividades"
          value={s?.criadas ?? 0}
          to={{ filtro: "todas", ...per }}
        />
        <StatCard
          icon={Timer}
          label="Tempo médio aprov."
          value={s ? `${s.tempoMedioH.toFixed(1)}h` : "—"}
          to={{ filtro: "aprovadas", ...per }}
        />
      </div>

      <h2 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Agora
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={AlertTriangle}
          label="Atrasadas"
          value={s?.atrasadas ?? 0}
          danger={!!s?.atrasadas}
          to={{ filtro: "atrasadas" }}
        />
        <StatCard
          icon={Hammer}
          label="Em andamento"
          value={s?.andamento ?? 0}
          to={{ filtro: "andamento" }}
        />
        <StatCard icon={Users2} label="Clientes" value={s?.clientes ?? 0} link="/condominios" />
        <StatCard
          icon={Building2}
          label="Condomínios"
          value={s?.condominios ?? 0}
          link="/condominios"
        />
      </div>

      <h2 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Equipe · {intervalo.label}
      </h2>
      <div className="rounded-2xl border bg-card shadow-card">
        {(s?.ranking ?? []).length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            Nenhum serviço concluído ou devolvido no período.
          </p>
        ) : (
          <ul className="divide-y">
            {s!.ranking.map((r, i) => (
              <li key={r.id}>
                <Link
                  to="/relatorio"
                  search={{ filtro: "concluidas", colaborador: r.id, ...per }}
                  className="flex items-center gap-3 p-3.5 active:bg-muted"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.concluidas} concluídas · {r.horas.toFixed(1)} h
                      {r.devolvidas ? ` · ${r.devolvidas} devolvida(s)` : ""}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(roles.data ?? []).some((r) => r === "administrador" || r === "super_admin") && (
        <Link
          to="/equipe"
          className="mt-4 flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-card active:scale-[0.99]"
        >
          <UserCog className="h-5 w-5 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Equipe e permissões</p>
            <p className="text-xs text-muted-foreground">Promova colaboradores a supervisores</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>
      )}

      {isDemo && (
        <button
          onClick={() => restaurarMut.mutate()}
          disabled={restaurarMut.isPending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed bg-card p-4 text-sm font-medium text-muted-foreground disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${restaurarMut.isPending ? "animate-spin" : ""}`} />
          Restaurar dados da demonstração
        </button>
      )}
    </AppShell>
  );
}

type RelatorioSearch = {
  filtro?:
    | "todas"
    | "concluidas"
    | "aprovadas"
    | "devolvidas"
    | "rejeitadas"
    | "aguardando"
    | "atrasadas"
    | "andamento";
  periodo?: "hoje" | "7d" | "30d" | "custom";
  de?: string;
  ate?: string;
};

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  danger,
  to,
  link,
}: {
  icon: typeof Building2;
  label: string;
  value: number | string;
  hint?: string;
  danger?: boolean;
  to?: RelatorioSearch;
  link?: "/condominios";
}) {
  const conteudo = (
    <>
      <div className="flex items-center justify-between">
        <Icon className={`h-5 w-5 ${danger ? "text-destructive" : "text-primary"}`} />
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-1 font-display text-3xl font-bold leading-none ${danger ? "text-destructive" : ""}`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = `block rounded-2xl border p-4 shadow-card transition active:scale-[0.98] ${
    danger ? "border-destructive/40 bg-destructive/5" : "bg-card"
  }`;
  if (link) {
    return (
      <Link to={link} className={cls}>
        {conteudo}
      </Link>
    );
  }
  return (
    <Link to="/relatorio" search={to ?? {}} className={cls}>
      {conteudo}
    </Link>
  );
}
