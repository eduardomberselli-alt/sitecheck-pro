import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Clock, Loader2, MapPin, MessageSquare, User } from "lucide-react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { PeriodoFiltro } from "@/components/PeriodoFiltro";
import { StatusBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import { formatDataLocal, hojeInputDate } from "@/lib/datas";
import { periodoSearchSchema, resolverPeriodo, searchDoPeriodo } from "@/lib/periodo";

/**
 * Lista de atividades usada por todos os cartões da Gestão.
 * Os filtros ficam na URL, então dá para voltar e compartilhar a visão.
 */

const FILTROS = {
  todas: "Todas as atividades",
  concluidas: "Concluídas",
  aprovadas: "Aprovadas",
  devolvidas: "Devolvidas para ajuste",
  rejeitadas: "Rejeitadas",
  aguardando: "Aguardando aprovação",
  atrasadas: "Atrasadas",
  andamento: "Em andamento",
} as const;
type Filtro = keyof typeof FILTROS;

// Filtros que mostram a situação de agora (não dependem do período).
const SEM_PERIODO: Filtro[] = ["aguardando", "atrasadas", "andamento"];

const searchSchema = periodoSearchSchema.extend({
  filtro: z
    .enum(Object.keys(FILTROS) as [Filtro, ...Filtro[]])
    .optional()
    .catch(undefined),
  condominio: z.string().uuid().optional().catch(undefined),
  colaborador: z.string().uuid().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/relatorio")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [{ title: "Relatórios — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: Relatorio,
});

type Linha = {
  id: string;
  titulo: string;
  status: string;
  categoria: string;
  bloco: string | null;
  local: string | null;
  data_prevista: string | null;
  horario_termino: string | null;
  horas_trabalhadas: number | null;
  responsavel_id: string | null;
  condominio_id: string | null;
  observacoes_supervisor: string | null;
  condominios: { nome: string } | null;
  evento?: { quando: string; observacao: string | null };
};

const CAMPOS =
  "id, titulo, status, categoria, bloco, local, data_prevista, horario_termino, horas_trabalhadas, responsavel_id, condominio_id, observacoes_supervisor, condominios(nome)";

const TODOS = "__todos__";

function Relatorio() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/relatorio" });
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const canManage = isAdminRole(roles.data);

  const filtro: Filtro = search.filtro ?? "todas";
  const usaPeriodo = !SEM_PERIODO.includes(filtro);
  const intervalo = resolverPeriodo(search);

  const nomes = useQuery({
    queryKey: ["relatorio-nomes"],
    enabled: canManage,
    queryFn: async () => {
      const [perfis, conds] = await Promise.all([
        supabase.from("profiles").select("id, nome").order("nome"),
        supabase.from("condominios").select("id, nome").order("nome"),
      ]);
      return {
        perfis: perfis.data ?? [],
        conds: conds.data ?? [],
        perfilPorId: Object.fromEntries((perfis.data ?? []).map((p) => [p.id, p.nome])),
      };
    },
  });

  const lista = useQuery({
    queryKey: [
      "relatorio",
      filtro,
      usaPeriodo ? intervalo.inicioIso : "",
      usaPeriodo ? intervalo.fimIso : "",
      search.condominio ?? "",
      search.colaborador ?? "",
    ],
    enabled: canManage,
    queryFn: async (): Promise<Linha[]> => {
      // Eventos de aprovação (aprovadas, devolvidas, rejeitadas no período).
      if (filtro === "aprovadas" || filtro === "devolvidas" || filtro === "rejeitadas") {
        const acao =
          filtro === "aprovadas"
            ? "aprovada"
            : filtro === "devolvidas"
              ? "ajustes_solicitados"
              : "rejeitada";
        let q = supabase
          .from("atividade_aprovacoes")
          .select(`created_at, observacao, atividades!inner(${CAMPOS})`)
          .eq("acao", acao)
          .gte("created_at", intervalo.inicioIso)
          .lt("created_at", intervalo.fimIso)
          .order("created_at", { ascending: false });
        if (search.condominio) q = q.eq("atividades.condominio_id", search.condominio);
        if (search.colaborador) q = q.eq("atividades.responsavel_id", search.colaborador);
        const { data, error } = await q;
        if (error) throw error;
        return (data ?? []).map((r) => {
          const ev = r as unknown as {
            created_at: string;
            observacao: string | null;
            atividades: Linha;
          };
          return { ...ev.atividades, evento: { quando: ev.created_at, observacao: ev.observacao } };
        });
      }

      let q = supabase.from("atividades").select(CAMPOS);
      if (filtro === "aguardando") {
        q = q.eq("status", "aguardando_aprovacao").order("horario_termino", { ascending: true });
      } else if (filtro === "andamento") {
        q = q.eq("status", "em_andamento").order("horario_inicio", { ascending: true });
      } else if (filtro === "atrasadas") {
        q = q
          .in("status", ["pendente", "devolvida", "necessita_ajustes"])
          .lt("data_prevista", hojeInputDate())
          .order("data_prevista", { ascending: true });
      } else if (filtro === "concluidas") {
        q = q
          .eq("status", "concluida")
          .gte("horario_termino", intervalo.inicioIso)
          .lt("horario_termino", intervalo.fimIso)
          .order("horario_termino", { ascending: false });
      } else {
        q = q
          .gte("created_at", intervalo.inicioIso)
          .lt("created_at", intervalo.fimIso)
          .order("created_at", { ascending: false });
      }
      if (search.condominio) q = q.eq("condominio_id", search.condominio);
      if (search.colaborador) q = q.eq("responsavel_id", search.colaborador);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Linha[];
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
      <AppShell title="Relatórios">
        <div className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Os relatórios são para supervisores e administradores.
        </div>
      </AppShell>
    );
  }

  const linhas = lista.data ?? [];
  const totalHoras = linhas.reduce((acc, l) => acc + Number(l.horas_trabalhadas ?? 0), 0);
  const nomeCond = nomes.data?.conds.find((c) => c.id === search.condominio)?.nome;
  const nomeColab = search.colaborador ? nomes.data?.perfilPorId[search.colaborador] : undefined;

  return (
    <AppShell
      title={FILTROS[filtro]}
      subtitle={[nomeCond, nomeColab, usaPeriodo ? intervalo.label : "situação atual"]
        .filter(Boolean)
        .join(" · ")}
    >
      <Link
        to="/gestao"
        search={searchDoPeriodo(search)}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Gestão
      </Link>

      {usaPeriodo && (
        <PeriodoFiltro
          value={search}
          onChange={(p) => navigate({ search: (s) => ({ ...s, ...p }), replace: true })}
        />
      )}

      <div className="mb-3 grid grid-cols-2 gap-2">
        <Select
          value={filtro}
          onValueChange={(v) =>
            navigate({ search: (s) => ({ ...s, filtro: v as Filtro }), replace: true })
          }
        >
          <SelectTrigger className="h-11 col-span-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(FILTROS) as Filtro[]).map((f) => (
              <SelectItem key={f} value={f}>
                {FILTROS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={search.condominio ?? TODOS}
          onValueChange={(v) =>
            navigate({
              search: (s) => ({ ...s, condominio: v === TODOS ? undefined : v }),
              replace: true,
            })
          }
        >
          <SelectTrigger className="h-11">
            <SelectValue placeholder="Condomínio" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos os condomínios</SelectItem>
            {(nomes.data?.conds ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={search.colaborador ?? TODOS}
          onValueChange={(v) =>
            navigate({
              search: (s) => ({ ...s, colaborador: v === TODOS ? undefined : v }),
              replace: true,
            })
          }
        >
          <SelectTrigger className="h-11">
            <SelectValue placeholder="Colaborador" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Toda a equipe</SelectItem>
            {(nomes.data?.perfis ?? []).map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nome || "Sem nome"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mb-3 flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm">
        <span>
          <strong>{linhas.length}</strong> {linhas.length === 1 ? "atividade" : "atividades"}
        </span>
        {totalHoras > 0 && (
          <span className="text-muted-foreground">{totalHoras.toFixed(1)} h trabalhadas</span>
        )}
      </div>

      {lista.isLoading && (
        <div className="flex justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}
      {lista.error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Erro ao carregar: {(lista.error as Error).message}
        </div>
      )}
      {!lista.isLoading && !lista.error && linhas.length === 0 && (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nada encontrado {usaPeriodo ? `em ${intervalo.label}` : "agora"}.
        </div>
      )}

      <ul className="space-y-2.5">
        {linhas.map((l, i) => (
          <li key={`${l.id}-${i}`}>
            <Link
              to="/aprovacoes/$id"
              params={{ id: l.id }}
              className="block rounded-2xl border bg-card p-4 shadow-card transition active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={l.status} />
                    <span className="text-[11px] text-muted-foreground">
                      {CATEGORIA_LABEL[l.categoria] ?? l.categoria}
                    </span>
                  </div>
                  <h3 className="font-semibold leading-snug">{l.titulo}</h3>
                </div>
                <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {l.condominios?.nome ?? "—"}
                    {l.bloco ? ` · Bloco ${l.bloco}` : ""}
                    {l.local ? ` · ${l.local}` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {(l.responsavel_id && nomes.data?.perfilPorId[l.responsavel_id]) || "—"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {l.evento
                      ? `Em ${new Date(l.evento.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
                      : l.horario_termino
                        ? `Término ${new Date(l.horario_termino).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
                        : `Prevista ${formatDataLocal(l.data_prevista)}`}
                    {l.horas_trabalhadas ? ` · ${Number(l.horas_trabalhadas).toFixed(1)} h` : ""}
                  </span>
                </div>
                {(l.evento?.observacao ||
                  (filtro === "atrasadas" ? null : l.observacoes_supervisor)) &&
                  filtro !== "aprovadas" && (
                    <div className="mt-1 flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 text-foreground">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{l.evento?.observacao || l.observacoes_supervisor}</span>
                    </div>
                  )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
