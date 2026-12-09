import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  Clock,
  MapPin,
  Loader2,
  ClipboardList,
  AlertTriangle,
  User,
  MessageSquare,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import { formatDataLocal, estaAtrasada } from "@/lib/datas";
import { AppShell } from "@/components/AppShell";
import { StatusBadge, PrioridadeBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";

const ABAS = {
  fazer: "A fazer",
  andamento: "Em andamento",
  aguardando: "Aguardando",
  concluidas: "Concluídas",
  nao_aprovadas: "Não aprovadas",
} as const;
type Aba = keyof typeof ABAS;

const STATUS_DA_ABA: Record<Aba, string[]> = {
  fazer: ["pendente", "devolvida", "necessita_ajustes"],
  andamento: ["em_andamento"],
  aguardando: ["aguardando_aprovacao"],
  concluidas: ["concluida", "aprovada"],
  nao_aprovadas: ["rejeitada"],
};

const PERIODO_CONCLUIDAS = { "7d": "7 dias", "30d": "30 dias", tudo: "Tudo" } as const;
type PeriodoConcl = keyof typeof PERIODO_CONCLUIDAS;

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: z.object({
    aba: z
      .enum(Object.keys(ABAS) as [Aba, ...Aba[]])
      .optional()
      .catch(undefined),
    concl: z.enum(["7d", "30d", "tudo"]).optional().catch(undefined),
  }),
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
  horario_termino: string | null;
  horas_trabalhadas: number | null;
  observacoes_supervisor: string | null;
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
    // Serviços novos e decisões do supervisor aparecem sem recarregar.
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividades")
        .select(
          "id, titulo, status, prioridade, categoria, bloco, local, data_prevista, horario_inicio, horario_termino, horas_trabalhadas, observacoes_supervisor, condominios(nome)",
        )
        .eq("responsavel_id", user!.id)
        .order("data_prevista", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as unknown as Atividade[];
    },
  });

  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/app" });
  const atividades = query.data ?? [];

  const porAba = (aba: Aba) => atividades.filter((a) => STATUS_DA_ABA[aba].includes(a.status));
  // Abre na primeira aba com algo para fazer.
  const abaPadrao: Aba = porAba("andamento").length ? "andamento" : "fazer";
  const aba: Aba = search.aba ?? abaPadrao;
  const periodoConcl: PeriodoConcl = search.concl ?? "30d";

  let lista = porAba(aba);
  if (aba === "concluidas" && periodoConcl !== "tudo") {
    const dias = periodoConcl === "7d" ? 7 : 30;
    const limite = Date.now() - dias * 86400000;
    lista = lista.filter(
      (a) => a.horario_termino && new Date(a.horario_termino).getTime() >= limite,
    );
  }
  if (aba === "concluidas") {
    lista = [...lista].sort((x, y) =>
      (y.horario_termino ?? "").localeCompare(x.horario_termino ?? ""),
    );
  }

  // Resumo do mês corrente
  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);
  const doMes = porAba("concluidas").filter(
    (a) => a.horario_termino && new Date(a.horario_termino) >= inicioMes,
  );
  const horasMes = doMes.reduce((acc, a) => acc + Number(a.horas_trabalhadas ?? 0), 0);
  const paraAjustar = atividades.filter((a) =>
    ["devolvida", "necessita_ajustes"].includes(a.status),
  ).length;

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

      {atividades.length > 0 && (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl border bg-card p-3 text-center shadow-card">
            <div>
              <p className="font-display text-2xl font-bold leading-none">{doMes.length}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">concluídas no mês</p>
            </div>
            <div className="border-x">
              <p className="font-display text-2xl font-bold leading-none">{horasMes.toFixed(1)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">horas no mês</p>
            </div>
            <div>
              <p
                className={`font-display text-2xl font-bold leading-none ${paraAjustar ? "text-warning" : ""}`}
              >
                {paraAjustar}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">para ajustar</p>
            </div>
          </div>

          <div className="-mx-5 mb-4 overflow-x-auto px-5">
            <div className="flex w-max gap-2">
              {(Object.keys(ABAS) as Aba[]).map((k) => {
                const n = porAba(k).length;
                const ativo = aba === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => navigate({ search: (s) => ({ ...s, aba: k }), replace: true })}
                    className={`flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition ${
                      ativo
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card text-muted-foreground"
                    }`}
                  >
                    {ABAS[k]}
                    <span
                      className={`rounded-full px-1.5 text-xs ${ativo ? "bg-white/20" : "bg-muted"}`}
                    >
                      {n}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {aba === "concluidas" && (
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border bg-card p-1">
              {(Object.keys(PERIODO_CONCLUIDAS) as PeriodoConcl[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => navigate({ search: (s) => ({ ...s, concl: p }), replace: true })}
                  className={`h-9 rounded-lg text-xs font-medium ${
                    periodoConcl === p ? "bg-muted text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {PERIODO_CONCLUIDAS[p]}
                </button>
              ))}
            </div>
          )}

          {lista.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {aba === "fazer"
                ? "Nada pendente. Bom trabalho!"
                : aba === "nao_aprovadas"
                  ? "Nenhum serviço rejeitado."
                  : "Nada por aqui."}
            </div>
          ) : (
            <div className="space-y-2.5">
              {lista.map((a) => (
                <AtividadeCard key={a.id} a={a} />
              ))}
            </div>
          )}
        </>
      )}
    </AppShell>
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
                  {["concluida", "aprovada", "aguardando_aprovacao", "rejeitada"].includes(
                    a.status,
                  ) && a.horario_termino
                    ? `Enviada ${formatDistanceToNow(new Date(a.horario_termino), { addSuffix: true, locale: ptBR })}${a.horas_trabalhadas ? ` · ${Number(a.horas_trabalhadas).toFixed(1)} h` : ""}`
                    : a.horario_inicio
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
            {a.observacoes_supervisor &&
              ["devolvida", "necessita_ajustes", "rejeitada"].includes(a.status) && (
                <div className="mt-1 flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 text-foreground">
                  <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong>Supervisor:</strong> {a.observacoes_supervisor}
                  </span>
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
