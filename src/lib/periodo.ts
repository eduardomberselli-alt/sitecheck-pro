import { z } from "zod";
import { hojeInputDate } from "@/lib/datas";

/** Período dos relatórios: hoje, últimos 7 ou 30 dias, ou datas escolhidas. */
export const periodoSearchSchema = z.object({
  periodo: z.enum(["hoje", "7d", "30d", "custom"]).optional().catch(undefined),
  de: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  ate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
});

export type PeriodoSearch = z.infer<typeof periodoSearchSchema>;
export type PeriodoTipo = NonNullable<PeriodoSearch["periodo"]>;

export type IntervaloResolvido = {
  tipo: PeriodoTipo;
  inicioIso: string; // inclusive
  fimIso: string; // exclusivo
  de: string; // yyyy-mm-dd
  ate: string; // yyyy-mm-dd
  label: string;
};

function inicioDoDiaLocal(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function somarDias(ymd: string, dias: number): string {
  const d = inicioDoDiaLocal(ymd);
  d.setDate(d.getDate() + dias);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function br(ymd: string) {
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

export function resolverPeriodo(s: PeriodoSearch): IntervaloResolvido {
  const hoje = hojeInputDate();
  const tipo: PeriodoTipo = s.periodo ?? "hoje";
  let de = hoje;
  let ate = hoje;
  if (tipo === "7d") de = somarDias(hoje, -6);
  else if (tipo === "30d") de = somarDias(hoje, -29);
  else if (tipo === "custom") {
    de = s.de ?? hoje;
    ate = s.ate ?? de;
    if (ate < de) [de, ate] = [ate, de];
  }
  const label =
    tipo === "hoje"
      ? "hoje"
      : tipo === "7d"
        ? "últimos 7 dias"
        : tipo === "30d"
          ? "últimos 30 dias"
          : de === ate
            ? br(de)
            : `${br(de)} a ${br(ate)}`;
  return {
    tipo,
    de,
    ate,
    inicioIso: inicioDoDiaLocal(de).toISOString(),
    fimIso: inicioDoDiaLocal(somarDias(ate, 1)).toISOString(),
    label,
  };
}

/** Repassa só os parâmetros de período (para links entre telas). */
export function searchDoPeriodo(s: PeriodoSearch): PeriodoSearch {
  return { periodo: s.periodo, de: s.de, ate: s.ate };
}
