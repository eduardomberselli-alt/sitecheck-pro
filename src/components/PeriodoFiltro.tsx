import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import { hojeInputDate } from "@/lib/datas";
import { resolverPeriodo, type PeriodoSearch, type PeriodoTipo } from "@/lib/periodo";

const OPCOES: { tipo: PeriodoTipo; label: string }[] = [
  { tipo: "hoje", label: "Hoje" },
  { tipo: "7d", label: "7 dias" },
  { tipo: "30d", label: "30 dias" },
  { tipo: "custom", label: "Datas" },
];

/** Barra Hoje · 7 dias · 30 dias · Datas, controlada pelos parâmetros da URL. */
export function PeriodoFiltro({
  value,
  onChange,
}: {
  value: PeriodoSearch;
  onChange: (v: PeriodoSearch) => void;
}) {
  const atual = resolverPeriodo(value);
  const [de, setDe] = useState(atual.de);
  const [ate, setAte] = useState(atual.ate);

  return (
    <div className="mb-4">
      <div className="grid grid-cols-4 gap-1 rounded-2xl border bg-card p-1 shadow-card">
        {OPCOES.map((o) => {
          const ativo = atual.tipo === o.tipo;
          return (
            <button
              key={o.tipo}
              type="button"
              onClick={() =>
                onChange(o.tipo === "custom" ? { periodo: "custom", de, ate } : { periodo: o.tipo })
              }
              className={`h-10 rounded-xl text-sm font-medium transition ${
                ativo ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>

      {atual.tipo === "custom" && (
        <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-2xl border bg-card p-3 shadow-card">
          <label className="text-xs text-muted-foreground">
            De
            <Input
              type="date"
              value={de}
              max={hojeInputDate()}
              onChange={(e) => setDe(e.target.value)}
              className="mt-1 h-11"
            />
          </label>
          <label className="text-xs text-muted-foreground">
            Até
            <Input
              type="date"
              value={ate}
              max={hojeInputDate()}
              onChange={(e) => setAte(e.target.value)}
              className="mt-1 h-11"
            />
          </label>
          <button
            type="button"
            onClick={() => onChange({ periodo: "custom", de, ate })}
            className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground"
            aria-label="Aplicar datas"
          >
            <CalendarRange className="h-5 w-5" />
          </button>
        </div>
      )}

      <p className="mt-2 text-center text-xs text-muted-foreground">
        Mostrando: <span className="font-medium text-foreground">{atual.label}</span>
      </p>
    </div>
  );
}
