import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY = "https://ai.gateway.lovable.dev/v1";

const TranscribeInput = z
  .object({
    audioBase64: z.string().min(1).optional(),
    mimeType: z.string().default("audio/webm"),
    // Anotação digitada pelo técnico (alternativa ao áudio).
    texto: z.string().max(5000).optional(),
    contexto: z.string().max(500).optional(),
  })
  .refine((v) => !!v.audioBase64 || !!v.texto?.trim(), {
    message: "Envie um áudio ou uma anotação de texto.",
  });

/**
 * Recebe áudio (base64), transcreve com openai/gpt-4o-mini-transcribe
 * e gera uma descrição técnica com google/gemini-3-flash-preview.
 */
export const gerarDescricaoTecnica = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TranscribeInput.parse(input))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY ausente no servidor.");

    // 1) Transcrição (ou texto digitado, se não houver áudio)
    let transcricao = "";
    if (!data.audioBase64) {
      transcricao = (data.texto ?? "").trim();
    } else {
      const bytes = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0));
      const ext =
        data.mimeType.includes("mp4") || data.mimeType.includes("m4a")
          ? "m4a"
          : data.mimeType.includes("mp3") || data.mimeType.includes("mpeg")
            ? "mp3"
            : data.mimeType.includes("wav")
              ? "wav"
              : "webm";

      const form = new FormData();
      form.append("model", "openai/gpt-4o-mini-transcribe");
      form.append("file", new Blob([bytes], { type: data.mimeType }), `audio.${ext}`);

      const trResp = await fetch(`${GATEWAY}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
      if (!trResp.ok) {
        const t = await trResp.text().catch(() => "");
        throw new Error(`Falha na transcrição (${trResp.status}): ${t.slice(0, 200)}`);
      }
      const trJson = (await trResp.json()) as { text?: string };
      transcricao = (trJson.text ?? "").trim();
    }

    if (!transcricao) {
      return { transcricao: "", descricao: "" };
    }

    // 2) Descrição técnica via Gemini
    const sys =
      "Você é um assistente de engenharia predial que transforma anotações faladas por técnicos em campo em descrições técnicas curtas, claras e profissionais para relatórios. " +
      "Regras: 1 ou 2 parágrafos, no máximo ~80 palavras, tom técnico e impessoal (evite 'eu'), corrija erros óbvios de transcrição, não invente informações que não estejam no áudio. Responda apenas com o texto final, sem títulos.";

    const userMsg =
      (data.contexto ? `Contexto da atividade: ${data.contexto}\n\n` : "") +
      `Anotação ${data.audioBase64 ? "falada" : "escrita"} pelo técnico:\n"""${transcricao}"""`;

    const chatResp = await fetch(`${GATEWAY}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: sys },
          { role: "user", content: userMsg },
        ],
      }),
    });

    if (!chatResp.ok) {
      const t = await chatResp.text().catch(() => "");
      // Retorna ao menos a transcrição mesmo se o resumo falhar
      return {
        transcricao,
        descricao: "",
        aviso: `Descrição por IA indisponível (${chatResp.status}): ${t.slice(0, 160)}`,
      };
    }
    const chatJson = (await chatResp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const descricao = (chatJson.choices?.[0]?.message?.content ?? "").trim();

    return { transcricao, descricao };
  });
