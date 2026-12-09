import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Gestão de papéis da equipe.
 *
 * A tabela user_roles só permite leitura pelo app (não há política de escrita),
 * então até agora não existia nenhuma forma de promover um colaborador a
 * supervisor: só o primeiro cadastro virava super admin. Esta função roda no
 * servidor, confere se quem pede é administrador/super admin e então grava
 * com a chave de serviço.
 */

const PAPEIS = ["colaborador", "supervisor", "administrador", "super_admin"] as const;
type Papel = (typeof PAPEIS)[number];

const PESO: Record<Papel, number> = {
  colaborador: 0,
  supervisor: 1,
  administrador: 2,
  super_admin: 3,
};

export const definirPapel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), papel: z.enum(PAPEIS) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (data.userId === userId) {
      throw new Error("Você não pode alterar o seu próprio papel.");
    }

    // Papéis de quem está pedindo (lidos com a sessão dele, respeitando RLS).
    const { data: meus, error: errMeus } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (errMeus) throw new Error(errMeus.message);
    const meuPeso = Math.max(-1, ...(meus ?? []).map((r) => PESO[r.role as Papel] ?? -1));

    if (meuPeso < PESO.administrador) {
      throw new Error("Apenas administradores podem alterar papéis da equipe.");
    }
    // Administrador comum não concede papéis do seu nível ou acima.
    if (meuPeso < PESO.super_admin && PESO[data.papel] >= PESO.administrador) {
      throw new Error("Apenas o Super Administrador pode conceder esse papel.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: atuais, error: errAtuais } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.userId);
    if (errAtuais) throw new Error(errAtuais.message);
    const pesoAlvo = Math.max(-1, ...(atuais ?? []).map((r) => PESO[r.role as Papel] ?? -1));
    if (meuPeso < PESO.super_admin && pesoAlvo >= PESO.administrador) {
      throw new Error("Apenas o Super Administrador pode alterar outro administrador.");
    }

    const { error: errDel } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId);
    if (errDel) throw new Error(errDel.message);

    const { error: errIns } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.userId, role: data.papel });
    if (errIns) throw new Error(errIns.message);

    return { ok: true };
  });
