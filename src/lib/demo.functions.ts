import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

/**
 * Modo demonstração.
 *
 * Cria (uma única vez) uma construtora fictícia executando serviços em um
 * condomínio, com um supervisor e três colaboradores fictícios, e atividades
 * em várias etapas do fluxo. Os botões "Entrar como ..." da tela de login
 * usam um link mágico gerado aqui, então ninguém precisa de senha.
 *
 * Tudo que é da demonstração leva "(demo)" no nome e usa e-mails
 * @example.com (domínio reservado, nenhum e-mail é enviado).
 */

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
type Categoria = Database["public"]["Enums"]["atividade_categoria"];
type Prioridade = Database["public"]["Enums"]["atividade_prioridade"];
type Status = Database["public"]["Enums"]["atividade_status"];

const EMPRESA = "Construtora Serra Alta (demo)";
const CONDOMINIO = "Residencial Vista Bela (demo)";

const SUPERVISOR = {
  chave: "supervisor",
  email: "marina.demo@example.com",
  nome: "Eng. Marina Costa (demo)",
};
// Um supervisor e um colaborador só: tudo o que a supervisora cria vai para
// o Carlos, e quem testa vê o ciclo completo trocando de perfil.
const COLABORADORES = [
  { chave: "carlos", email: "carlos.demo@example.com", nome: "Carlos Mendes (demo)" },
] as const;
// Colaboradores fictícios de versões antigas da demo (removidos).
const EMAILS_ANTIGOS = ["juliana.demo@example.com", "rafael.demo@example.com"];
const TODOS = [SUPERVISOR, ...COLABORADORES];
export const DEMO_EMAILS = TODOS.map((u) => u.email);

type Ids = Record<string, string>;

function dia(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}
function horasAtras(h: number): string {
  return new Date(Date.now() - h * 3600_000).toISOString();
}

async function garantirUsuarios(admin: Admin): Promise<Ids> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(error.message);
  const ids: Ids = {};
  for (const u of TODOS) {
    const existente = data.users.find((x) => x.email?.toLowerCase() === u.email);
    if (existente) {
      ids[u.chave] = existente.id;
      continue;
    }
    const { data: criado, error: errCriar } = await admin.auth.admin.createUser({
      email: u.email,
      email_confirm: true,
      password: crypto.randomUUID() + "Aa1!", // ninguém usa: entrada é por link mágico
      user_metadata: { full_name: u.nome, demo: true },
    });
    if (errCriar || !criado.user)
      throw new Error(errCriar?.message ?? "Falha ao criar usuário demo");
    ids[u.chave] = criado.user.id;
  }

  // Papéis fixos: supervisor e colaboradores (sobrescreve o padrão do cadastro).
  const todosIds = Object.values(ids);
  await admin.from("user_roles").delete().in("user_id", todosIds);
  const { error: errPapeis } = await admin
    .from("user_roles")
    .insert([
      { user_id: ids.supervisor, role: "supervisor" },
      ...COLABORADORES.map((c) => ({ user_id: ids[c.chave], role: "colaborador" as const })),
    ]);
  if (errPapeis) throw new Error(errPapeis.message);
  for (const u of TODOS) {
    await admin.from("profiles").update({ nome: u.nome }).eq("id", ids[u.chave]);
  }
  return ids;
}

