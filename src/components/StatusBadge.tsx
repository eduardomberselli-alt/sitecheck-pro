import { cn } from "@/lib/utils";

const STATUS: Record<string, { label: string; className: string }> = {
  pendente: { label: "Pendente", className: "bg-muted text-muted-foreground" },
  em_andamento: {
    label: "Em andamento",
    className: "bg-primary/15 text-primary",
  },
  aguardando_aprovacao: {
    label: "Aguardando aprovação",
    className: "bg-warning/20 text-warning-foreground",
  },
  aprovada: { label: "Aprovada", className: "bg-success/15 text-success" },
  concluida: { label: "Concluída", className: "bg-success/15 text-success" },
  devolvida: {
    label: "Devolvida",
    className: "bg-destructive/15 text-destructive",
  },
  necessita_ajustes: {
    label: "Necessita ajustes",
    className: "bg-warning/25 text-warning-foreground",
  },
  rejeitada: {
    label: "Rejeitada",
    className: "bg-destructive text-destructive-foreground",
  },
};

const PRIORIDADE: Record<string, { label: string; className: string }> = {
  baixa: { label: "Baixa", className: "bg-muted text-muted-foreground" },
  media: { label: "Média", className: "bg-accent text-accent-foreground" },
  alta: { label: "Alta", className: "bg-warning/25 text-warning-foreground" },
  urgente: { label: "Urgente", className: "bg-destructive text-destructive-foreground" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.pendente;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide",
        s.className,
      )}
    >
      {s.label}
    </span>
  );
}

export function PrioridadeBadge({ prioridade }: { prioridade: string }) {
  const p = PRIORIDADE[prioridade] ?? PRIORIDADE.media;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        p.className,
      )}
    >
      {p.label}
    </span>
  );
}

export const CATEGORIA_LABEL: Record<string, string> = {
  eletrica: "Elétrica",
  hidraulica: "Hidráulica",
  pintura: "Pintura",
  fachada: "Fachada",
  impermeabilizacao: "Impermeabilização",
  jardinagem: "Jardinagem",
  limpeza: "Limpeza",
  preventiva: "Preventiva",
  corretiva: "Corretiva",
  outra: "Outra",
};
