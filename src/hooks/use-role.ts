import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "colaborador"
  | "supervisor"
  | "administrador"
  | "super_admin";

const ADMIN_ROLES: AppRole[] = ["supervisor", "administrador", "super_admin"];

export function useMyRoles(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-roles", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId!);
      if (error) throw error;
      return (data ?? []).map((r) => r.role as AppRole);
    },
  });
}

export function isAdminRole(roles: AppRole[] | undefined): boolean {
  return !!roles?.some((r) => ADMIN_ROLES.includes(r));
}
