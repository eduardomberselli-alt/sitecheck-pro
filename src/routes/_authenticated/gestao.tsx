import { createFileRoute, Link } from "@tanstack/react-router";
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
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/gestao")({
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

  const stats = useQuery({
    queryKey: ["gestao-stats"],
    enabled: canManage,
    queryFn: async () => {
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const hojeIso = hoje.toISOString();

      const [cli, cond, ativ, aprovHoje, devolvHoje, horasAprov, tempoMedio] = await Promise.all([
        supabase.from("clientes").select("id", { count: "exact", head: true }),
        supabase.from("condominios").select("id", { count: "exact", head: true }),
        supabase.from("atividades").select("id, status", { count: "exact" }),
        supabase
          .from("atividade_aprovacoes")
          .select("id", { count: "exact", head: true })
          .eq("acao", "aprovada")
          .gte("created_at", hojeIso),
        supabase
          .from("atividade_aprovacoes")
          .select("id", { count: "exact", head: true })
          .eq("acao", "ajustes_solicitados")
          .gte("created_at", hojeIso),
        supabase
          .from("atividades")
          .select("horas_trabalhadas")
          .in("status", ["aprovada", "concluida"]),
        supabase
          .from("atividade_aprovacoes")
          .select("created_at, atividade_id, atividades(updated_at, horario_termino)")
          .eq("acao", "aprovada")
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      const totalHoras = (horasAprov.data ?? []).reduce(
        (acc, r) => acc + Number(r.horas_trabalhadas ?? 0),
        0,
      );

      const tempos = (tempoMedio.data ?? [])
        .map((r) => {
          const ativ = (r as unknown as { atividades: { horario_termino: string | null } | null })
            .atividades;
          const t = ativ?.horario_termino;
          if (!t) return null;
          return (new Date(r.created_at).getTime() - new Date(t).getTime()) / 3600000;
        })
        .filter((v): v is number => v != null && v >= 0);
      const tempoMedioH = tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : 0;

      return {
        clientes: cli.count ?? 0,
        condominios: cond.count ?? 0,
        atividades: ativ.count ?? 0,
        aguardando: (ativ.data ?? []).filter((a) => a.status === "aguardando_aprovacao").length,
        aprovHoje: aprovHoje.count ?? 0,
        devolvHoje: devolvHoje.count ?? 0,
        horasAprovadas: totalHoras,
        tempoMedioH,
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

      {(roles.data ?? []).some((r) => r === "administrador" || r === "super_admin") && (
        <Link
          to="/equipe"
          className="mb-4 flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-card active:scale-[0.99]"
        >
          <UserCog className="h-5 w-5 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Equipe e permissões</p>
            <p className="text-xs text-muted-foreground">Promova colaboradores a supervisores</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={CheckCircle2} label="Aprovadas hoje" value={s?.aprovHoje ?? 0} />
        <StatCard icon={RotateCcw} label="Devolvidas hoje" value={s?.devolvHoje ?? 0} />
        <StatCard
          icon={Timer}
          label="Tempo médio aprov."
          value={s ? `${s.tempoMedioH.toFixed(1)}h` : "—"}
        />
        <StatCard
          icon={Clock}
          label="Horas aprovadas"
          value={s ? `${s.horasAprovadas.toFixed(1)}h` : "—"}
        />
        <StatCard icon={Users2} label="Clientes" value={s?.clientes ?? 0} />
        <StatCard icon={Building2} label="Condomínios" value={s?.condominios ?? 0} />
        <StatCard icon={Briefcase} label="Atividades" value={s?.atividades ?? 0} />
      </div>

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

function StatCard({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: typeof Building2;
  label: string;
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-card ${
        highlight ? "bg-gradient-primary text-primary-foreground border-transparent" : "bg-card"
      }`}
    >
      <Icon className={`h-5 w-5 ${highlight ? "opacity-90" : "text-primary"}`} />
      <p
        className={`mt-3 text-xs font-medium uppercase tracking-wider ${highlight ? "opacity-80" : "text-muted-foreground"}`}
      >
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-bold leading-none">{value}</p>
    </div>
  );
}
