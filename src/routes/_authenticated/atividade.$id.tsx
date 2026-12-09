import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Mic,
  Pencil,
  Play,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge, PrioridadeBadge, CATEGORIA_LABEL } from "@/components/StatusBadge";
import { gerarDescricaoTecnica } from "@/lib/ai-execucao.functions";
import { comprimirFoto, extensaoAudio } from "@/lib/imagem";

export const Route = createFileRoute("/_authenticated/atividade/$id")({
  head: () => ({
    meta: [{ title: "Atividade — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: AtividadeDetail,
});

type Atividade = {
  id: string;
  titulo: string;
  descricao: string | null;
  status: string;
  prioridade: string;
  categoria: string;
  bloco: string | null;
  local: string | null;
  horario_inicio: string | null;
  horario_termino: string | null;
  horas_trabalhadas: number | null;
  observacoes_supervisor: string | null;
  responsavel_id: string | null;
  condominios: { nome: string } | null;
};

type Foto = {
  id: string;
  storage_path: string;
  created_at: string;
  execucao_id: string | null;
};
type Audio = {
  id: string;
  storage_path: string;
  duracao_seg: number | null;
  created_at: string;
  execucao_id: string | null;
};
type Execucao = {
  id: string;
  transcricao: string | null;
  descricao_ia: string | null;
  observacao: string | null;
  created_at: string;
};

function AtividadeDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [wizardOpen, setWizardOpen] = useState(false);

  const atividade = useQuery({
    queryKey: ["atividade", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividades")
        .select(
          "id, titulo, descricao, status, prioridade, categoria, bloco, local, horario_inicio, horario_termino, horas_trabalhadas, observacoes_supervisor, responsavel_id, condominios(nome)",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Atividade | null;
    },
  });

  const execucoes = useQuery({
    queryKey: ["atividade-execucoes", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_execucoes" as never)
        .select("id, transcricao, descricao_ia, observacao, created_at")
        .eq("atividade_id" as never, id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as Execucao[];
    },
  });

  const fotos = useQuery({
    queryKey: ["atividade-fotos", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_fotos")
        .select("id, storage_path, created_at, execucao_id")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as Foto[];
    },
  });

  const audios = useQuery({
    queryKey: ["atividade-audios", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_audios")
        .select("id, storage_path, duracao_seg, created_at, execucao_id")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as Audio[];
    },
  });

  // Decisões do supervisor sobre esta atividade (aprovação, ajustes, rejeição).
  const historico = useQuery({
    queryKey: ["atividade-historico", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_aprovacoes")
        .select("id, acao, observacao, created_at, aprovador_id")
        .eq("atividade_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const ids = Array.from(new Set((data ?? []).map((h) => h.aprovador_id)));
      const { data: perfis } = ids.length
        ? await supabase.from("profiles").select("id, nome").in("id", ids)
        : { data: [] as { id: string; nome: string }[] };
      const nome = Object.fromEntries((perfis ?? []).map((p) => [p.id, p.nome]));
      return (data ?? []).map((h) => ({
        ...h,
        aprovadorNome: nome[h.aprovador_id] ?? "Supervisor",
      }));
    },
  });

  const iniciarMut = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("atividades")
        .update({ status: "em_andamento", horario_inicio: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Serviço iniciado");
      qc.invalidateQueries({ queryKey: ["atividade", id] });
      qc.invalidateQueries({ queryKey: ["minhas-atividades"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const concluirMut = useMutation({
    mutationFn: async () => {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from("atividades")
        .update({
          status: "aguardando_aprovacao",
          // Sempre o horário atual: quando o supervisor devolve para ajustes e o
          // serviço é reenviado, antes ficava gravado o término do 1º envio.
          horario_termino: now,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Serviço enviado para aprovação");
      qc.invalidateQueries({ queryKey: ["atividade", id] });
      qc.invalidateQueries({ queryKey: ["minhas-atividades"] });
      navigate({ to: "/app" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (atividade.isLoading) {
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
        <Link to="/app" className="text-primary underline">
          Voltar
        </Link>
      </div>
    );
  }

  const locked = ["aguardando_aprovacao", "aprovada", "concluida", "rejeitada"].includes(a.status);
  const started = !!a.horario_inicio;
  const ended = !!a.horario_termino;
  const canRegister = started && !locked;

  const fotosByExec = groupBy(fotos.data ?? [], (f) => f.execucao_id ?? "__orphan__");
  const audiosByExec = groupBy(audios.data ?? [], (au) => au.execucao_id ?? "__orphan__");
  const orphanFotos = fotosByExec["__orphan__"] ?? [];
  const orphanAudios = audiosByExec["__orphan__"] ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-background pb-40">
      <header className="bg-gradient-navy text-navy-foreground px-5 pb-6 pt-10 safe-top">
        <div className="mx-auto max-w-md">
          <Link
            to="/app"
            className="inline-flex items-center gap-1 text-sm text-white/70 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Atividades
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={a.status} />
            <PrioridadeBadge prioridade={a.prioridade} />
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide">
              {CATEGORIA_LABEL[a.categoria] ?? a.categoria}
            </span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight">
            {a.titulo}
          </h1>
          {a.condominios?.nome && (
            <div className="mt-2 flex items-center gap-1.5 text-sm text-white/80">
              <MapPin className="h-4 w-4" />
              <span className="truncate">
                {a.condominios.nome}
                {a.bloco ? ` · Bloco ${a.bloco}` : ""}
                {a.local ? ` · ${a.local}` : ""}
              </span>
            </div>
          )}
          {a.descricao && (
            <p className="mt-3 text-sm leading-relaxed text-white/80">{a.descricao}</p>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-4">
        {/* Timer */}
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Tempo de serviço
              </p>
              <p className="mt-1 font-display text-lg font-semibold">
                <LiveTimer
                  inicio={a.horario_inicio}
                  termino={a.horario_termino}
                  horas={a.horas_trabalhadas}
                />
              </p>
              {a.horario_inicio && (
                <p className="text-xs text-muted-foreground">
                  Iniciado{" "}
                  {formatDistanceToNow(new Date(a.horario_inicio), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </p>
              )}
            </div>
          </div>

          {!locked && !started && (
            <Button
              onClick={() => iniciarMut.mutate()}
              disabled={iniciarMut.isPending}
              className="mt-4 h-14 w-full text-base font-semibold"
            >
              {iniciarMut.isPending ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Play className="mr-2 h-5 w-5 fill-current" />
              )}
              Iniciar serviço
            </Button>
          )}
        </div>

        {/* Timeline */}
        {(execucoes.data?.length ?? 0) > 0 || orphanFotos.length > 0 || orphanAudios.length > 0 ? (
          <section className="rounded-2xl border bg-card p-4 shadow-card">
            <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Linha do tempo
            </h2>
            <div className="space-y-4">
              {a.horario_inicio && (
                <TimelineDot
                  icon={<Play className="h-3 w-3" />}
                  label="Início da execução"
                  time={a.horario_inicio}
                />
              )}
              {(execucoes.data ?? []).map((ex, idx) => (
                <ExecucaoItem
                  key={ex.id}
                  index={idx + 1}
                  execucao={ex}
                  fotos={fotosByExec[ex.id] ?? []}
                  audios={audiosByExec[ex.id] ?? []}
                  disabled={locked}
                  onDeleted={() => {
                    qc.invalidateQueries({ queryKey: ["atividade-execucoes", id] });
                    qc.invalidateQueries({ queryKey: ["atividade-fotos", id] });
                    qc.invalidateQueries({ queryKey: ["atividade-audios", id] });
                  }}
                />
              ))}
              {(orphanFotos.length > 0 || orphanAudios.length > 0) && (
                <OrphanAttachments fotos={orphanFotos} audios={orphanAudios} />
              )}
              {a.horario_termino && (
                <TimelineDot
                  icon={<CheckCircle2 className="h-3 w-3" />}
                  label="Serviço concluído"
                  time={a.horario_termino}
                  variant="success"
                />
              )}
            </div>
          </section>
        ) : started && !locked ? (
          <div className="rounded-2xl border border-dashed bg-card p-6 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Camera className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium">Nenhum registro ainda</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Use o botão <span className="font-semibold">+ Registrar</span> para adicionar fotos e
              áudio.
            </p>
          </div>
        ) : null}

        {a.observacoes_supervisor && (
          <section className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-warning-foreground">
              Observações do supervisor
            </h2>
            <p className="mt-2 text-sm text-warning-foreground">{a.observacoes_supervisor}</p>
          </section>
        )}

        {(historico.data?.length ?? 0) > 0 && (
          <section className="rounded-2xl border bg-card p-4 shadow-card">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Retorno do supervisor
            </h2>
            <ul className="mt-3 space-y-3">
              {historico.data!.map((h) => (
                <li
                  key={h.id}
                  className="border-l-2 pl-3 text-sm"
                  style={{ borderColor: "currentColor" }}
                >
                  <p className="font-medium">
                    {h.acao === "aprovada"
                      ? "✅ Aprovada"
                      : h.acao === "ajustes_solicitados"
                        ? "🔁 Ajustes solicitados"
                        : "❌ Rejeitada"}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      · {h.aprovadorNome} ·{" "}
                      {new Date(h.created_at).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                  </p>
                  {h.observacao && <p className="mt-0.5 text-muted-foreground">{h.observacao}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {/* Floating action button — Registrar Execução */}
      {canRegister && (
        <button
          onClick={() => setWizardOpen(true)}
          className="fixed bottom-24 right-4 z-40 grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-elevated active:scale-95"
          aria-label="Registrar execução"
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

      {/* Bottom bar — Concluir */}
      {canRegister && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur safe-bottom">
          <div className="mx-auto max-w-md px-4 pt-3">
            <Button
              onClick={() => {
                if (
                  (execucoes.data?.length ?? 0) === 0 &&
                  orphanFotos.length === 0 &&
                  orphanAudios.length === 0
                ) {
                  const ok = confirm("Nenhum registro foi feito. Concluir mesmo assim?");
                  if (!ok) return;
                }
                concluirMut.mutate();
              }}
              disabled={concluirMut.isPending}
              className="h-14 w-full text-base font-semibold"
            >
              {concluirMut.isPending ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Send className="mr-2 h-5 w-5" />
              )}
              Concluir serviço
            </Button>
          </div>
        </div>
      )}

      {locked && (a.status === "aprovada" || a.status === "concluida") && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-success/10 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 text-success" />
            <p className="text-sm font-medium text-success">
              Atividade concluída e registrada no histórico.
            </p>
          </div>
        </div>
      )}
      {locked && a.status === "rejeitada" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-destructive/10 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-3">
            <p className="text-sm font-medium text-destructive">
              Atividade rejeitada pelo supervisor.
            </p>
          </div>
        </div>
      )}
      {locked && a.status === "aguardando_aprovacao" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-warning/10 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-3">
            <Clock className="h-5 w-5 text-warning-foreground" />
            <p className="text-sm font-medium text-warning-foreground">
              Aguardando aprovação do supervisor.
            </p>
          </div>
        </div>
      )}

      {wizardOpen && (
        <WizardExecucao
          atividadeId={id}
          contexto={a.titulo}
          onClose={() => setWizardOpen(false)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["atividade-execucoes", id] });
            qc.invalidateQueries({ queryKey: ["atividade-fotos", id] });
            qc.invalidateQueries({ queryKey: ["atividade-audios", id] });
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Wizard ---------------- */

type WizardStep = 1 | 2 | 3 | 4;

function WizardExecucao({
  atividadeId,
  contexto,
  onClose,
  onSaved,
}: {
  atividadeId: string;
  contexto: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [step, setStep] = useState<WizardStep>(1);
  const [fotos, setFotos] = useState<File[]>([]);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioDur, setAudioDur] = useState(0);
  const [transcricao, setTranscricao] = useState("");
  const [descricao, setDescricao] = useState("");
  const [processingIA, setProcessingIA] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingMsg, setSavingMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Prévias das fotos (criadas uma vez por arquivo e liberadas depois).
  const previews = useMemo(() => fotos.map((f) => URL.createObjectURL(f)), [fotos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  function addFotos(list: FileList | null) {
    if (!list) return;
    const arr = Array.from(list).slice(0, 10 - fotos.length);
    setFotos((prev) => [...prev, ...arr].slice(0, 10));
  }

  async function runIA() {
    if (!audioBlob && !transcricao.trim()) {
      toast.error("Grave um áudio ou digite uma anotação primeiro");
      return;
    }
    setProcessingIA(true);
    try {
      // Com áudio: transcreve e descreve. Sem áudio: a IA usa o texto digitado.
      const res = (await gerarDescricaoTecnica({
        data: audioBlob
          ? {
              audioBase64: await blobToBase64(audioBlob),
              mimeType: audioBlob.type || "audio/webm",
              contexto,
            }
          : { texto: transcricao, contexto },
      })) as { transcricao: string; descricao: string; aviso?: string };
      if (res.transcricao) setTranscricao(res.transcricao);
      if (res.descricao) setDescricao(res.descricao);
      if (res.aviso) toast.warning(res.aviso);
      else toast.success("Descrição gerada pela IA");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na IA");
    } finally {
      setProcessingIA(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("Sessão expirada. Entre novamente.");

      // 1) criar execução
      const { data: execData, error: execErr } = await supabase
        .from("atividade_execucoes" as never)
        .insert({
          atividade_id: atividadeId,
          created_by: uid,
          transcricao: transcricao || null,
          descricao_ia: descricao || null,
        } as never)
        .select("id")
        .single();
      if (execErr) throw execErr;
      const execId = (execData as { id: string }).id;

      // 2) upload fotos
      for (const [i, f] of fotos.entries()) {
        setSavingMsg(`Enviando foto ${i + 1} de ${fotos.length}...`);
        const blob = await comprimirFoto(f);
        const isJpeg = blob !== f || /jpe?g$/i.test(f.name);
        const ext = isJpeg ? "jpg" : (f.name.split(".").pop() ?? "jpg").toLowerCase();
        const path = `${atividadeId}/${execId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("atividade-fotos")
          .upload(path, blob, { contentType: blob === f ? f.type || "image/jpeg" : "image/jpeg" });
        if (upErr) throw upErr;
        const { error: insErr } = await supabase.from("atividade_fotos").insert({
          atividade_id: atividadeId,
          storage_path: path,
          created_by: uid,
          execucao_id: execId,
        } as never);
        if (insErr) throw insErr;
      }

      // 3) upload áudio
      if (audioBlob) {
        setSavingMsg("Enviando áudio...");
        const ext = extensaoAudio(audioBlob.type || "audio/webm");
        const path = `${atividadeId}/${execId}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("atividade-audios")
          .upload(path, audioBlob, { contentType: audioBlob.type || "audio/webm" });
        if (upErr) throw upErr;
        const { error: insErr } = await supabase.from("atividade_audios").insert({
          atividade_id: atividadeId,
          storage_path: path,
          duracao_seg: audioDur,
          created_by: uid,
          execucao_id: execId,
        } as never);
        if (insErr) throw insErr;
      }

      toast.success("Registro salvo");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar");
    } finally {
      setSaving(false);
      setSavingMsg("");
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[100dvh] max-w-md flex-col gap-0 rounded-none p-0 sm:h-auto sm:max-h-[95vh] sm:rounded-2xl">
        <DialogTitle className="sr-only">Registrar execução</DialogTitle>
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="font-display text-base font-semibold">Registrar execução</div>
          <div className="w-9" />
        </div>

        {/* Steps indicator */}
        <div className="flex gap-1 px-4 pt-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1 flex-1 rounded-full ${n <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>
        <p className="px-4 pt-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Etapa {step} de 4 —{" "}
          {step === 1 ? "Fotos" : step === 2 ? "Áudio" : step === 3 ? "IA" : "Salvar"}
        </p>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Adicione até 10 fotos. Toque para tirar com a câmera ou escolher da galeria.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {fotos.map((f, i) => (
                  <div
                    key={i}
                    className="relative aspect-square overflow-hidden rounded-xl bg-muted"
                  >
                    <img src={previews[i]} alt="" className="h-full w-full object-cover" />
                    <button
                      onClick={() => setFotos((prev) => prev.filter((_, j) => j !== i))}
                      className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"
                      aria-label="Remover"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {fotos.length < 10 && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="grid aspect-square place-items-center rounded-xl border-2 border-dashed border-input text-muted-foreground active:scale-95"
                  >
                    <Plus className="h-6 w-6" />
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                hidden
                onChange={(e) => {
                  addFotos(e.target.files);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              />
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={fotos.length >= 10}
                className="h-14 w-full text-base"
              >
                <Camera className="mr-2 h-5 w-5" />
                {fotos.length === 0 ? "Abrir câmera" : "Adicionar mais fotos"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{fotos.length}/10 fotos</p>
            </div>
          )}

          {step === 2 && (
            <AudioStep
              blob={audioBlob}
              onRecorded={(b, dur) => {
                setAudioBlob(b);
                setAudioDur(dur);
              }}
              onClear={() => {
                setAudioBlob(null);
                setAudioDur(0);
                setTranscricao("");
              }}
              transcricao={transcricao}
              onTranscricaoChange={setTranscricao}
            />
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-primary/5 p-4">
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="h-5 w-5" />
                  <span className="font-display text-sm font-semibold">
                    Descrição técnica por IA
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  A IA transcreve seu áudio e escreve um texto pronto para o relatório. Você pode
                  editar antes de salvar.
                </p>
              </div>

              {audioBlob || transcricao.trim() ? (
                <Button
                  onClick={runIA}
                  disabled={processingIA}
                  className="h-14 w-full text-base font-semibold"
                >
                  {processingIA ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Processando áudio...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-5 w-5" />
                      {descricao ? "Gerar novamente" : "Gerar descrição"}
                    </>
                  )}
                </Button>
              ) : (
                <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                  Nenhum áudio ou anotação. Você pode escrever a descrição manualmente abaixo.
                </p>
              )}

              {transcricao && (
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {audioBlob ? "Transcrição do áudio" : "Anotação digitada"}
                  </label>
                  <p className="rounded-xl bg-muted p-3 text-sm italic text-muted-foreground">
                    "{transcricao}"
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <Pencil className="h-3 w-3" />
                  Descrição técnica
                </label>
                <Textarea
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="A descrição gerada aparecerá aqui. Você pode editá-la livremente."
                  className="min-h-40 resize-none"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Revise o registro antes de salvar.</p>
              <SummaryRow label="Fotos" value={`${fotos.length}`} />
              <SummaryRow label="Áudio" value={audioBlob ? formatSec(audioDur) : "—"} />
              <SummaryRow
                label="Descrição"
                value={
                  descricao ? `${descricao.slice(0, 60)}${descricao.length > 60 ? "…" : ""}` : "—"
                }
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 border-t bg-card px-4 py-3">
          {step > 1 ? (
            <Button
              variant="outline"
              onClick={() => setStep((s) => (s - 1) as WizardStep)}
              disabled={saving}
              className="h-12"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </Button>
          ) : (
            <div className="w-20" />
          )}
          {step < 4 ? (
            <Button
              onClick={() => setStep((s) => (s + 1) as WizardStep)}
              className="h-12 flex-1 text-base"
            >
              Avançar
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={save}
              disabled={saving || (fotos.length === 0 && !audioBlob && !descricao)}
              className="h-12 flex-1 text-base"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {saving ? savingMsg || "Salvando..." : "Salvar registro"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Audio recorder step ---------------- */

function AudioStep({
  blob,
  onRecorded,
  onClear,
  transcricao,
  onTranscricaoChange,
}: {
  blob: Blob | null;
  onRecorded: (b: Blob, dur: number) => void;
  onClear: () => void;
  transcricao: string;
  onTranscricaoChange: (v: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const audioUrl = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);

  // Libera o microfone se o wizard for fechado durante a gravação.
  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      const rec = recorderRef.current;
      if (rec && rec.state !== "inactive") {
        rec.onstop = null;
        rec.stop();
        rec.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function start() {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Este navegador não grava áudio. Digite a anotação abaixo.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        // Usa o formato real do navegador: iPhone grava audio/mp4, não webm.
        // Rotular como webm fazia a transcrição falhar no iPhone.
        const b = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const dur = Math.round((Date.now() - startedAtRef.current) / 1000);
        onRecorded(b, dur);
      };
      rec.start();
      recorderRef.current = rec;
      startedAtRef.current = Date.now();
      setElapsed(0);
      setRecording(true);
      tickRef.current = window.setInterval(() => {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 500);
    } catch (e) {
      toast.error(
        e instanceof Error && e.name === "NotAllowedError"
          ? "Permita o uso do microfone nas configurações do navegador."
          : "Não foi possível acessar o microfone",
      );
    }
  }

  function stop() {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    setRecording(false);
    if (tickRef.current) window.clearInterval(tickRef.current);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Grave uma descrição falada do que foi feito. A IA transcreve e escreve o texto técnico.
      </p>

      {!blob ? (
        <button
          type="button"
          // Só "toque para gravar / toque para parar". Antes havia também
          // "segure para falar": no computador, um clique iniciava, parava e
          // reiniciava a gravação em seguida.
          onClick={recording ? stop : start}
          className={`grid h-40 w-full place-items-center rounded-2xl text-white shadow-elevated transition ${
            recording ? "animate-pulse bg-destructive" : "bg-primary active:scale-[0.98]"
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            {recording ? (
              <>
                <Square className="h-10 w-10 fill-current" />
                <span className="font-display text-lg font-semibold">{formatSec(elapsed)}</span>
                <span className="text-xs opacity-80">Toque para parar</span>
              </>
            ) : (
              <>
                <Mic className="h-12 w-12" />
                <span className="font-display text-lg font-semibold">Toque para gravar</span>
                <span className="text-xs opacity-80">e toque de novo para parar</span>
              </>
            )}
          </div>
        </button>
      ) : (
        <div className="space-y-3">
          <audio controls src={audioUrl!} className="w-full" />
          <Button variant="outline" onClick={onClear} className="h-11 w-full">
            <Trash2 className="mr-2 h-4 w-4" />
            Gravar novamente
          </Button>
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Ou digite manualmente
        </label>
        <Textarea
          value={transcricao}
          onChange={(e) => onTranscricaoChange(e.target.value)}
          placeholder="Ex.: Troquei 6 pastilhas na fachada norte e refiz o reboco solto."
          className="min-h-24 resize-none"
        />
      </div>
    </div>
  );
}

/* ---------------- Timeline items ---------------- */

function ExecucaoItem({
  index,
  execucao,
  fotos,
  audios,
  disabled,
  onDeleted,
}: {
  index: number;
  execucao: Execucao;
  fotos: Foto[];
  audios: Audio[];
  disabled: boolean;
  onDeleted: () => void;
}) {
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fUrls: [string, string][] = [];
      for (const f of fotos) {
        const { data } = await supabase.storage
          .from("atividade-fotos")
          .createSignedUrl(f.storage_path, 3600);
        if (data?.signedUrl) fUrls.push([f.id, data.signedUrl]);
      }
      const aUrls: [string, string][] = [];
      for (const a of audios) {
        const { data } = await supabase.storage
          .from("atividade-audios")
          .createSignedUrl(a.storage_path, 3600);
        if (data?.signedUrl) aUrls.push([a.id, data.signedUrl]);
      }
      if (!cancelled) {
        setFotoUrls(Object.fromEntries(fUrls));
        setAudioUrls(Object.fromEntries(aUrls));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fotos, audios]);

  async function del() {
    if (!confirm("Excluir este registro?")) return;
    for (const f of fotos) {
      await supabase.storage.from("atividade-fotos").remove([f.storage_path]);
    }
    for (const a of audios) {
      await supabase.storage.from("atividade-audios").remove([a.storage_path]);
    }
    await supabase
      .from("atividade_execucoes" as never)
      .delete()
      .eq("id" as never, execucao.id);
    onDeleted();
  }

  return (
    <div className="relative rounded-xl border bg-background p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
            {index}
          </span>
          <span className="text-xs text-muted-foreground">
            {new Date(execucao.created_at).toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
        {!disabled && (
          <button
            onClick={del}
            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted"
            aria-label="Excluir registro"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {execucao.descricao_ia && (
        <p className="mt-2 text-sm leading-relaxed">{execucao.descricao_ia}</p>
      )}

      {fotos.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {fotos.map((f) => (
            <div key={f.id} className="aspect-square overflow-hidden rounded-md bg-muted">
              {fotoUrls[f.id] ? (
                <img
                  src={fotoUrls[f.id]}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {audios.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {audios.map((a) =>
            audioUrls[a.id] ? (
              <audio key={a.id} controls src={audioUrls[a.id]} className="h-9 w-full" />
            ) : null,
          )}
        </div>
      )}

      {execucao.transcricao && !execucao.descricao_ia && (
        <p className="mt-2 text-sm italic text-muted-foreground">"{execucao.transcricao}"</p>
      )}
    </div>
  );
}

function OrphanAttachments({ fotos, audios }: { fotos: Foto[]; audios: Audio[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [aurls, setAurls] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const f: [string, string][] = [];
      for (const x of fotos) {
        const { data } = await supabase.storage
          .from("atividade-fotos")
          .createSignedUrl(x.storage_path, 3600);
        if (data?.signedUrl) f.push([x.id, data.signedUrl]);
      }
      const au: [string, string][] = [];
      for (const x of audios) {
        const { data } = await supabase.storage
          .from("atividade-audios")
          .createSignedUrl(x.storage_path, 3600);
        if (data?.signedUrl) au.push([x.id, data.signedUrl]);
      }
      if (!cancelled) {
        setUrls(Object.fromEntries(f));
        setAurls(Object.fromEntries(au));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fotos, audios]);

  return (
    <div className="rounded-xl border bg-background p-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Anexos anteriores
      </p>
      {fotos.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5">
          {fotos.map((f) => (
            <div key={f.id} className="aspect-square overflow-hidden rounded-md bg-muted">
              {urls[f.id] && <img src={urls[f.id]} alt="" className="h-full w-full object-cover" />}
            </div>
          ))}
        </div>
      )}
      {audios.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {audios.map(
            (a) =>
              aurls[a.id] && <audio key={a.id} controls src={aurls[a.id]} className="h-9 w-full" />,
          )}
        </div>
      )}
    </div>
  );
}

function TimelineDot({
  icon,
  label,
  time,
  variant = "default",
}: {
  icon: React.ReactNode;
  label: string;
  time: string;
  variant?: "default" | "success";
}) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
          variant === "success" ? "bg-success/20 text-success" : "bg-primary/15 text-primary"
        }`}
      >
        {icon}
      </div>
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">
          {new Date(time).toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border bg-background px-3 py-2">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="text-sm font-medium">{value}</span>
    </div>
  );
}

function LiveTimer({
  inicio,
  termino,
  horas,
}: {
  inicio: string | null;
  termino: string | null;
  horas: number | null;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (inicio && !termino) {
      const i = setInterval(() => tick((v) => v + 1), 1000);
      return () => clearInterval(i);
    }
  }, [inicio, termino]);
  return <>{formatTempo(inicio, termino, horas)}</>;
}

/* ---------------- Utils ---------------- */

function formatTempo(inicio: string | null, termino: string | null, horas: number | null) {
  if (horas != null && termino) {
    const h = Math.floor(horas);
    const m = Math.round((horas - h) * 60);
    return `${h}h ${m.toString().padStart(2, "0")}min`;
  }
  if (inicio && !termino) {
    const diffSec = Math.max(0, Date.now() - new Date(inicio).getTime()) / 1000;
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = Math.floor(diffSec % 60);
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return "Não iniciado";
}

function formatSec(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function groupBy<T>(arr: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const item of arr) {
    const k = key(item);
    (out[k] ??= []).push(item);
  }
  return out;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
