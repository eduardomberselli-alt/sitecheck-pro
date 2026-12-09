import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Loader2, PlusCircle } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";
import { CATEGORIA_LABEL } from "@/components/StatusBadge";
import { hojeInputDate } from "@/lib/datas";

export const Route = createFileRoute("/_authenticated/nova-atividade")({
  head: () => ({
    meta: [{ title: "Nova atividade — PredialOS" }, { name: "robots", content: "noindex" }],
  }),
  component: NovaAtividade,
});

const CATEGORIAS = Object.keys(CATEGORIA_LABEL);
const PRIORIDADES = ["baixa", "media", "alta", "urgente"] as const;

function NovaAtividade() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const canManage = isAdminRole(roles.data);

  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("corretiva");
  const [prioridade, setPrioridade] = useState<(typeof PRIORIDADES)[number]>("media");
  const [condominioId, setCondominioId] = useState<string>("");
  const [bloco, setBloco] = useState("");
  const [local, setLocal] = useState("");
  const [descricao, setDescricao] = useState("");
  const [showQuickCond, setShowQuickCond] = useState(false);
  const [novoCondNome, setNovoCondNome] = useState("");
  const [responsavelId, setResponsavelId] = useState<string>("");
  const [dataPrevista, setDataPrevista] = useState<string>("");

  // Equipe disponível para receber a atividade. Antes a atividade era sempre
  // atribuída a quem criava, então o supervisor não conseguia passar serviço
  // para um colaborador.
  // Na demonstração, a supervisora só enxerga a equipe fictícia, e a
  // atividade já vem atribuída ao Carlos (o colaborador da demo).
  const isDemo = !!user?.email?.endsWith(".demo@example.com");
  const equipe = useQuery({
    queryKey: ["equipe-nomes", isDemo],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, nome").order("nome");
      if (error) throw error;
      const lista = data ?? [];
      return isDemo ? lista.filter((p) => p.nome?.endsWith("(demo)")) : lista;
    },
  });

  useEffect(() => {
    if (!isDemo || responsavelId || !equipe.data) return;
    const colaborador = equipe.data.find((p) => p.id !== user?.id);
    if (colaborador) setResponsavelId(colaborador.id);
  }, [isDemo, responsavelId, equipe.data, user?.id]);

  const condominios = useQuery({
    queryKey: ["condominios"],
    enabled: canManage,
    queryFn: async () => {
      const { data, error } = await supabase.from("condominios").select("id, nome").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const createCondMut = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("condominios")
        .insert({ nome: novoCondNome })
        .select("id, nome")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast.success("Condomínio criado");
      setCondominioId(data.id);
      setShowQuickCond(false);
      setNovoCondNome("");
      qc.invalidateQueries({ queryKey: ["condominios"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sem sessão");
      const { data, error } = await supabase
        .from("atividades")
        .insert({
          titulo,
          categoria: categoria as never,
          prioridade: prioridade as never,
          condominio_id: condominioId || null,
          bloco: bloco || null,
          local: local || null,
          descricao: descricao || null,
          data_prevista: dataPrevista || null,
          responsavel_id: responsavelId || user.id,
          created_by: user.id,
          status: "pendente",
        })
        .select("id")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["minhas-atividades"] });
      if (responsavelId && responsavelId !== user?.id) {
        const nome = equipe.data?.find((p) => p.id === responsavelId)?.nome;
        toast.success(`Atividade criada e atribuída${nome ? ` a ${nome}` : ""}`, {
          description: isDemo
            ? "Toque em “Ver como colaborador” na faixa amarela para ver o serviço chegar."
            : undefined,
        });
        navigate({ to: "/gestao" });
      } else {
        toast.success("Atividade criada");
        navigate({ to: "/atividade/$id", params: { id: data.id } });
      }
    },
    onError: (e: Error) => toast.error(e.message),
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
      <AppShell title="Nova atividade">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <h2 className="font-display text-lg font-semibold">Sem permissão</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Apenas supervisores e administradores podem criar novas atividades. Peça ao seu gestor
            para atribuir um serviço a você.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Nova atividade" subtitle="Criar e atribuir a um responsável">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMut.mutate();
        }}
        className="space-y-4"
      >
        <div className="rounded-2xl border bg-card p-4 shadow-card space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="titulo">Título *</Label>
            <Input
              id="titulo"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Trocar lâmpada do hall"
              className="h-12"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <Select value={categoria} onValueChange={setCategoria}>
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CATEGORIA_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Prioridade</Label>
              <Select
                value={prioridade}
                onValueChange={(v) => setPrioridade(v as typeof prioridade)}
              >
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="urgente">Urgente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-card space-y-4">
          <div className="space-y-1.5">
            <Label>Condomínio</Label>
            <Select value={condominioId} onValueChange={setCondominioId}>
              <SelectTrigger className="h-12">
                <SelectValue placeholder="Selecionar..." />
              </SelectTrigger>
              <SelectContent>
                {(condominios.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!showQuickCond ? (
              <button
                type="button"
                onClick={() => setShowQuickCond(true)}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Cadastrar novo condomínio
              </button>
            ) : (
              <div className="mt-2 flex gap-2">
                <Input
                  value={novoCondNome}
                  onChange={(e) => setNovoCondNome(e.target.value)}
                  placeholder="Nome do condomínio"
                  className="h-11"
                />
                <Button
                  type="button"
                  onClick={() => createCondMut.mutate()}
                  disabled={!novoCondNome || createCondMut.isPending}
                  className="h-11"
                >
                  {createCondMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar"}
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bloco">Bloco</Label>
              <Input
                id="bloco"
                value={bloco}
                onChange={(e) => setBloco(e.target.value)}
                className="h-12"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="local">Local</Label>
              <Input
                id="local"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder="Ex.: Hall, Garagem"
                className="h-12"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-card space-y-4">
          <div className="space-y-1.5">
            <Label>Responsável</Label>
            <Select value={responsavelId || user?.id || ""} onValueChange={setResponsavelId}>
              <SelectTrigger className="h-12">
                <SelectValue placeholder="Eu mesmo" />
              </SelectTrigger>
              <SelectContent>
                {(equipe.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {(p.nome || "Sem nome") + (p.id === user?.id ? " (eu)" : "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="data_prevista">Data prevista</Label>
            <Input
              id="data_prevista"
              type="date"
              min={hojeInputDate()}
              value={dataPrevista}
              onChange={(e) => setDataPrevista(e.target.value)}
              className="h-12"
            />
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <Label htmlFor="descricao">Descrição inicial</Label>
          <Textarea
            id="descricao"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="O que precisa ser feito?"
            className="mt-1.5 min-h-24 resize-none"
          />
        </div>

        <Button
          type="submit"
          disabled={!titulo || createMut.isPending}
          className="h-12 w-full text-base"
        >
          {createMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Criar atividade
        </Button>
      </form>
    </AppShell>
  );
}
