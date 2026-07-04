import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  StatusBadge,
  PrioridadeBadge,
  CATEGORIA_LABEL,
} from "@/components/StatusBadge";

export const Route = createFileRoute("/_authenticated/atividade/$id")({
  head: () => ({
    meta: [
      { title: "Atividade — PredialOS" },
      { name: "robots", content: "noindex" },
    ],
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

type Foto = { id: string; storage_path: string; created_at: string };
type Audio = { id: string; storage_path: string; duracao_seg: number | null; created_at: string };

function AtividadeDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [descricao, setDescricao] = useState("");
  const [descDirty, setDescDirty] = useState(false);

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

  const fotos = useQuery({
    queryKey: ["atividade-fotos", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_fotos")
        .select("id, storage_path, created_at")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Foto[];
    },
  });

  const audios = useQuery({
    queryKey: ["atividade-audios", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atividade_audios")
        .select("id, storage_path, duracao_seg, created_at")
        .eq("atividade_id", id)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Audio[];
    },
  });

  useEffect(() => {
    if (atividade.data && !descDirty) {
      setDescricao(atividade.data.descricao ?? "");
    }
  }, [atividade.data, descDirty]);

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

  const finalizarMut = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("atividades")
        .update({
          descricao,
          horario_termino: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Horário de término registrado");
      setDescDirty(false);
      qc.invalidateQueries({ queryKey: ["atividade", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const salvarDescMut = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("atividades")
        .update({ descricao })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Descrição salva");
      setDescDirty(false);
      qc.invalidateQueries({ queryKey: ["atividade", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const enviarAprovMut = useMutation({
    mutationFn: async () => {
      if (descricao !== atividade.data?.descricao) {
        const { error } = await supabase
          .from("atividades")
          .update({
            descricao,
            status: "aguardando_aprovacao",
            horario_termino:
              atividade.data?.horario_termino ?? new Date().toISOString(),
          })
          .eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("atividades")
          .update({
            status: "aguardando_aprovacao",
            horario_termino:
              atividade.data?.horario_termino ?? new Date().toISOString(),
          })
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Enviado para aprovação");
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
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-4">
        {/* Timer card */}
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Tempo de serviço
              </p>
              <p className="mt-1 font-display text-lg font-semibold">
                {formatTempo(a.horario_inicio, a.horario_termino, a.horas_trabalhadas)}
              </p>
              {a.horario_inicio && (
                <p className="text-xs text-muted-foreground">
                  Iniciado {formatDistanceToNow(new Date(a.horario_inicio), { addSuffix: true, locale: ptBR })}
                </p>
              )}
            </div>
          </div>

          {!locked && (
            <div className="mt-4 flex gap-2">
              {!started && (
                <Button
                  onClick={() => iniciarMut.mutate()}
                  disabled={iniciarMut.isPending}
                  className="h-12 flex-1 text-base"
                >
                  {iniciarMut.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="mr-2 h-4 w-4" />
                  )}
                  Iniciar serviço
                </Button>
              )}
              {started && !ended && (
                <Button
                  onClick={() => finalizarMut.mutate()}
                  disabled={finalizarMut.isPending}
                  variant="outline"
                  className="h-12 flex-1 text-base"
                >
                  {finalizarMut.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Pause className="mr-2 h-4 w-4" />
                  )}
                  Registrar término
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Descrição */}
        <section className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Descrição do serviço
            </h2>
            {descDirty && !locked && (
              <button
                onClick={() => salvarDescMut.mutate()}
                disabled={salvarDescMut.isPending}
                className="text-xs font-semibold text-primary"
              >
                Salvar
              </button>
            )}
          </div>
          <Textarea
            value={descricao}
            onChange={(e) => {
              setDescricao(e.target.value);
              setDescDirty(true);
            }}
            disabled={locked}
            placeholder="Descreva o que foi feito, materiais utilizados, dificuldades encontradas..."
            className="min-h-32 resize-none"
          />
        </section>

        {/* Fotos */}
        <FotosSection
          atividadeId={id}
          fotos={fotos.data ?? []}
          disabled={locked}
          onChange={() => qc.invalidateQueries({ queryKey: ["atividade-fotos", id] })}
        />

        {/* Áudios */}
        <AudiosSection
          atividadeId={id}
          audios={audios.data ?? []}
          disabled={locked}
          onChange={() => qc.invalidateQueries({ queryKey: ["atividade-audios", id] })}
        />

        {a.observacoes_supervisor && (
          <section className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-warning-foreground">
              Observações do supervisor
            </h2>
            <p className="mt-2 text-sm text-warning-foreground">
              {a.observacoes_supervisor}
            </p>
          </section>
        )}
      </main>

      {/* Bottom send-for-approval bar */}
      {!locked && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 pt-3">
            <Button
              onClick={() => enviarAprovMut.mutate()}
              disabled={enviarAprovMut.isPending || !started}
              className="h-12 flex-1 text-base"
            >
              {enviarAprovMut.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Enviar para aprovação
            </Button>
          </div>
        </div>
      )}
      {locked && (a.status === "aprovada" || a.status === "concluida") && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-success/10 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 pt-3">
            <CheckCircle2 className="h-5 w-5 text-success" />
            <p className="text-sm font-medium text-success">
              Atividade concluída e registrada no histórico.
            </p>
          </div>
        </div>
      )}
      {locked && a.status === "rejeitada" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-destructive/10 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4 pt-3">
            <p className="text-sm font-medium text-destructive">
              Atividade rejeitada pelo supervisor.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTempo(inicio: string | null, termino: string | null, horas: number | null) {
  if (horas != null && termino) {
    const h = Math.floor(horas);
    const m = Math.round((horas - h) * 60);
    return `${h}h ${m.toString().padStart(2, "0")}min`;
  }
  if (inicio && !termino) {
    const diff = Math.max(0, Date.now() - new Date(inicio).getTime()) / 1000 / 60;
    const h = Math.floor(diff / 60);
    const m = Math.floor(diff % 60);
    return `${h}h ${m.toString().padStart(2, "0")}min (em curso)`;
  }
  return "Não iniciado";
}

/* ---------------- Fotos ---------------- */
function FotosSection({
  atividadeId,
  fotos,
  disabled,
  onChange,
}: {
  atividadeId: string;
  fotos: Foto[];
  disabled: boolean;
  onChange: () => void;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries: [string, string][] = [];
      for (const f of fotos) {
        const { data } = await supabase.storage
          .from("atividade-fotos")
          .createSignedUrl(f.storage_path, 3600);
        if (data?.signedUrl) entries.push([f.id, data.signedUrl]);
      }
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [fotos]);

  async function upload(files: FileList | null) {
    if (!files || !files.length) return;
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop() ?? "jpg";
        const path = `${atividadeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("atividade-fotos")
          .upload(path, file, { upsert: false, contentType: file.type });
        if (upErr) throw upErr;
        const { error: insErr } = await supabase.from("atividade_fotos").insert({
          atividade_id: atividadeId,
          storage_path: path,
          created_by: uid,
        });
        if (insErr) throw insErr;
      }
      toast.success("Foto adicionada");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(f: Foto) {
    await supabase.storage.from("atividade-fotos").remove([f.storage_path]);
    await supabase.from("atividade_fotos").delete().eq("id", f.id);
    onChange();
  }

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Fotos ({fotos.length})
        </h2>
      </div>

      {fotos.length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2">
          {fotos.map((f) => (
            <div key={f.id} className="group relative aspect-square overflow-hidden rounded-xl bg-muted">
              {urls[f.id] ? (
                <img
                  src={urls[f.id]}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              )}
              {!disabled && (
                <button
                  onClick={() => remove(f)}
                  className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100"
                  aria-label="Remover"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!disabled && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            hidden
            onChange={(e) => upload(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="h-12 w-full"
          >
            {uploading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            Adicionar foto
          </Button>
        </>
      )}
    </section>
  );
}

/* ---------------- Áudios ---------------- */
function AudiosSection({
  atividadeId,
  audios,
  disabled,
  onChange,
}: {
  atividadeId: string;
  audios: Audio[];
  disabled: boolean;
  onChange: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const tickRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries: [string, string][] = [];
      for (const a of audios) {
        const { data } = await supabase.storage
          .from("atividade-audios")
          .createSignedUrl(a.storage_path, 3600);
        if (data?.signedUrl) entries.push([a.id, data.signedUrl]);
      }
      if (!cancelled) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [audios]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const duracao = Math.round((Date.now() - startedAtRef.current) / 1000);
        await uploadAudio(blob, duracao);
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
      toast.error("Não foi possível acessar o microfone");
    }
  }

  function stop() {
    recorderRef.current?.stop();
    setRecording(false);
    if (tickRef.current) window.clearInterval(tickRef.current);
  }

  async function uploadAudio(blob: Blob, duracao: number) {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      const path = `${atividadeId}/${Date.now()}.webm`;
      const { error: upErr } = await supabase.storage
        .from("atividade-audios")
        .upload(path, blob, { contentType: "audio/webm", upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("atividade_audios").insert({
        atividade_id: atividadeId,
        storage_path: path,
        duracao_seg: duracao,
        created_by: uid,
      });
      if (insErr) throw insErr;
      toast.success("Áudio gravado");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar áudio");
    }
  }

  async function remove(a: Audio) {
    await supabase.storage.from("atividade-audios").remove([a.storage_path]);
    await supabase.from("atividade_audios").delete().eq("id", a.id);
    onChange();
  }

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-card">
      <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Áudios ({audios.length})
      </h2>

      {audios.length > 0 && (
        <ul className="mb-3 space-y-2">
          {audios.map((a) => (
            <li
              key={a.id}
              className="flex items-center gap-3 rounded-xl border bg-background p-2"
            >
              <div className="min-w-0 flex-1">
                {urls[a.id] ? (
                  <audio controls src={urls[a.id]} className="h-9 w-full" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {a.duracao_seg != null && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {formatSec(a.duracao_seg)}
                  </p>
                )}
              </div>
              {!disabled && (
                <button
                  onClick={() => remove(a)}
                  className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                  aria-label="Remover"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!disabled && (
        <>
          {!recording ? (
            <Button
              type="button"
              variant="outline"
              onClick={start}
              className="h-12 w-full"
            >
              <Mic className="mr-2 h-4 w-4" />
              Gravar áudio
            </Button>
          ) : (
            <Button
              type="button"
              onClick={stop}
              className="h-12 w-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Square className="mr-2 h-4 w-4 fill-current" />
              Parar ({formatSec(elapsed)})
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function formatSec(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