async function garantirCondominio(admin: Admin): Promise<string> {
  let { data: cliente } = await admin
    .from("clientes")
    .select("id")
    .eq("nome", EMPRESA)
    .maybeSingle();
  if (!cliente) {
    const { data, error } = await admin
      .from("clientes")
      .insert({ nome: EMPRESA, contato: "Eng. Marina Costa", telefone: "(54) 3000-0000" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    cliente = data;
  }
  let { data: cond } = await admin
    .from("condominios")
    .select("id")
    .eq("nome", CONDOMINIO)
    .maybeSingle();
  if (!cond) {
    const { data, error } = await admin
      .from("condominios")
      .insert({
        nome: CONDOMINIO,
        cliente_id: cliente.id,
        endereco: "Rua das Araucárias, 500 – Centro",
        sindico: "Paulo Henrique (demo)",
        numero_blocos: 2,
        observacoes: "Dados fictícios para demonstração do PredialOS.",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    cond = data;
  }
  return cond.id;
}

type Seed = {
  titulo: string;
  descricao: string;
  categoria: Categoria;
  prioridade: Prioridade;
  status: Status;
  bloco: string;
  local: string;
  responsavel: string;
  dataPrevista: number;
  inicio?: number; // horas atrás
  termino?: number; // horas atrás
  execucao?: { transcricao: string; descricao: string };
  observacaoSupervisor?: string;
  aprovacao?: { acao: Database["public"]["Enums"]["aprovacao_acao"]; obs: string };
  devolvidaAntes?: string; // ajuste pedido antes da aprovação final (histórico)
};

/**
 * Histórico de serviços já aprovados nos últimos 30 dias, para os relatórios
 * de 7 e 30 dias e o ranking da equipe mostrarem números logo de cara.
 */
const HISTORICO: Array<
  [
    titulo: string,
    categoria: Categoria,
    responsavel: string,
    diasAtras: number,
    horas: number,
    bloco: string,
    local: string,
  ]
> = [
  [
    "Reparo de interruptor do salão de festas",
    "eletrica",
    "carlos",
    1,
    1.5,
    "A",
    "Salão de festas",
  ],
  ["Pintura da guarita", "pintura", "carlos", 2, 6, "A", "Guarita"],
  ["Troca do registro da área de serviço do 104", "hidraulica", "carlos", 3, 2.5, "B", "Apto 104"],
  ["Limpeza da caixa d'água", "limpeza", "carlos", 5, 5, "B", "Cobertura"],
  ["Revisão das bombas de recalque", "preventiva", "carlos", 6, 3, "B", "Casa de bombas"],
  ["Iluminação de emergência – teste mensal", "preventiva", "carlos", 8, 2, "A", "Escadas"],
  ["Retoque de pintura no hall do Bloco B", "pintura", "carlos", 11, 4, "B", "Hall de entrada"],
  ["Desentupimento da rede de esgoto da garagem", "corretiva", "carlos", 13, 3.5, "B", "Garagem"],
  [
    "Troca de lâmpadas do estacionamento externo",
    "eletrica",
    "carlos",
    16,
    2.5,
    "A",
    "Estacionamento",
  ],
  ["Poda e limpeza do jardim frontal", "jardinagem", "carlos", 19, 4, "A", "Jardim frontal"],
  ["Vedação de janelas do 5º andar", "impermeabilizacao", "carlos", 22, 5, "A", "Fachada norte"],
  ["Manutenção do portão da garagem", "corretiva", "carlos", 25, 3, "B", "Portão da garagem"],
  ["Lavagem da fachada do térreo", "fachada", "carlos", 28, 6, "A", "Fachada"],
];

const ATIVIDADES: Seed[] = [
  {
    titulo: "Trocar luminárias do hall de entrada",
    descricao: "4 luminárias queimadas no hall do Bloco A. Substituir por LED 18W.",
    categoria: "eletrica",
    prioridade: "alta",
    status: "pendente",
    bloco: "A",
    local: "Hall de entrada",
    responsavel: "carlos",
    dataPrevista: 0,
  },
  {
    titulo: "Revisar quadro de distribuição da garagem",
    descricao: "Disjuntor desarmando com frequência. Verificar carga e reapertar conexões.",
    categoria: "preventiva",
    prioridade: "urgente",
    status: "pendente",
    bloco: "B",
    local: "Garagem – subsolo",
    responsavel: "carlos",
    dataPrevista: -1,
  },
  {
    titulo: "Pintura da escada de emergência",
    descricao: "Lixar e pintar paredes e corrimão da escada, do térreo ao 4º pavimento.",
    categoria: "pintura",
    prioridade: "media",
    status: "em_andamento",
    bloco: "A",
    local: "Escada de emergência",
    responsavel: "carlos",
    dataPrevista: 2,
    inicio: 3,
    execucao: {
      transcricao: "Lixei as paredes do térreo e primeiro andar e passei a primeira demão.",
      descricao:
        "Realizado lixamento das paredes do térreo e do 1º pavimento, com aplicação da primeira demão de tinta acrílica. Restam os pavimentos superiores e o corrimão.",
    },
  },
  {
    titulo: "Vazamento na prumada do apartamento 302",
    descricao: "Morador relatou mancha de umidade no teto do banheiro do 202.",
    categoria: "hidraulica",
    prioridade: "alta",
    status: "aguardando_aprovacao",
    bloco: "B",
    local: "Apto 302 – banheiro",
    responsavel: "carlos",
    dataPrevista: -1,
    inicio: 26,
    termino: 22,
    execucao: {
      transcricao:
        "Abri o shaft, achei a conexão do ralo solta, troquei a luva de 40 e fiz teste com água por meia hora sem vazar.",
      descricao:
        "Identificada conexão do ralo desacoplada no shaft do banheiro. Substituída luva PVC 40 mm e realizado teste de estanqueidade por 30 minutos, sem vazamentos. Recomenda-se reparo do forro do apto 202 após secagem.",
    },
  },
  {
    titulo: "Limpeza das calhas e ralos da cobertura",
    descricao: "Manutenção preventiva antes do período de chuvas.",
    categoria: "limpeza",
    prioridade: "media",
    status: "aguardando_aprovacao",
    bloco: "A",
    local: "Cobertura",
    responsavel: "carlos",
    dataPrevista: -2,
    inicio: 30,
    termino: 27,
    execucao: {
      transcricao: "Tirei bastante folha das calhas e desentupi dois ralos.",
      descricao:
        "Executada limpeza completa das calhas da cobertura, com remoção de folhas e sedimentos, e desobstrução de dois ralos pluviais.",
    },
  },
  {
    titulo: "Impermeabilização da floreira do térreo",
    descricao: "Infiltração na garagem abaixo da floreira.",
    categoria: "impermeabilizacao",
    prioridade: "media",
    status: "necessita_ajustes",
    bloco: "B",
    local: "Floreira – fachada",
    responsavel: "carlos",
    dataPrevista: -3,
    inicio: 72,
    termino: 66,
    execucao: {
      transcricao: "Apliquei a manta líquida em duas demãos.",
      descricao: "Aplicada manta líquida acrílica em duas demãos na floreira do térreo.",
    },
    observacaoSupervisor: "Faltou a foto do teste de estanqueidade. Refazer o teste e registrar.",
    aprovacao: {
      acao: "ajustes_solicitados",
      obs: "Faltou a foto do teste de estanqueidade. Refazer o teste e registrar.",
    },
  },
  {
    titulo: "Troca do sensor de presença do corredor do 3º andar",
    descricao: "Sensor não aciona a iluminação.",
    categoria: "corretiva",
    prioridade: "baixa",
    status: "concluida",
    bloco: "A",
    local: "Corredor 3º andar",
    responsavel: "carlos",
    dataPrevista: -5,
    inicio: 120,
    termino: 119,
    execucao: {
      transcricao: "Troquei o sensor e testei, está acendendo normal.",
      descricao:
        "Substituído sensor de presença do corredor do 3º pavimento. Funcionamento testado e normalizado.",
    },
    aprovacao: { acao: "aprovada", obs: "Serviço conferido. Ok." },
  },
];

async function recriarAtividades(admin: Admin, condId: string, ids: Ids) {
  // Apaga as atividades da demo (fotos, áudios, execuções e aprovações saem em cascata).
  await admin.from("atividades").delete().eq("condominio_id", condId);

  // Histórico aprovado dos últimos 30 dias (uma devolução no meio, para o ranking)
  for (const [
    i,
    [titulo, categoria, resp, diasAtras, horas, bloco, local],
  ] of HISTORICO.entries()) {
    const termino = horasAtras(diasAtras * 24 + 3);
    const inicio = horasAtras(diasAtras * 24 + 3 + horas);
    const { data: ativ, error } = await admin
      .from("atividades")
      .insert({
        condominio_id: condId,
        titulo,
        descricao: "Serviço de rotina registrado na demonstração.",
        categoria,
        prioridade: "media",
        status: "concluida",
        bloco,
        local,
        responsavel_id: ids[resp],
        created_by: ids.supervisor,
        data_prevista: dia(-diasAtras),
        horario_inicio: inicio,
        horario_termino: termino,
        created_at: horasAtras(diasAtras * 24 + 30),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await admin.from("atividade_execucoes").insert({
      atividade_id: ativ.id,
      created_by: ids[resp],
      transcricao: `${titulo} feito.`,
      descricao_ia: `${titulo} executado conforme solicitado, com verificação final do funcionamento e limpeza do local.`,
      created_at: termino,
    });
    if (i === 4) {
      await admin.from("atividade_aprovacoes").insert({
        atividade_id: ativ.id,
        aprovador_id: ids.supervisor,
        acao: "ajustes_solicitados",
        observacao: "Enviar foto do painel da bomba ligado.",
        created_at: horasAtras(diasAtras * 24 + 2),
      });
    }
    await admin.from("atividade_aprovacoes").insert({
      atividade_id: ativ.id,
      aprovador_id: ids.supervisor,
      acao: "aprovada",
      observacao: "Ok.",
      created_at: horasAtras(diasAtras * 24 + 1),
    });
  }

  // Um serviço rejeitado (aparece em "Não aprovadas" e no relatório)
  {
    const { data: rej, error } = await admin
      .from("atividades")
      .insert({
        condominio_id: condId,
        titulo: "Instalação de tomada extra na portaria",
        descricao: "Tomada para o novo monitor das câmeras.",
        categoria: "eletrica",
        prioridade: "baixa",
        status: "rejeitada",
        bloco: "A",
        local: "Portaria",
        responsavel_id: ids.carlos,
        created_by: ids.supervisor,
        data_prevista: dia(-4),
        horario_inicio: horasAtras(4 * 24 + 5),
        horario_termino: horasAtras(4 * 24 + 4),
        observacoes_supervisor:
          "Serviço feito fora do padrão: tomada sem aterramento. Será refeito por empresa terceirizada.",
        created_at: horasAtras(6 * 24),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await admin.from("atividade_aprovacoes").insert({
      atividade_id: rej.id,
      aprovador_id: ids.supervisor,
      acao: "rejeitada",
      observacao:
        "Serviço feito fora do padrão: tomada sem aterramento. Será refeito por empresa terceirizada.",
      created_at: horasAtras(4 * 24 + 1),
    });
  }

  for (const s of ATIVIDADES) {
    const { data: ativ, error } = await admin
      .from("atividades")
      .insert({
        condominio_id: condId,
        titulo: s.titulo,
        descricao: s.descricao,
        categoria: s.categoria,
        prioridade: s.prioridade,
        status: s.status,
        bloco: s.bloco,
        local: s.local,
        responsavel_id: ids[s.responsavel],
        created_by: ids.supervisor,
        data_prevista: dia(s.dataPrevista),
        horario_inicio: s.inicio != null ? horasAtras(s.inicio) : null,
        horario_termino: s.termino != null ? horasAtras(s.termino) : null,
        observacoes_supervisor: s.observacaoSupervisor ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    if (s.execucao) {
      await admin.from("atividade_execucoes").insert({
        atividade_id: ativ.id,
        created_by: ids[s.responsavel],
        transcricao: s.execucao.transcricao,
        descricao_ia: s.execucao.descricao,
        created_at: horasAtras((s.termino ?? 1) + 0.5),
      });
    }
    if (s.aprovacao) {
      await admin.from("atividade_aprovacoes").insert({
        atividade_id: ativ.id,
        aprovador_id: ids.supervisor,
        acao: s.aprovacao.acao,
        observacao: s.aprovacao.obs,
        created_at: horasAtras(Math.max(0, (s.termino ?? 1) - 2)),
      });
    }
  }
}

/** Remove os colaboradores fictícios de versões antigas (depois de apagar as atividades). */
async function removerUsuariosAntigos(admin: Admin): Promise<boolean> {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const antigos = (data?.users ?? []).filter((u) =>
    EMAILS_ANTIGOS.includes(u.email?.toLowerCase() ?? ""),
  );
  for (const u of antigos) {
    // Atividades de fora da demo que estejam com eles ficam sem responsável.
    await admin.from("atividades").update({ responsavel_id: null }).eq("responsavel_id", u.id);
    await admin.from("user_roles").delete().eq("user_id", u.id);
    await admin.auth.admin.deleteUser(u.id);
  }
  return antigos.length > 0;
}

/** Impede que a demo vire o "primeiro cadastro" (que recebe Super Admin). */
async function exigirAdminReal(admin: Admin, idsDemo: string[] | null) {
  const { data } = await admin.from("user_roles").select("user_id").eq("role", "super_admin");
  const reais = (data ?? []).filter((r) => !idsDemo?.includes(r.user_id));
  if (reais.length === 0) {
    throw new Error(
      "Crie primeiro a sua conta de administrador (o primeiro cadastro vira Super Admin). Depois use a demonstração.",
    );
  }
}

export const entrarDemo = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ perfil: z.enum(["supervisor", "colaborador"]) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");

    await exigirAdminReal(admin, null);
    const ids = await garantirUsuarios(admin);
    const condId = await garantirCondominio(admin);

    // Recria se não houver dados ou se forem de uma versão antiga da demo
    // (sem o histórico de 30 dias).
    const { data: marcador } = await admin
      .from("atividades")
      .select("id")
      .eq("condominio_id", condId)
      .eq("titulo", HISTORICO[0][0])
      .limit(1);
    const { data: antigos } = await admin
      .from("profiles")
      .select("id")
      .in("nome", ["Juliana Rocha (demo)", "Rafael Souza (demo)"])
      .limit(1);
    if (!marcador?.length || antigos?.length) {
      await recriarAtividades(admin, condId, ids);
      await removerUsuariosAntigos(admin);
    }

    const email = data.perfil === "supervisor" ? SUPERVISOR.email : COLABORADORES[0].email;
    const { data: link, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (error || !link.properties?.hashed_token) {
      throw new Error(error?.message ?? "Falha ao gerar acesso de demonstração");
    }
    return { tokenHash: link.properties.hashed_token };
  });

/** Volta os dados da demo ao estado inicial (só o supervisor demo pode). */
export const restaurarDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await admin.auth.admin.getUserById(context.userId);
    if (u.user?.email?.toLowerCase() !== SUPERVISOR.email) {
      throw new Error("Apenas o supervisor da demonstração pode restaurar os dados.");
    }
    const ids = await garantirUsuarios(admin);
    const condId = await garantirCondominio(admin);
    await recriarAtividades(admin, condId, ids);
    await removerUsuariosAntigos(admin);
    return { ok: true };
  });
