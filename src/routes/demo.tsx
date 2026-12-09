import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2 } from "lucide-react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { entrarDemo } from "@/lib/demo.functions";
import { reiniciarTutorialDemo } from "@/components/DemoTour";

/**
 * Link direto da demonstração: abrir /demo (ou /r/demo) já entra no app como
 * a supervisora fictícia, sem tela de login. Com ?perfil=colaborador entra
 * como o colaborador fictício (usado pelo botão da faixa amarela).
 */

const EMAIL_POR_PERFIL = {
  supervisor: "marina.demo@example.com",
  colaborador: "carlos.demo@example.com",
} as const;

const searchSchema = z.object({
  perfil: z.enum(["supervisor", "colaborador"]).optional().catch(undefined),
});

export const Route = createFileRoute("/demo")({
  ssr: false,
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Demonstração — PredialOS" },
      {
        name: "description",
        content: "Veja o PredialOS em ação com uma construtora e equipe fictícias.",
      },
    ],
  }),
  component: Demo,
});

function Demo() {
  const { perfil = "supervisor" } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const rodando = useRef(false);

  useEffect(() => {
    if (rodando.current) return;
    rodando.current = true;
    const destino = perfil === "supervisor" ? "/gestao" : "/app";

    (async () => {
      try {
        setErro(null);
        const { data } = await supabase.auth.getSession();
        const emailAtual = data.session?.user.email?.toLowerCase();
        if (emailAtual === EMAIL_POR_PERFIL[perfil]) {
          navigate({ to: destino, replace: true });
          return;
        }
        // Visitante novo (sem sessão): o tutorial começa do início.
        if (!data.session) reiniciarTutorialDemo();
        if (data.session) await supabase.auth.signOut();
        // Troca de perfil: limpa o que o perfil anterior tinha carregado.
        qc.clear();

        const { tokenHash } = await entrarDemo({ data: { perfil } });
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: "magiclink",
        });
        if (error) throw error;
        navigate({ to: destino, replace: true });
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível abrir a demonstração.");
      } finally {
        rodando.current = false;
      }
    })();
  }, [perfil, navigate, tentativa, qc]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-hero px-6 text-center">
      <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-elevated">
        <Building2 className="h-7 w-7" />
      </div>
      <h1 className="font-display text-2xl font-semibold">PredialOS</h1>

      {!erro ? (
        <>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">
            Preparando a demonstração com a Construtora Serra Alta e sua equipe fictícia...
          </p>
          <Loader2 className="mt-6 h-6 w-6 animate-spin text-primary" />
        </>
      ) : (
        <div className="mt-4 max-w-sm rounded-2xl border bg-card p-5 shadow-card">
          <p className="text-sm text-destructive">{erro}</p>
          <button
            onClick={() => setTentativa((n) => n + 1)}
            className="mt-4 h-11 w-full rounded-xl bg-primary text-sm font-medium text-primary-foreground"
          >
            Tentar de novo
          </button>
          <Link to="/auth" className="mt-3 block text-xs text-muted-foreground underline">
            Ir para a tela de entrada
          </Link>
        </div>
      )}
    </div>
  );
}
