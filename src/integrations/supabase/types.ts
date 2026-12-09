export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      atividade_aprovacoes: {
        Row: {
          acao: Database["public"]["Enums"]["aprovacao_acao"]
          aprovador_id: string
          atividade_id: string
          created_at: string
          id: string
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          acao: Database["public"]["Enums"]["aprovacao_acao"]
          aprovador_id: string
          atividade_id: string
          created_at?: string
          id?: string
          observacao?: string | null
        }
        Update: {
          acao?: Database["public"]["Enums"]["aprovacao_acao"]
          aprovador_id?: string
          atividade_id?: string
          created_at?: string
          id?: string
          observacao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "atividade_aprovacoes_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_audios: {
        Row: {
          atividade_id: string
          created_at: string
          created_by: string | null
          duracao_seg: number | null
          execucao_id: string | null
          id: string
          storage_path: string
          transcricao: string | null
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          created_at?: string
          created_by?: string | null
          duracao_seg?: number | null
          execucao_id?: string | null
          id?: string
          storage_path: string
          transcricao?: string | null
        }
        Update: {
          atividade_id?: string
          created_at?: string
          created_by?: string | null
          duracao_seg?: number | null
          execucao_id?: string | null
          id?: string
          storage_path?: string
          transcricao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "atividade_audios_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_audios_execucao_id_fkey"
            columns: ["execucao_id"]
            isOneToOne: false
            referencedRelation: "atividade_execucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_execucoes: {
        Row: {
          atividade_id: string
          created_at: string
          created_by: string | null
          descricao_ia: string | null
          id: string
          observacao: string | null
          transcricao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          created_at?: string
          created_by?: string | null
          descricao_ia?: string | null
          id?: string
          observacao?: string | null
          transcricao?: string | null
          updated_at?: string
        }
        Update: {
          atividade_id?: string
          created_at?: string
          created_by?: string | null
          descricao_ia?: string | null
          id?: string
          observacao?: string | null
          transcricao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividade_execucoes_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
        ]
      }
      atividade_fotos: {
        Row: {
          atividade_id: string
          created_at: string
          created_by: string | null
          execucao_id: string | null
          id: string
          legenda: string | null
          storage_path: string
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          atividade_id: string
          created_at?: string
          created_by?: string | null
          execucao_id?: string | null
          id?: string
          legenda?: string | null
          storage_path: string
          tipo?: string | null
        }
        Update: {
          atividade_id?: string
          created_at?: string
          created_by?: string | null
          execucao_id?: string | null
          id?: string
          legenda?: string | null
          storage_path?: string
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "atividade_fotos_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividade_fotos_execucao_id_fkey"
            columns: ["execucao_id"]
            isOneToOne: false
            referencedRelation: "atividade_execucoes"
            referencedColumns: ["id"]
          },
        ]
      }
      atividades: {
        Row: {
          bloco: string | null
          categoria: Database["public"]["Enums"]["atividade_categoria"]
          condominio_id: string | null
          created_at: string
          created_by: string | null
          data_prevista: string | null
          descricao: string | null
          horario_inicio: string | null
          horario_termino: string | null
          horas_trabalhadas: number | null
          id: string
          local: string | null
          observacoes_supervisor: string | null
          prioridade: Database["public"]["Enums"]["atividade_prioridade"]
          responsavel_id: string | null
          status: Database["public"]["Enums"]["atividade_status"]
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bloco?: string | null
          categoria?: Database["public"]["Enums"]["atividade_categoria"]
          condominio_id?: string | null
          created_at?: string
          created_by?: string | null
          data_prevista?: string | null
          descricao?: string | null
          horario_inicio?: string | null
          horario_termino?: string | null
          horas_trabalhadas?: number | null
          id?: string
          local?: string | null
          observacoes_supervisor?: string | null
          prioridade?: Database["public"]["Enums"]["atividade_prioridade"]
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["atividade_status"]
          titulo: string
          updated_at?: string
        }
        Update: {
          bloco?: string | null
          categoria?: Database["public"]["Enums"]["atividade_categoria"]
          condominio_id?: string | null
          created_at?: string
          created_by?: string | null
          data_prevista?: string | null
          descricao?: string | null
          horario_inicio?: string | null
          horario_termino?: string | null
          horas_trabalhadas?: number | null
          id?: string
          local?: string | null
          observacoes_supervisor?: string | null
          prioridade?: Database["public"]["Enums"]["atividade_prioridade"]
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["atividade_status"]
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividades_condominio_id_fkey"
            columns: ["condominio_id"]
            isOneToOne: false
            referencedRelation: "condominios"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          cnpj: string | null
          contato: string | null
          created_at: string
          email: string | null
          id: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          contato?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cnpj?: string | null
          contato?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      condominios: {
        Row: {
          administradora: string | null
          cliente_id: string | null
          created_at: string
          endereco: string | null
          id: string
          nome: string
          numero_blocos: number | null
          observacoes: string | null
          sindico: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          administradora?: string | null
          cliente_id?: string | null
          created_at?: string
          endereco?: string | null
          id?: string
          nome: string
          numero_blocos?: number | null
          observacoes?: string | null
          sindico?: string | null
          updated_at?: string
        }
        Update: {
          administradora?: string | null
          cliente_id?: string | null
          created_at?: string
          endereco?: string | null
          id?: string
          nome?: string
          numero_blocos?: number | null
          observacoes?: string | null
          sindico?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "condominios_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          id: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          id: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_any_admin_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "colaborador" | "supervisor" | "administrador" | "super_admin"
      aprovacao_acao: "aprovada" | "ajustes_solicitados" | "rejeitada"
      atividade_categoria:
        | "eletrica"
        | "hidraulica"
        | "pintura"
        | "fachada"
        | "impermeabilizacao"
        | "jardinagem"
        | "limpeza"
        | "preventiva"
        | "corretiva"
        | "outra"
      atividade_prioridade: "baixa" | "media" | "alta" | "urgente"
      atividade_status:
        | "pendente"
        | "em_andamento"
        | "aguardando_aprovacao"
        | "aprovada"
        | "devolvida"
        | "concluida"
        | "necessita_ajustes"
        | "rejeitada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["colaborador", "supervisor", "administrador", "super_admin"],
      aprovacao_acao: ["aprovada", "ajustes_solicitados", "rejeitada"],
      atividade_categoria: [
        "eletrica",
        "hidraulica",
        "pintura",
        "fachada",
        "impermeabilizacao",
        "jardinagem",
        "limpeza",
        "preventiva",
        "corretiva",
        "outra",
      ],
      atividade_prioridade: ["baixa", "media", "alta", "urgente"],
      atividade_status: [
        "pendente",
        "em_andamento",
        "aguardando_aprovacao",
        "aprovada",
        "devolvida",
        "concluida",
        "necessita_ajustes",
        "rejeitada",
      ],
    },
  },
} as const
