import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, HardHat, Loader2, ShieldCheck } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { entrarDemo } from "@/lib/demo.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — PredialOS" },
      { name: "description", content: "Acesse sua conta PredialOS." },
      { name: "robots", content: "noindex" },
    ],
  }),
  ssr: false,
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [loading, setLoading] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState<null | "supervisor" | "colaborador">(null);

  async function handleDemo(perfil: "supervisor" | "colaborador") {
    setDemoLoading(perfil);
    try {
      const { tokenHash } = await entrarDemo({ data: { perfil } });
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "magiclink",
      });
      if (error) throw error;
      toast.success(
        perfil === "supervisor"
          ? "Você entrou como Eng. Marina (supervisora)"
          : "Você entrou como Carlos (colaborador)",
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir a demonstração");
      setDemoLoading(null);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/app", replace: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) navigate({ to: "/app", replace: true });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const emailLimpo = email.trim().toLowerCase();
    if (mode === "signup") {
      if (!nome.trim()) {
        toast.error("Informe seu nome.");
        return;
      }
      if (password.length < 8) {
        toast.error("A senha precisa ter pelo menos 8 caracteres.");
        return;
      }
      if (password !== confirmar) {
        toast.error("As senhas não conferem.");
        return;
      }
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailLimpo,
          password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: emailLimpo,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/app`,
            data: { full_name: nome.trim() },
          },
        });
        if (error) throw error;
        // E-mail já cadastrado: o Supabase devolve um usuário "falso" sem
        // identidades (para não revelar quem tem conta).
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          throw new Error("User already registered");
        }
        if (data.session) {
          // Confirmação de e-mail desligada: já entra direto.
          toast.success("Conta criada!");
        } else {
          // Confirmação de e-mail ligada: antes o app dizia "já pode entrar",
          // mas o login falhava até a pessoa clicar no link do e-mail.
          setAviso(
            `Enviamos um link de confirmação para ${emailLimpo}. Abra o e-mail (veja também o spam), clique no link e depois entre com sua senha.`,
          );
          setMode("signin");
          setPassword("");
          setConfirmar("");
        }
      }
    } catch (err: unknown) {
      toast.error(traduzirErro(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="bg-gradient-navy text-navy-foreground px-6 pb-10 pt-14 safe-top">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10 backdrop-blur">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight">PredialOS</h1>
            <p className="text-sm text-white/70">Manutenção predial em campo</p>
          </div>
        </div>
      </div>

      <main className="mx-auto -mt-6 w-full max-w-md flex-1 px-5 pb-10">
        <div className="rounded-2xl border bg-card p-6 shadow-elevated">
          <div className="mb-5 flex rounded-xl bg-muted p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-lg py-2 transition ${
                mode === "signin" ? "bg-card text-foreground shadow-card" : "text-muted-foreground"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 rounded-lg py-2 transition ${
                mode === "signup" ? "bg-card text-foreground shadow-card" : "text-muted-foreground"
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {aviso && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm text-foreground">
                {aviso}
              </div>
            )}
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="nome">Nome completo</Label>
                <Input
                  id="nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  autoComplete="name"
                  className="h-12"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="h-12"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "signup" ? 8 : undefined}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                className="h-12"
              />
              {mode === "signup" && (
                <p className="text-xs text-muted-foreground">
                  Mínimo de 8 caracteres. Evite senhas comuns como 12345678.
                </p>
              )}
            </div>
            {mode === "signup" && (
              <div className="space-y-1.5">
                <Label htmlFor="confirmar">Confirmar senha</Label>
                <Input
                  id="confirmar"
                  type="password"
                  value={confirmar}
                  onChange={(e) => setConfirmar(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="h-12"
                />
              </div>
            )}

            <Button type="submit" disabled={loading} className="h-12 w-full text-base">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "signin" ? "Entrar" : "Criar minha conta"}
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            O primeiro cadastro do sistema recebe acesso Super Administrador.
          </p>
        </div>

        <div className="mt-4 rounded-2xl border bg-card p-6 shadow-card">
          <h2 className="font-display text-base font-semibold">Conhecer o app</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Demonstração com uma construtora fictícia executando serviços em um condomínio. Não
            precisa de senha.
          </p>
          <div className="mt-4 grid gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDemo("supervisor")}
              disabled={demoLoading !== null}
              className="h-12 justify-start text-base"
            >
              {demoLoading === "supervisor" ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <ShieldCheck className="mr-2 h-5 w-5 text-primary" />
              )}
              Entrar como supervisor
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDemo("colaborador")}
              disabled={demoLoading !== null}
              className="h-12 justify-start text-base"
            >
              {demoLoading === "colaborador" ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <HardHat className="mr-2 h-5 w-5 text-primary" />
              )}
              Entrar como colaborador
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Mensagens do Supabase vêm em inglês; traduz as mais comuns. */
function traduzirErro(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed"))
    return "Seu e-mail ainda não foi confirmado. Abra o link que enviamos (veja o spam).";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Este e-mail já tem conta. Use a aba Entrar.";
  if (m.includes("pwned") || m.includes("weak") || m.includes("known to be"))
    return "Essa senha é muito comum ou já vazou em outros sites. Escolha uma senha diferente.";
  if (m.includes("password should be") || m.includes("password must"))
    return "Senha fraca: use pelo menos 8 caracteres, misturando letras e números.";
  if (m.includes("signups not allowed") || m.includes("signup is disabled"))
    return "O cadastro de novas contas está desativado no servidor.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  if (m.includes("invalid") && m.includes("email")) return "E-mail inválido.";
  if (m.includes("failed to fetch") || m.includes("network"))
    return "Sem conexão com o servidor. Verifique a internet.";
  return msg || "Erro ao autenticar.";
}
