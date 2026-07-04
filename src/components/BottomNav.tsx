import { Link, useLocation } from "@tanstack/react-router";
import { ListChecks, Plus, User, Building, ShieldCheck } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { useMyRoles, isAdminRole } from "@/hooks/use-role";

type Item = {
  to: string;
  label: string;
  icon: typeof ListChecks;
  match: RegExp;
  primary?: boolean;
};

export function BottomNav() {
  const { pathname } = useLocation();
  const { user } = useSession();
  const roles = useMyRoles(user?.id);
  const isAdmin = isAdminRole(roles.data);

  const items: Item[] = [
    { to: "/app", label: "Atividades", icon: ListChecks, match: /^\/app\/?$/ },
    { to: "/nova-atividade", label: "Nova", icon: Plus, match: /^\/nova-atividade/, primary: true },
    ...(isAdmin
      ? [
          {
            to: "/aprovacoes",
            label: "Aprovações",
            icon: ShieldCheck,
            match: /^\/aprovacoes/,
          } as Item,
        ]
      : [
          { to: "/gestao", label: "Gestão", icon: Building, match: /^\/gestao/ } as Item,
        ]),
    { to: "/perfil", label: "Perfil", icon: User, match: /^\/perfil/ },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur safe-bottom">
      <ul className="mx-auto grid max-w-md grid-cols-4 gap-1 px-2 pt-2">
        {items.map((item) => {
          const active = item.match.test(pathname);
          const Icon = item.icon;
          if (item.primary) {
            return (
              <li key={item.to} className="flex items-center justify-center">
                <Link
                  to={item.to}
                  className="grid h-12 w-12 -translate-y-3 place-items-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-elevated transition active:scale-95"
                  aria-label={item.label}
                >
                  <Icon className="h-6 w-6" />
                </Link>
              </li>
            );
          }
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-medium transition ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "scale-110" : ""} transition`} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
