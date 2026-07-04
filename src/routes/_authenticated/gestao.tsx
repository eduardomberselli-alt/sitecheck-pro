import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Users2, Briefcase, Loader2, ShieldCheck, CheckCircle2, RotateCcw, Timer, Clock } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/gestao")({
  head: () => ({
    meta: [
      { title: "Gestão — PredialOS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Gestao,
});

function Gestao() {
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const canManage = isAdminRole(roles.data);

  const stats = useQuery({
    queryKey: ["gestao-stats"],
    enabled: canManage,
    queryFn: async () => {
      const [cli, cond, ativ] = await Promise.all([
        supabase.from("clientes").select("id", { count: "exact", head: true }),
        supabase.from("condominios").select("id", { count: "exact", head: true }),
        supabase.from("atividades").select("id, status", { count: "exact" }),
      ]);
      return {
        clientes: cli.count ?? 0,
        condominios: cond.count ?? 0,
        atividades: ativ.count ?? 0,
        aguardando:
          (ativ.data ?? []).filter((a) => a.status === "aguardando_aprovacao").length,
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

  return (
    <AppShell title="Gestão" subtitle="Visão geral da operação">
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={Users2} label="Clientes" value={stats.data?.clientes ?? 0} />
        <StatCard icon={Building2} label="Condomínios" value={stats.data?.condominios ?? 0} />
        <StatCard icon={Briefcase} label="Atividades" value={stats.data?.atividades ?? 0} />
        <StatCard
          icon={Briefcase}
          label="Aguardando aprovação"
          value={stats.data?.aguardando ?? 0}
          highlight
        />
      </div>

      <div className="mt-6 rounded-2xl border border-dashed bg-card p-6 text-center">
        <h3 className="font-display text-base font-semibold">
          Módulo administrativo completo em breve
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          A v1 foca no fluxo de campo. Cadastros completos de clientes,
          equipes, aprovações e relatórios chegam na sequência.
        </p>
      </div>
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
  value: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 shadow-card ${
        highlight ? "bg-gradient-primary text-primary-foreground border-transparent" : "bg-card"
      }`}
    >
      <Icon className={`h-5 w-5 ${highlight ? "opacity-90" : "text-primary"}`} />
      <p className={`mt-3 text-xs font-medium uppercase tracking-wider ${highlight ? "opacity-80" : "text-muted-foreground"}`}>
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-bold leading-none">{value}</p>
    </div>
  );
}
