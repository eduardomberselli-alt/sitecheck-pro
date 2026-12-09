import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  Clock,
  MapPin,
  Loader2,
  ClipboardList,
  AlertTriangle,
  User,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import { formatDataLocal, estaAtrasada } from "@/lib/datas";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, PrioridadeBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [{ title: "Minhas atividades — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: AppHome,
});

type Atividade = {
  id: string;
  titulo: string;
  status: string;
  prioridade: string;
  categoria: string;
  bloco: string | null;
  local: string | null;
  data_prevista: string | null;
  horario_inicio: string | null;
  condominios: { nome: string } | null;
};

function AppHome() {
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const isAdmin = isAdminRole(roles.data);
  // Supervisores enxergam tudo pelo RLS; aqui mostramos só o que é do usuário
  // (o título é "Minhas atividades"). A visão geral fica em Aprovações/Gestão.
  const query = useQuery({
    queryKey: ["minhas-atividades", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividades")
        .select(
          "id, titulo, status, prioridade, categoria, bloco, local, data_prevista, horario_inicio, condominios(nome)",
        )
        .eq("responsavel_id", user!.id)
        .order("data_prevista", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as Atividade[];
    },
  });

  const atividades = query.data ?? [];
  const ativas = atividades.filter((a) =>
    ["pendente", "em_andamento", "devolvida", "necessita_ajustes"].includes(a.status),
  );
  const enviadas = atividades.filter((a) =>
    ["aguardando_aprovacao", "aprovada", "concluida", "rejeitada"].includes(a.status),
  );

  return (
    <AppShell title="Minhas atividades" subtitle="Serviços atribuídos a você">
      {query.isLoading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}

      {query.error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Erro ao carregar atividades.
        </div>
      )}

      {!query.isLoading && !query.error && atividades.length === 0 && (
        <EmptyState podeCriar={isAdmin} />
      )}

      {ativas.length > 0 && (
        <Section title="Em aberto" count={ativas.length}>
          {ativas.map((a) => (
            <AtividadeCard key={a.id} a={a} />
          ))}
        </Section>
      )}

      {enviadas.length > 0 && (
        <Section title="Enviadas" count={enviadas.length}>
          {enviadas.map((a) => (
            <AtividadeCard key={a.id} a={a} />
          ))}
        </Section>
      )}
    </AppShell>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h2>
        <span className="text-xs font-medium text-muted-foreground">{count}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function AtividadeCard({ a }: { a: Atividade }) {
  return (
    <Link
      to="/atividade/$id"
      params={{ id: a.id }}
      className="block rounded-2xl border bg-card p-4 shadow-card transition active:scale-[0.99]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={a.status} />
            <PrioridadeBadge prioridade={a.prioridade} />
          </div>
          <h3 className="mt-2 line-clamp-2 font-display text-base font-semibold leading-snug">
            {a.titulo}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-primary">
            {CATEGORIA_LABEL[a.categoria] ?? a.categoria}
          </p>
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            {a.condominios?.nome && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {a.condominios.nome}
                  {a.bloco ? ` · Bloco ${a.bloco}` : ""}
                  {a.local ? ` · ${a.local}` : ""}
                </span>
              </div>
            )}
            {(a.horario_inicio || a.data_prevista) && (
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {a.horario_inicio
                    ? `Iniciada ${formatDistanceToNow(new Date(a.horario_inicio), { addSuffix: true, locale: ptBR })}`
                    : `Prevista para ${formatDataLocal(a.data_prevista)}`}
                </span>
              </div>
            )}
            {!a.horario_inicio &&
              estaAtrasada(a.data_prevista) &&
              ["pendente", "devolvida", "necessita_ajustes"].includes(a.status) && (
                <div className="flex items-center gap-1.5 font-semibold text-destructive">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Atrasada</span>
                </div>
              )}
          </div>
        </div>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
      </div>
    </Link>
  );
}

function EmptyState({ podeCriar }: { podeCriar: boolean }) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed bg-card p-8 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted">
        <ClipboardList className="h-7 w-7 text-muted-foreground" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold">Nenhuma atividade por aqui</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Quando um supervisor te atribuir um serviço, ele aparece nesta tela.
      </p>
      {podeCriar ? (
        <Link
          to="/nova-atividade"
          className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-card"
        >
          Criar atividade
        </Link>
      ) : (
        <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <User className="h-3.5 w-3.5" />
          Se estiver esperando um serviço, fale com seu supervisor.
        </p>
      )}
    </div>
  );
}
