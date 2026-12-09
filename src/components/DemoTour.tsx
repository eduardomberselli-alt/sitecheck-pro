import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { HardHat, ShieldCheck, X } from "lucide-react";

/**
 * Tutorial em balões para a demonstração. Aparece só para as contas demo,
 * fica acima do menu inferior e guarda o progresso no navegador.
 */

export type DemoPerfil = "supervisor" | "colaborador";

type Passo = {
  texto: string;
  acao?: { label: string; to: "/aprovacoes" | "/nova-atividade" | "/app" | "/gestao" };
};

const PASSOS: Record<DemoPerfil, Passo[]> = {
  supervisor: [
    {
      texto:
        "Olá! Você é a Eng. Marina, supervisora da Construtora Serra Alta. Este é o painel de Gestão da obra no Residencial Vista Bela.",
    },
    {
      texto:
        "Troque o período no topo (Hoje, 7 dias, 30 dias) e toque em qualquer cartão para ver o que foi feito: aprovadas, devolvidas, atrasadas...",
    },
    {
      texto:
        "Na fila de aprovações estão os serviços que a equipe enviou, com fotos e a descrição feita pela IA. Abra um e aprove ou peça ajuste.",
      acao: { label: "Abrir a fila", to: "/aprovacoes" },
    },
    {
      texto:
        "Toque no botão + do menu para criar uma atividade. Ela vai direto para o Carlos, o técnico da equipe.",
      acao: { label: "Criar atividade", to: "/nova-atividade" },
    },
    {
      texto:
        "Para ver o outro lado, toque em “Ver como colaborador” na faixa amarela lá em cima. Bom teste!",
    },
  ],
  colaborador: [
    {
      texto:
        "Olá! Você é o Carlos, técnico de manutenção da equipe. Aqui aparecem os serviços que a supervisora te passou.",
    },
    {
      texto:
        "As abas separam o que está a fazer, em andamento, aguardando aprovação e concluído. Abra uma atividade de “A fazer”.",
      acao: { label: "Ver minhas atividades", to: "/app" },
    },
    {
      texto:
        "Dentro da atividade, toque em “Iniciar serviço”. Depois use “+ Registrar” para tirar fotos e gravar um áudio contando o que fez.",
    },
    {
      texto:
        "A IA transforma o áudio em uma descrição técnica. Revise e toque em “Concluir serviço” para enviar à supervisora.",
    },
    {
      texto:
        "Se ela pedir ajuste, o motivo aparece na atividade. Toque em “Ver como supervisora” na faixa amarela para aprovar o que você enviou.",
    },
  ],
};

const chave = (p: DemoPerfil) => `predialos.tour.${p}`;

/** Chamado ao entrar pela primeira vez na demo: o tutorial começa do início. */
export function reiniciarTutorialDemo() {
  try {
    localStorage.removeItem(chave("supervisor"));
    localStorage.removeItem(chave("colaborador"));
  } catch {
    // sem localStorage: o tutorial apenas não guarda progresso
  }
}

function lerPasso(p: DemoPerfil): number {
  try {
    const v = localStorage.getItem(chave(p));
    if (v === "fim") return -1;
    return v ? Number(v) || 0 : 0;
  } catch {
    return 0;
  }
}

function salvarPasso(p: DemoPerfil, v: number | "fim") {
  try {
    localStorage.setItem(chave(p), String(v));
  } catch {
    // ignora
  }
}

export function DemoTour({ perfil }: { perfil: DemoPerfil }) {
  const [passo, setPasso] = useState<number | null>(null);

  useEffect(() => {
    setPasso(lerPasso(perfil));
    // Botão "Tutorial" da faixa amarela reabre o balão.
    const reabrir = () => {
      salvarPasso(perfil, 0);
      setPasso(0);
    };
    window.addEventListener("predialos:tour", reabrir);
    return () => window.removeEventListener("predialos:tour", reabrir);
  }, [perfil]);

  if (passo === null || passo < 0) return null;
  const passos = PASSOS[perfil];
  const atual = passos[Math.min(passo, passos.length - 1)];
  const ultimo = passo >= passos.length - 1;
  const Icone = perfil === "supervisor" ? ShieldCheck : HardHat;

  const ir = (n: number | "fim") => {
    salvarPasso(perfil, n);
    setPasso(n === "fim" ? -1 : n);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 px-4">
      <div className="pointer-events-auto mx-auto flex max-w-md items-end gap-2">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-elevated">
          <Icone className="h-5 w-5" />
        </div>
        <div className="relative flex-1 rounded-2xl rounded-bl-sm border bg-card p-4 shadow-elevated">
          <button
            type="button"
            onClick={() => ir("fim")}
            className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            aria-label="Fechar tutorial"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="pr-6 text-sm leading-relaxed">{atual.texto}</p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-1">
              {passos.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === passo ? "w-4 bg-primary" : "w-1.5 bg-muted"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              {atual.acao && (
                <Link
                  to={atual.acao.to}
                  onClick={() => ir(passo + 1 >= passos.length ? "fim" : passo + 1)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium"
                >
                  {atual.acao.label}
                </Link>
              )}
              <button
                type="button"
                onClick={() => ir(ultimo ? "fim" : passo + 1)}
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
              >
                {ultimo ? "Entendi" : "Próximo"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
