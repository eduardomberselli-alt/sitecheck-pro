import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  RotateCcw,
  Save,
  XCircle,
  Clock,
  Camera,
  Mic,
  Trash2,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { formatDataLocal } from "@/lib/datas";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import type { Database } from "@/integrations/supabase/types";

type AprovacaoAcao = Database["public"]["Enums"]["aprovacao_acao"];

export const Route = createFileRoute("/_authenticated/aprovacoes/$id")({
  head: () => ({
    meta: [{ title: "Revisar atividade — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: AprovacaoDetail,
});

type Atividade = {
  id: string;
  titulo: string;
  descricao: string | null;
  status: string;
  categoria: string;
  bloco: string | null;
  local: string | null;
  horario_inicio: string | null;
  horario_termino: string | null;
  horas_trabalhadas: number | null;
  observacoes_supervisor: string | null;
  responsavel_id: string | null;
  data_prevista: string | null;
  updated_at: string;
  condominios: { nome: string; clientes: { nome: string } | null } | null;
};

type Foto = { id: string; storage_path: string };
type Audio = { id: string; storage_path: string; duracao_seg: number | null };
type Aprovacao = {
  id: string;
  acao: AprovacaoAcao;
  observacao: string | null;
  aprovador_id: string;
  created_at: string;
};

function AprovacaoDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, loading: sessionLoading } = useSession();
  const roles = useMyRoles(user?.id);
  const canApprove = isAdminRole(roles.data);

  useEffect(() => {
    if (!sessionLoading && !roles.isLoading && !canApprove) {
      navigate({ to: "/app", replace: true });
    }
  }, [sessionLoading, roles.isLoading, canApprove, navigate]);

  const atividade = useQuery({
    queryKey: ["aprovacao-atividade", id],
    enabled: canApprove,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividades")
        .select(
          "id, titulo, descricao, status, categoria, bloco, local, horario_inicio, horario_termino, horas_trabalhadas, observacoes_supervisor, responsavel_id, data_prevista, updated_at, condominios(nome, clientes(nome))",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Atividade | null;
    },
  });

  const responsavel = useQuery({
    queryKey: ["profile", atividade.data?.responsavel_id],
    enabled: !!atividade.data?.responsavel_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("nome")
        .eq("id", atividade.data!.responsavel_id!)
        .maybeSingle();
      if (error) throw error;
      return data?.nome ?? null;
    },
  });

  const fotos = useQuery({
    queryKey: ["aprovacao-fotos", id],
    enabled: canApprove,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_fotos")
        .select("id, storage_path")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Foto[];
    },
  });

  const audios = useQuery({
    queryKey: ["aprovacao-audios", id],
    enabled: canApprove,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_audios")
        .select("id, storage_path, duracao_seg")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Audio[];
    },
  });

  const historico = useQuery({
    queryKey: ["aprovacao-hist", id],
    enabled: canApprove,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_aprovacoes")
        .select("id, acao, observacao, aprovador_id, created_at")
        .eq("atividade_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Aprovacao[];
    },
  });

  const aprovadorIds = useMemo(
    () => Array.from(new Set((historico.data ?? []).map((h) => h.aprovador_id))),
    [historico.data],
  );
  const aprovadores = useQuery({
    queryKey: ["profiles-map", aprovadorIds],
    enabled: aprovadorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, nome")
        .in("id", aprovadorIds);
      if (error) throw error;
      return new Map((data ?? []).map((p) => [p.id, p.nome]));
    },
  });

  const [descricao, setDescricao] = useState("");
  const [observ, setObserv] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "ajustes" | "rejeitar">(null);
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    if (atividade.data && !initialized) {
      setDescricao(atividade.data.descricao ?? "");
      setObserv(atividade.data.observacoes_supervisor ?? "");
      setInitialized(true);
    }
  }, [atividade.data, initialized]);

  // Signed URLs
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    (async () => {
      const paths = (fotos.data ?? []).map((f) => f.storage_path);
      if (!paths.length) return;
      const { data } = await supabase.storage.from("atividade-fotos").createSignedUrls(paths, 3600);
      const map: Record<string, string> = {};
      (data ?? []).forEach((s, i) => {
        if (s.signedUrl) map[(fotos.data ?? [])[i].id] = s.signedUrl;
      });
      setFotoUrls(map);
    })();
  }, [fotos.data]);
  useEffect(() => {
    (async () => {
      const paths = (audios.data ?? []).map((a) => a.storage_path);
      if (!paths.length) return;
      const { data } = await supabase.storage
        .from("atividade-audios")
        .createSignedUrls(paths, 3600);
      const map: Record<string, string> = {};
      (data ?? []).forEach((s, i) => {
        if (s.signedUrl) map[(audios.data ?? [])[i].id] = s.signedUrl;
      });
      setAudioUrls(map);
    })();
  }, [audios.data]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("atividades")
        .update({
          descricao,
          observacoes_supervisor: observ,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Alterações salvas");
      qc.invalidateQueries({ queryKey: ["aprovacao-atividade", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const decideMut = useMutation({
    mutationFn: async ({
      acao,
      novoStatus,
      obs,
    }: {
      acao: AprovacaoAcao;
      novoStatus: "concluida" | "necessita_ajustes" | "rejeitada";
      obs: string | null;
    }) => {
      if (!user) throw new Error("Sessão inválida");
      // salvar edições pendentes
      const { error: upErr } = await supabase
        .from("atividades")
        .update({
          descricao,
          // O motivo do ajuste/rejeição vai para o campo que o colaborador vê.
          // Antes ficava só no histórico de aprovações, e o colaborador
          // recebia a atividade de volta sem saber o que corrigir.
          observacoes_supervisor: obs ?? observ,
          status: novoStatus,
        })
        .eq("id", id);
      if (upErr) throw upErr;
      const { error: hErr } = await supabase.from("atividade_aprovacoes").insert({
        atividade_id: id,
        aprovador_id: user.id,
        acao,
        observacao: obs,
      });
      if (hErr) throw hErr;
    },
    onSuccess: (_data, vars) => {
      const msgs: Record<string, string> = {
        aprovada: "Atividade aprovada",
        ajustes_solicitados: "Ajustes solicitados ao colaborador",
        rejeitada: "Atividade rejeitada",
      };
      toast.success(msgs[vars.acao] ?? "Registrado");
      qc.invalidateQueries({ queryKey: ["aprovacoes-list"] });
      qc.invalidateQueries({ queryKey: ["gestao-stats"] });
      qc.invalidateQueries({ queryKey: ["relatorio"] });
      navigate({ to: "/aprovacoes" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteFotoMut = useMutation({
    mutationFn: async (foto: Foto) => {
      await supabase.storage.from("atividade-fotos").remove([foto.storage_path]);
      const { error } = await supabase.from("atividade_fotos").delete().eq("id", foto.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["aprovacao-fotos", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canApprove || atividade.isLoading || sessionLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const a = atividade.data;
  if (!a) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted-foreground">Atividade não encontrada.</p>
        <Link to="/aprovacoes" className="text-primary underline">
          Voltar
        </Link>
      </div>
    );
  }

  const fmtDateTime = (iso: string | null) =>
    iso ? format(new Date(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : "—";

  return (
    <div className="flex min-h-screen flex-col bg-background pb-40">
      <header className="bg-gradient-navy text-navy-foreground px-4 pb-5 pt-8 safe-top">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <Link
            to="/aprovacoes"
            onClick={(e) => {
              // Volta para onde veio (fila ou relatório).
              if (window.history.length > 1) {
                e.preventDefault();
                window.history.back();
              }
            }}
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10"
            aria-label="Voltar"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wider text-white/70">Revisar atividade</p>
            <h1 className="mt-0.5 truncate font-display text-lg font-bold">{a.titulo}</h1>
          </div>
          <StatusBadge status={a.status} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-4">
        <section className="rounded-2xl border bg-card p-4 shadow-card">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Informações
          </h2>
          <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <Info label="Condomínio" value={a.condominios?.nome ?? "—"} />
            <Info label="Cliente" value={a.condominios?.clientes?.nome ?? "—"} />
            <Info
              label="Local"
              value={
                [a.bloco ? `Bloco ${a.bloco}` : null, a.local].filter(Boolean).join(" · ") || "—"
              }
            />
            <Info label="Categoria" value={CATEGORIA_LABEL[a.categoria] ?? a.categoria} />
            <Info label="Responsável" value={responsavel.data ?? "—"} />
            <Info label="Data" value={a.data_prevista ? formatDataLocal(a.data_prevista) : "—"} />
            <Info label="Início" value={fmtDateTime(a.horario_inicio)} />
            <Info label="Término" value={fmtDateTime(a.horario_termino)} />
            <Info
              label="Horas trabalhadas"
              value={a.horas_trabalhadas != null ? `${a.horas_trabalhadas.toFixed(2)} h` : "—"}
            />
          </dl>
        </section>

        <section className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Descrição do serviço
            </h2>
            <span className="text-[11px] text-muted-foreground">editável antes da aprovação</span>
          </div>
          <Textarea
            className="mt-2 min-h-[120px]"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </section>

        <section className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Fotos
            </h2>
            <span className="text-[11px] text-muted-foreground">
              <Camera className="mr-1 inline h-3 w-3" />
              {fotos.data?.length ?? 0}
            </span>
          </div>
          {(fotos.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma foto enviada.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {fotos.data!.map((f) => (
                <div
                  key={f.id}
                  className="group relative aspect-square overflow-hidden rounded-xl bg-muted"
                >
                  {fotoUrls[f.id] ? (
                    <button
                      type="button"
                      className="block h-full w-full"
                      onClick={() => setPreview(fotoUrls[f.id])}
                    >
                      <img
                        src={fotoUrls[f.id]}
                        alt="Foto da atividade"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("Remover esta foto?")) deleteFotoMut.mutate(f);
                    }}
                    className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-lg bg-destructive/90 text-destructive-foreground opacity-0 transition group-hover:opacity-100"
                    aria-label="Remover foto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {(audios.data?.length ?? 0) > 0 && (
          <section className="rounded-2xl border bg-card p-4 shadow-card">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <Mic className="mr-1 inline h-4 w-4" /> Áudios
            </h2>
            <ul className="mt-3 space-y-3">
              {audios.data!.map((au) => (
                <li key={au.id}>
                  {audioUrls[au.id] ? (
                    <audio controls className="w-full" src={audioUrls[au.id]} />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl border bg-card p-4 shadow-card">
          <Tabs defaultValue="observ">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="observ">Observações técnicas</TabsTrigger>
              <TabsTrigger value="hist">
                <History className="mr-1 h-4 w-4" /> Histórico
              </TabsTrigger>
            </TabsList>
            <TabsContent value="observ" className="mt-3">
              <p className="text-xs text-muted-foreground">
                Anotações do supervisor. O colaborador não pode editá-las.
              </p>
              <Textarea
                className="mt-2 min-h-[100px]"
                placeholder="Ex.: verificar torque das conexões na próxima manutenção..."
                value={observ}
                onChange={(e) => setObserv(e.target.value)}
              />
            </TabsContent>
            <TabsContent value="hist" className="mt-3">
              {historico.isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : (historico.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma ação registrada ainda.</p>
              ) : (
                <ul className="space-y-3">
                  {historico.data!.map((h) => (
                    <li key={h.id} className="rounded-xl border bg-background p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <AcaoBadge acao={h.acao} />
                        <span className="text-[11px] text-muted-foreground">
                          {format(new Date(h.created_at), "dd/MM/yy HH:mm", {
                            locale: ptBR,
                          })}
                          {" · "}
                          {formatDistanceToNow(new Date(h.created_at), {
                            addSuffix: true,
                            locale: ptBR,
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        por {aprovadores.data?.get(h.aprovador_id) ?? "—"}
                      </p>
                      {h.observacao && <p className="mt-2 whitespace-pre-wrap">{h.observacao}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </section>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => saveMut.mutate()}
          disabled={saveMut.isPending}
        >
          <Save className="h-4 w-4" /> Salvar alterações
        </Button>
      </main>

      {/* Aberta a partir dos relatórios, a atividade pode já estar decidida:
          aí mostra só o status, sem os botões de decisão. */}
      {a.status !== "aguardando_aprovacao" ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-4 pb-4 pt-3 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Situação atual</span>
            <StatusBadge status={a.status} />
          </div>
        </div>
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-4 pb-4 pt-3 backdrop-blur safe-bottom">
          <div className="mx-auto grid max-w-3xl grid-cols-3 gap-2">
            <Button
              variant="destructive"
              onClick={() => {
                setMotivo("");
                setDialog("rejeitar");
              }}
              disabled={decideMut.isPending}
            >
              <XCircle className="h-4 w-4" /> Rejeitar
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMotivo("");
                setDialog("ajustes");
              }}
              disabled={decideMut.isPending}
            >
              <RotateCcw className="h-4 w-4" /> Ajustes
            </Button>
            <Button
              onClick={() =>
                decideMut.mutate({
                  acao: "aprovada",
                  novoStatus: "concluida",
                  obs: null,
                })
              }
              disabled={decideMut.isPending}
            >
              {decideMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Aprovar
            </Button>
          </div>
        </div>
      )}

      {/* Preview modal */}
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl bg-transparent p-0 shadow-none border-0">
          {preview && (
            <img src={preview} alt="Foto" className="mx-auto max-h-[85vh] w-auto rounded-xl" />
          )}
        </DialogContent>
      </Dialog>

      {/* Ajustes / Rejeitar */}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "ajustes" ? "Solicitar ajustes" : "Rejeitar atividade"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "ajustes"
                ? "Descreva o que o colaborador precisa corrigir. Ele verá esta mensagem ao reabrir a atividade."
                : "Explique o motivo da rejeição. Esta atividade não será considerada concluída."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            className="min-h-[120px]"
            placeholder="Motivo..."
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button
              variant={dialog === "rejeitar" ? "destructive" : "default"}
              disabled={!motivo.trim() || decideMut.isPending}
              onClick={() => {
                if (!motivo.trim()) return;
                if (dialog === "ajustes") {
                  decideMut.mutate({
                    acao: "ajustes_solicitados",
                    novoStatus: "necessita_ajustes",
                    obs: motivo.trim(),
                  });
                } else {
                  decideMut.mutate({
                    acao: "rejeitada",
                    novoStatus: "rejeitada",
                    obs: motivo.trim(),
                  });
                }
                setDialog(null);
              }}
            >
              {decideMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : dialog === "ajustes" ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm">{value}</dd>
    </div>
  );
}

function AcaoBadge({ acao }: { acao: AprovacaoAcao }) {
  const map: Record<AprovacaoAcao, { label: string; cls: string }> = {
    aprovada: { label: "Aprovada", cls: "bg-success/15 text-success" },
    ajustes_solicitados: {
      label: "Ajustes solicitados",
      cls: "bg-warning/25 text-warning-foreground",
    },
    rejeitada: {
      label: "Rejeitada",
      cls: "bg-destructive text-destructive-foreground",
    },
  };
  const s = map[acao];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${s.cls}`}
    >
      {s.label}
    </span>
  );
}
