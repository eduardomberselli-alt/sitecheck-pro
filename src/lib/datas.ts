/**
 * Formata uma data sem horário ("2026-12-10") no padrão brasileiro.
 *
 * `new Date("2026-12-10")` é interpretado como meia-noite em UTC, o que no
 * Brasil (UTC-3) vira 21h do dia ANTERIOR — por isso as datas previstas
 * apareciam um dia antes. Aqui a data é montada no fuso local.
 */
export function formatDataLocal(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR");
}

/** "Hoje" no formato aceito por <input type="date"> (fuso local). */
export function hojeInputDate(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

/** True se a data prevista (sem horário) já passou. */
export function estaAtrasada(iso: string | null | undefined): boolean {
  if (!iso) return false;
  return iso.slice(0, 10) < hojeInputDate();
}
