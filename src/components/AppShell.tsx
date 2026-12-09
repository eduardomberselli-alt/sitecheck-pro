import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { useSession } from "@/hooks/use-session";

export function AppShell({
  title,
  action,
  children,
  subtitle,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { user } = useSession();
  const isDemo = !!user?.email?.endsWith(".demo@example.com");
  return (
    <div className="flex min-h-screen flex-col bg-background pb-24">
      {isDemo && (
        <div className="bg-warning/90 px-4 py-1.5 text-center text-xs font-semibold text-warning-foreground">
          Modo demonstração · dados fictícios
        </div>
      )}
      <header className="bg-gradient-navy text-navy-foreground px-5 pb-6 pt-10 safe-top">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 text-sm text-white/70">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-4">{children}</main>
      <BottomNav />
    </div>
  );
}
