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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      _migration_ledger: {
        Row: {
          applied_at: string
          name: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          name: string
        }
        Update: {
          applied_at?: string
          name?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor: string | null
          after: Json | null
          at: string
          before: Json | null
          cagiran_kaynak: string | null
          comment: string | null
          id: string
          row_pk: string | null
          table_name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          cagiran_kaynak?: string | null
          comment?: string | null
          id?: string
          row_pk?: string | null
          table_name: string
          tenant_id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          cagiran_kaynak?: string | null
          comment?: string | null
          id?: string
          row_pk?: string | null
          table_name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      birim_sozlugu: {
        Row: {
          ad_en: string | null
          ad_tr: string
          created_at: string
          id: string
          kod: string
          pasif: boolean
          tam_sayi: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_en?: string | null
          ad_tr: string
          created_at?: string
          id?: string
          kod: string
          pasif?: boolean
          tam_sayi?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          ad_en?: string | null
          ad_tr?: string
          created_at?: string
          id?: string
          kod?: string
          pasif?: boolean
          tam_sayi?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "birim_sozlugu_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brands_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari: {
        Row: {
          aciklama: string | null
          ana_cari_id: string | null
          bayi: boolean
          created_at: string
          e_irsaliye: boolean
          efatura: boolean
          etiket: string | null
          fatura_eposta: string | null
          fatura_etiket: string | null
          fatura_unvan: string | null
          grup: string | null
          id: string
          kanal: string[]
          kisa_ad: string | null
          kod: string
          kullanici_id: string | null
          para: string
          pasif: boolean
          roller: string[]
          sektor: string | null
          senaryo: string
          sorumlu_id: string | null
          tenant_id: string
          teslim: string | null
          tur: string
          unvan: string
          updated_at: string
          uyari: string | null
          vergi_dairesi: string | null
          vergi_no: string | null
          web: string | null
        }
        ComputedFields: never
        Insert: {
          aciklama?: string | null
          ana_cari_id?: string | null
          bayi?: boolean
          created_at?: string
          e_irsaliye?: boolean
          efatura?: boolean
          etiket?: string | null
          fatura_eposta?: string | null
          fatura_etiket?: string | null
          fatura_unvan?: string | null
          grup?: string | null
          id?: string
          kanal?: string[]
          kisa_ad?: string | null
          kod: string
          kullanici_id?: string | null
          para?: string
          pasif?: boolean
          roller?: string[]
          sektor?: string | null
          senaryo?: string
          sorumlu_id?: string | null
          tenant_id: string
          teslim?: string | null
          tur?: string
          unvan: string
          updated_at?: string
          uyari?: string | null
          vergi_dairesi?: string | null
          vergi_no?: string | null
          web?: string | null
        }
        Update: {
          aciklama?: string | null
          ana_cari_id?: string | null
          bayi?: boolean
          created_at?: string
          e_irsaliye?: boolean
          efatura?: boolean
          etiket?: string | null
          fatura_eposta?: string | null
          fatura_etiket?: string | null
          fatura_unvan?: string | null
          grup?: string | null
          id?: string
          kanal?: string[]
          kisa_ad?: string | null
          kod?: string
          kullanici_id?: string | null
          para?: string
          pasif?: boolean
          roller?: string[]
          sektor?: string | null
          senaryo?: string
          sorumlu_id?: string | null
          tenant_id?: string
          teslim?: string | null
          tur?: string
          unvan?: string
          updated_at?: string
          uyari?: string | null
          vergi_dairesi?: string | null
          vergi_no?: string | null
          web?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cari_ana_cari_fk"
            columns: ["tenant_id", "ana_cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_kullanici_fk"
            columns: ["kullanici_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cari_sorumlu_fk"
            columns: ["sorumlu_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cari_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari_adres: {
        Row: {
          ad: string | null
          adres: string | null
          birincil: boolean
          cari_id: string
          created_at: string
          id: string
          il: string | null
          ilce: string | null
          posta_kodu: string | null
          tenant_id: string
          tur: string
          ulke: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad?: string | null
          adres?: string | null
          birincil?: boolean
          cari_id: string
          created_at?: string
          id?: string
          il?: string | null
          ilce?: string | null
          posta_kodu?: string | null
          tenant_id: string
          tur: string
          ulke?: string | null
          updated_at?: string
        }
        Update: {
          ad?: string | null
          adres?: string | null
          birincil?: boolean
          cari_id?: string
          created_at?: string
          id?: string
          il?: string | null
          ilce?: string | null
          posta_kodu?: string | null
          tenant_id?: string
          tur?: string
          ulke?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cari_adres_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_adres_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari_banka: {
        Row: {
          banka: string | null
          birincil: boolean
          cari_id: string
          created_at: string
          iban: string | null
          id: string
          para: string
          sube: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banka?: string | null
          birincil?: boolean
          cari_id: string
          created_at?: string
          iban?: string | null
          id?: string
          para?: string
          sube?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          banka?: string | null
          birincil?: boolean
          cari_id?: string
          created_at?: string
          iban?: string | null
          id?: string
          para?: string
          sube?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cari_banka_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_banka_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari_finans: {
        Row: {
          blokaj: boolean
          blokaj_neden: string | null
          cari_id: string
          created_at: string
          id: string
          muhasebe_kodu: string | null
          odeme: string | null
          risk_limiti: number | null
          tenant_id: string
          tevkifat: string | null
          updated_at: string
          vade_gun: number | null
        }
        ComputedFields: never
        Insert: {
          blokaj?: boolean
          blokaj_neden?: string | null
          cari_id: string
          created_at?: string
          id?: string
          muhasebe_kodu?: string | null
          odeme?: string | null
          risk_limiti?: number | null
          tenant_id: string
          tevkifat?: string | null
          updated_at?: string
          vade_gun?: number | null
        }
        Update: {
          blokaj?: boolean
          blokaj_neden?: string | null
          cari_id?: string
          created_at?: string
          id?: string
          muhasebe_kodu?: string | null
          odeme?: string | null
          risk_limiti?: number | null
          tenant_id?: string
          tevkifat?: string | null
          updated_at?: string
          vade_gun?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cari_finans_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: true
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_finans_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari_teminat: {
        Row: {
          aciklama: string | null
          cari_id: string
          created_at: string
          id: string
          para: string
          tenant_id: string
          tur: string
          tutar: number | null
          updated_at: string
          vade: string | null
        }
        ComputedFields: never
        Insert: {
          aciklama?: string | null
          cari_id: string
          created_at?: string
          id?: string
          para?: string
          tenant_id: string
          tur: string
          tutar?: number | null
          updated_at?: string
          vade?: string | null
        }
        Update: {
          aciklama?: string | null
          cari_id?: string
          created_at?: string
          id?: string
          para?: string
          tenant_id?: string
          tur?: string
          tutar?: number | null
          updated_at?: string
          vade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cari_teminat_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_teminat_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cari_yetkili: {
        Row: {
          ad: string | null
          birincil: boolean
          cari_id: string
          created_at: string
          eposta: string | null
          id: string
          tel: string | null
          tenant_id: string
          unvan: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad?: string | null
          birincil?: boolean
          cari_id: string
          created_at?: string
          eposta?: string | null
          id?: string
          tel?: string | null
          tenant_id: string
          unvan?: string | null
          updated_at?: string
        }
        Update: {
          ad?: string | null
          birincil?: boolean
          cari_id?: string
          created_at?: string
          eposta?: string | null
          id?: string
          tel?: string | null
          tenant_id?: string
          unvan?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cari_yetkili_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "cari_yetkili_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string | null
          id: string
          price_list_id: string | null
          product_id: string
          quantity: number
          tenant_id: string
          unit_price: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          created_at?: string | null
          id?: string
          price_list_id?: string | null
          product_id: string
          quantity?: number
          tenant_id?: string
          unit_price?: number | null
          updated_at?: string | null
        }
        Update: {
          cart_id?: string
          created_at?: string | null
          id?: string
          price_list_id?: string | null
          product_id?: string
          quantity?: number
          tenant_id?: string
          unit_price?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "shopping_carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_price_list_id_fkey"
            columns: ["price_list_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          authority_content: Json | null
          created_at: string
          description: string | null
          display_mode: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_featured: boolean | null
          level: number
          marketing_title: string | null
          menu_label: string | null
          metadata: Json | null
          name: string
          parent_id: string | null
          seo_desc: string | null
          seo_title: string | null
          slug: string
          sort_order: number | null
          tenant_id: string
          translation_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          authority_content?: Json | null
          created_at?: string
          description?: string | null
          display_mode?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_featured?: boolean | null
          level?: number
          marketing_title?: string | null
          menu_label?: string | null
          metadata?: Json | null
          name: string
          parent_id?: string | null
          seo_desc?: string | null
          seo_title?: string | null
          slug: string
          sort_order?: number | null
          tenant_id?: string
          translation_key?: string | null
          updated_at?: string
        }
        Update: {
          authority_content?: Json | null
          created_at?: string
          description?: string | null
          display_mode?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_featured?: boolean | null
          level?: number
          marketing_title?: string | null
          menu_label?: string | null
          metadata?: Json | null
          name?: string
          parent_id?: string | null
          seo_desc?: string | null
          seo_title?: string | null
          slug?: string
          sort_order?: number | null
          tenant_id?: string
          translation_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      category_mapping_rules: {
        Row: {
          brand_filter: string | null
          created_at: string | null
          description: string | null
          exclude_pattern: string | null
          id: string
          name_pattern: string
          priority: number | null
          spec_conditions: Json | null
          target_subcategory_id: string | null
        }
        ComputedFields: never
        Insert: {
          brand_filter?: string | null
          created_at?: string | null
          description?: string | null
          exclude_pattern?: string | null
          id?: string
          name_pattern: string
          priority?: number | null
          spec_conditions?: Json | null
          target_subcategory_id?: string | null
        }
        Update: {
          brand_filter?: string | null
          created_at?: string | null
          description?: string | null
          exclude_pattern?: string | null
          id?: string
          name_pattern?: string
          priority?: number | null
          spec_conditions?: Json | null
          target_subcategory_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "category_mapping_rules_target_subcategory_id_fkey"
            columns: ["target_subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      client_errors: {
        Row: {
          at: string
          env: string | null
          extra: Json | null
          group_id: string | null
          id: string
          level: string
          message: string
          release: string | null
          stack: string | null
          url: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          env?: string | null
          extra?: Json | null
          group_id?: string | null
          id?: string
          level?: string
          message: string
          release?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
        }
        Update: {
          at?: string
          env?: string | null
          extra?: Json | null
          group_id?: string | null
          id?: string
          level?: string
          message?: string
          release?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_errors_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "error_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          application_area: string | null
          city: string | null
          company: string | null
          consent_at: string | null
          created_at: string | null
          department: Database["public"]["Enums"]["contact_department"]
          email: string | null
          id: string
          ip_address: string | null
          kvkk_consent: boolean
          message: string
          name: string
          phone: string | null
          status: Database["public"]["Enums"]["contact_status"]
          subject: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          application_area?: string | null
          city?: string | null
          company?: string | null
          consent_at?: string | null
          created_at?: string | null
          department?: Database["public"]["Enums"]["contact_department"]
          email?: string | null
          id?: string
          ip_address?: string | null
          kvkk_consent?: boolean
          message: string
          name: string
          phone?: string | null
          status?: Database["public"]["Enums"]["contact_status"]
          subject?: string
          tenant_id: string
        }
        Update: {
          application_area?: string | null
          city?: string | null
          company?: string | null
          consent_at?: string | null
          created_at?: string | null
          department?: Database["public"]["Enums"]["contact_department"]
          email?: string | null
          id?: string
          ip_address?: string | null
          kvkk_consent?: boolean
          message?: string
          name?: string
          phone?: string | null
          status?: Database["public"]["Enums"]["contact_status"]
          subject?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          created_at: string | null
          created_by: string | null
          description: string | null
          discount_type: string
          discount_value: number
          id: string
          is_active: boolean | null
          minimum_order_amount: number | null
          tenant_id: string
          updated_at: string | null
          usage_limit: number | null
          used_count: number | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          discount_type: string
          discount_value: number
          id?: string
          is_active?: boolean | null
          minimum_order_amount?: number | null
          tenant_id?: string
          updated_at?: string | null
          usage_limit?: number | null
          used_count?: number | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          id?: string
          is_active?: boolean | null
          minimum_order_amount?: number | null
          tenant_id?: string
          updated_at?: string | null
          usage_limit?: number | null
          used_count?: number | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupons_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      currency_rates: {
        Row: {
          base_ccy: string
          effective_date: string
          fetched_at: string
          id: string
          quote_ccy: string
          rate: number
          source: string
          spread_pct: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          base_ccy?: string
          effective_date: string
          fetched_at?: string
          id?: string
          quote_ccy: string
          rate: number
          source: string
          spread_pct?: number
          tenant_id?: string
        }
        Update: {
          base_ccy?: string
          effective_date?: string
          fetched_at?: string
          id?: string
          quote_ccy?: string
          rate?: number
          source?: string
          spread_pct?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "currency_rates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      data_subject_requests: {
        Row: {
          applicant_email: string
          completed_at: string | null
          created_at: string
          due_at: string
          handled_by: string | null
          id: string
          identity_verified_at: string | null
          outcome: string | null
          received_at: string
          request_type: string
          retained_data_note: string | null
          status: string
          tenant_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          applicant_email: string
          completed_at?: string | null
          created_at?: string
          due_at?: string
          handled_by?: string | null
          id?: string
          identity_verified_at?: string | null
          outcome?: string | null
          received_at?: string
          request_type: string
          retained_data_note?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          applicant_email?: string
          completed_at?: string | null
          created_at?: string
          due_at?: string
          handled_by?: string | null
          id?: string
          identity_verified_at?: string | null
          outcome?: string | null
          received_at?: string
          request_type?: string
          retained_data_note?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_subject_requests_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_subject_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      erp_sayac: {
        Row: {
          created_at: string
          son: number
          tenant_id: string
          tur: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          son?: number
          tenant_id: string
          tur: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          son?: number
          tenant_id?: string
          tur?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_sayac_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      error_groups: {
        Row: {
          assigned_to: string | null
          count: number
          env: string | null
          first_seen: string
          id: string
          last_message: string | null
          last_seen: string
          level: string
          notes: string | null
          release: string | null
          signature: string
          status: string
          url_sample: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          count?: number
          env?: string | null
          first_seen?: string
          id?: string
          last_message?: string | null
          last_seen?: string
          level?: string
          notes?: string | null
          release?: string | null
          signature: string
          status?: string
          url_sample?: string | null
        }
        Update: {
          assigned_to?: string | null
          count?: number
          env?: string | null
          first_seen?: string
          id?: string
          last_message?: string | null
          last_seen?: string
          level?: string
          notes?: string | null
          release?: string | null
          signature?: string
          status?: string
          url_sample?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "error_groups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      firma_ayar: {
        Row: {
          alan: string
          created_at: string
          deger: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alan: string
          created_at?: string
          deger?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          alan?: string
          created_at?: string
          deger?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "firma_ayar_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipts: {
        Row: {
          created_at: string
          document_no: string
          id: string
          note: string | null
          po_id: string
          received_at: string
          received_by: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_no: string
          id?: string
          note?: string | null
          po_id: string
          received_at?: string
          received_by?: string | null
          tenant_id?: string
        }
        Update: {
          created_at?: string
          document_no?: string
          id?: string
          note?: string | null
          po_id?: string
          received_at?: string
          received_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipts_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      iade_numara_sayaclari: {
        Row: {
          son_no: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          son_no?: number
          tenant_id: string
        }
        Update: {
          son_no?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iade_numara_sayaclari_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      icerik_yasal: {
        Row: {
          baslik_en: string | null
          baslik_tr: string
          created_at: string
          durum: string
          govde_en: string | null
          govde_tr: string | null
          id: string
          kaynak: string | null
          kod: string
          surum: string
          tenant_id: string
          updated_at: string
          yururluk: string | null
        }
        ComputedFields: never
        Insert: {
          baslik_en?: string | null
          baslik_tr: string
          created_at?: string
          durum?: string
          govde_en?: string | null
          govde_tr?: string | null
          id?: string
          kaynak?: string | null
          kod: string
          surum: string
          tenant_id: string
          updated_at?: string
          yururluk?: string | null
        }
        Update: {
          baslik_en?: string | null
          baslik_tr?: string
          created_at?: string
          durum?: string
          govde_en?: string | null
          govde_tr?: string | null
          id?: string
          kaynak?: string | null
          kod?: string
          surum?: string
          tenant_id?: string
          updated_at?: string
          yururluk?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "icerik_yasal_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      icerik_yazi: {
        Row: {
          baslik_en: string | null
          baslik_tr: string
          created_at: string
          durum: string
          govde: Json | null
          guncelleme_tarihi: string | null
          id: string
          kart_ozeti_en: string | null
          kart_ozeti_tr: string | null
          kaynak: string | null
          kaynaklar: string[]
          kod: string
          okuma_dk: number | null
          ozet_en: string | null
          ozet_tr: string | null
          raf: string | null
          slug_en: string | null
          slug_tr: string
          sss: Json | null
          tarih_gizli: boolean
          tenant_id: string
          tur: string
          updated_at: string
          vurgu: Json | null
          yayin_tarihi: string | null
        }
        ComputedFields: never
        Insert: {
          baslik_en?: string | null
          baslik_tr: string
          created_at?: string
          durum?: string
          govde?: Json | null
          guncelleme_tarihi?: string | null
          id?: string
          kart_ozeti_en?: string | null
          kart_ozeti_tr?: string | null
          kaynak?: string | null
          kaynaklar?: string[]
          kod: string
          okuma_dk?: number | null
          ozet_en?: string | null
          ozet_tr?: string | null
          raf?: string | null
          slug_en?: string | null
          slug_tr: string
          sss?: Json | null
          tarih_gizli?: boolean
          tenant_id: string
          tur: string
          updated_at?: string
          vurgu?: Json | null
          yayin_tarihi?: string | null
        }
        Update: {
          baslik_en?: string | null
          baslik_tr?: string
          created_at?: string
          durum?: string
          govde?: Json | null
          guncelleme_tarihi?: string | null
          id?: string
          kart_ozeti_en?: string | null
          kart_ozeti_tr?: string | null
          kaynak?: string | null
          kaynaklar?: string[]
          kod?: string
          okuma_dk?: number | null
          ozet_en?: string | null
          ozet_tr?: string | null
          raf?: string | null
          slug_en?: string | null
          slug_tr?: string
          sss?: Json | null
          tarih_gizli?: boolean
          tenant_id?: string
          tur?: string
          updated_at?: string
          vurgu?: Json | null
          yayin_tarihi?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "icerik_yazi_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      icerik_yazi_aile: {
        Row: {
          aile_id: string
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          sira: number
          tenant_id: string
          updated_at: string
          yazi_id: string
        }
        ComputedFields: never
        Insert: {
          aile_id: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
          yazi_id: string
        }
        Update: {
          aile_id?: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
          yazi_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "icerik_yazi_aile_aile_fk"
            columns: ["tenant_id", "aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_aile"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "icerik_yazi_aile_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "icerik_yazi_aile_yazi_fk"
            columns: ["tenant_id", "yazi_id"]
            isOneToOne: false
            referencedRelation: "icerik_yazi"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          batch_id: string | null
          created_at: string
          delta: number
          goods_receipt_id: string | null
          id: string
          order_id: string | null
          original_movement_id: string | null
          product_id: string
          reason: string
          reversed_by_movement_id: string | null
          tenant_id: string
          undo_at: string | null
          undo_by_user_id: string | null
          unit_cost: number | null
          unit_cost_currency: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          delta: number
          goods_receipt_id?: string | null
          id?: string
          order_id?: string | null
          original_movement_id?: string | null
          product_id: string
          reason: string
          reversed_by_movement_id?: string | null
          tenant_id?: string
          undo_at?: string | null
          undo_by_user_id?: string | null
          unit_cost?: number | null
          unit_cost_currency?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          delta?: number
          goods_receipt_id?: string | null
          id?: string
          order_id?: string | null
          original_movement_id?: string | null
          product_id?: string
          reason?: string
          reversed_by_movement_id?: string | null
          tenant_id?: string
          undo_at?: string | null
          undo_by_user_id?: string | null
          unit_cost?: number | null
          unit_cost_currency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_goods_receipt_id_fkey"
            columns: ["goods_receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_settings: {
        Row: {
          alert_email: string | null
          alert_webhook_url: string | null
          default_low_stock_threshold: number | null
          id: boolean
          reservation_timeout_hours: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_email?: string | null
          alert_webhook_url?: string | null
          default_low_stock_threshold?: number | null
          id?: boolean
          reservation_timeout_hours?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          alert_email?: string | null
          alert_webhook_url?: string | null
          default_low_stock_threshold?: number | null
          id?: boolean
          reservation_timeout_hours?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_aile: {
        Row: {
          aciklama_en: string | null
          aciklama_tr: string | null
          ad_en: string | null
          ad_tr: string
          created_at: string
          durum: string
          id: string
          kapak_gorsel_yol: string | null
          kategori_id: string
          kaynak: string | null
          kisa_ad_en: string | null
          kisa_ad_tr: string | null
          kod: string
          marka_id: string | null
          olcu_cizimi: Json | null
          seri_kaydi: Json | null
          seri_kodu: string | null
          sira: number
          slug_en: string | null
          slug_tr: string
          tenant_id: string
          tur_sira: number
          updated_at: string
          ust_aile_id: string | null
        }
        ComputedFields: never
        Insert: {
          aciklama_en?: string | null
          aciklama_tr?: string | null
          ad_en?: string | null
          ad_tr: string
          created_at?: string
          durum?: string
          id?: string
          kapak_gorsel_yol?: string | null
          kategori_id: string
          kaynak?: string | null
          kisa_ad_en?: string | null
          kisa_ad_tr?: string | null
          kod: string
          marka_id?: string | null
          olcu_cizimi?: Json | null
          seri_kaydi?: Json | null
          seri_kodu?: string | null
          sira?: number
          slug_en?: string | null
          slug_tr: string
          tenant_id: string
          tur_sira?: number
          updated_at?: string
          ust_aile_id?: string | null
        }
        Update: {
          aciklama_en?: string | null
          aciklama_tr?: string | null
          ad_en?: string | null
          ad_tr?: string
          created_at?: string
          durum?: string
          id?: string
          kapak_gorsel_yol?: string | null
          kategori_id?: string
          kaynak?: string | null
          kisa_ad_en?: string | null
          kisa_ad_tr?: string | null
          kod?: string
          marka_id?: string | null
          olcu_cizimi?: Json | null
          seri_kaydi?: Json | null
          seri_kodu?: string | null
          sira?: number
          slug_en?: string | null
          slug_tr?: string
          tenant_id?: string
          tur_sira?: number
          updated_at?: string
          ust_aile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "katalog_aile_kategori_fk"
            columns: ["tenant_id", "kategori_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_aile_marka_fk"
            columns: ["tenant_id", "marka_id"]
            isOneToOne: false
            referencedRelation: "katalog_marka"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_aile_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "katalog_aile_ust_aile_fk"
            columns: ["tenant_id", "marka_id", "ust_aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_ust_aile"
            referencedColumns: ["tenant_id", "marka_id", "id"]
          },
        ]
      }
      katalog_aile_uygulama: {
        Row: {
          aile_id: string
          alan_id: string
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aile_id: string
          alan_id: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aile_id?: string
          alan_id?: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_aile_uygulama_aile_fk"
            columns: ["tenant_id", "aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_aile"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_aile_uygulama_alan_fk"
            columns: ["tenant_id", "alan_id"]
            isOneToOne: false
            referencedRelation: "uygulama_alani"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_aile_uygulama_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_fiyat_listesi: {
        Row: {
          aktif: boolean
          created_at: string
          durum: string
          gecerli_bas: string | null
          gecerli_bit: string | null
          id: string
          kaynak: string | null
          kod: string
          para_birimi: string
          segment: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aktif?: boolean
          created_at?: string
          durum?: string
          gecerli_bas?: string | null
          gecerli_bit?: string | null
          id?: string
          kaynak?: string | null
          kod: string
          para_birimi: string
          segment?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aktif?: boolean
          created_at?: string
          durum?: string
          gecerli_bas?: string | null
          gecerli_bit?: string | null
          id?: string
          kaynak?: string | null
          kod?: string
          para_birimi?: string
          segment?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_fiyat_listesi_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_kategori: {
        Row: {
          aciklama_en: string | null
          aciklama_tr: string | null
          ad_en: string | null
          ad_tr: string
          baslik: boolean
          created_at: string
          durum: string
          gorsel_yol: string | null
          id: string
          ikon: string | null
          kademe: number
          kart_kolonlari: string[]
          kaynak: string | null
          kisa_ad_en: string | null
          kisa_ad_tr: string | null
          kod: string
          sira: number
          slug_en: string | null
          slug_tr: string | null
          tenant_id: string
          updated_at: string
          ust_id: string | null
        }
        ComputedFields: never
        Insert: {
          aciklama_en?: string | null
          aciklama_tr?: string | null
          ad_en?: string | null
          ad_tr: string
          baslik?: boolean
          created_at?: string
          durum?: string
          gorsel_yol?: string | null
          id?: string
          ikon?: string | null
          kademe: number
          kart_kolonlari?: string[]
          kaynak?: string | null
          kisa_ad_en?: string | null
          kisa_ad_tr?: string | null
          kod: string
          sira?: number
          slug_en?: string | null
          slug_tr?: string | null
          tenant_id: string
          updated_at?: string
          ust_id?: string | null
        }
        Update: {
          aciklama_en?: string | null
          aciklama_tr?: string | null
          ad_en?: string | null
          ad_tr?: string
          baslik?: boolean
          created_at?: string
          durum?: string
          gorsel_yol?: string | null
          id?: string
          ikon?: string | null
          kademe?: number
          kart_kolonlari?: string[]
          kaynak?: string | null
          kisa_ad_en?: string | null
          kisa_ad_tr?: string | null
          kod?: string
          sira?: number
          slug_en?: string | null
          slug_tr?: string | null
          tenant_id?: string
          updated_at?: string
          ust_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "katalog_kategori_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "katalog_kategori_ust_fk"
            columns: ["tenant_id", "ust_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      katalog_kategori_aile_baglanti: {
        Row: {
          aile_id: string
          created_at: string
          durum: string
          id: string
          kategori_id: string
          kaynak: string | null
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aile_id: string
          created_at?: string
          durum?: string
          id?: string
          kategori_id: string
          kaynak?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aile_id?: string
          created_at?: string
          durum?: string
          id?: string
          kategori_id?: string
          kaynak?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_kategori_aile_baglanti_aile_fk"
            columns: ["tenant_id", "aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_aile"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_kategori_aile_baglanti_kategori_fk"
            columns: ["tenant_id", "kategori_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_kategori_aile_baglanti_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_kategori_baglanti: {
        Row: {
          created_at: string
          durum: string
          ebeveyn_id: string
          id: string
          kategori_id: string
          kaynak: string | null
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          durum?: string
          ebeveyn_id: string
          id?: string
          kategori_id: string
          kaynak?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          durum?: string
          ebeveyn_id?: string
          id?: string
          kategori_id?: string
          kaynak?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_kategori_baglanti_ebeveyn_fk"
            columns: ["tenant_id", "ebeveyn_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_kategori_baglanti_kategori_fk"
            columns: ["tenant_id", "kategori_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_kategori_baglanti_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_kategori_sss: {
        Row: {
          cevap_en: string | null
          cevap_tr: string
          created_at: string
          durum: string
          id: string
          kategori_id: string
          kaynak: string | null
          sira: number
          soru_en: string | null
          soru_tr: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cevap_en?: string | null
          cevap_tr: string
          created_at?: string
          durum?: string
          id?: string
          kategori_id: string
          kaynak?: string | null
          sira?: number
          soru_en?: string | null
          soru_tr: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cevap_en?: string | null
          cevap_tr?: string
          created_at?: string
          durum?: string
          id?: string
          kategori_id?: string
          kaynak?: string | null
          sira?: number
          soru_en?: string | null
          soru_tr?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_kategori_sss_kategori_fk"
            columns: ["tenant_id", "kategori_id"]
            isOneToOne: false
            referencedRelation: "katalog_kategori"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_kategori_sss_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_marka: {
        Row: {
          ad: string
          created_at: string
          durum: string
          foto_yollari: string[]
          grup: string | null
          id: string
          kaynak: string | null
          kod: string
          kurulus_yili: number | null
          logo_yol: string | null
          mensei_en: string | null
          mensei_tr: string | null
          merkez: string | null
          sira: number
          slug: string
          tenant_id: string
          updated_at: string
          web_url: string | null
          yetkili_distributor: boolean
        }
        ComputedFields: never
        Insert: {
          ad: string
          created_at?: string
          durum?: string
          foto_yollari?: string[]
          grup?: string | null
          id?: string
          kaynak?: string | null
          kod: string
          kurulus_yili?: number | null
          logo_yol?: string | null
          mensei_en?: string | null
          mensei_tr?: string | null
          merkez?: string | null
          sira?: number
          slug: string
          tenant_id: string
          updated_at?: string
          web_url?: string | null
          yetkili_distributor?: boolean
        }
        Update: {
          ad?: string
          created_at?: string
          durum?: string
          foto_yollari?: string[]
          grup?: string | null
          id?: string
          kaynak?: string | null
          kod?: string
          kurulus_yili?: number | null
          logo_yol?: string | null
          mensei_en?: string | null
          mensei_tr?: string | null
          merkez?: string | null
          sira?: number
          slug?: string
          tenant_id?: string
          updated_at?: string
          web_url?: string | null
          yetkili_distributor?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "katalog_marka_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model: {
        Row: {
          ad_en: string | null
          ad_tr: string
          aile_id: string
          created_at: string
          durum: string
          ekstra: Json | null
          hiz_profili: Json | null
          hiz_profili_kaynak: Json | null
          id: string
          isi_egrisi: Json | null
          isi_egrisi_kaynak: Json | null
          kaynak: string | null
          kdv_orani: number
          kisa_aciklama_en: string | null
          kisa_aciklama_tr: string | null
          kontrol: string | null
          model_kodu: string | null
          sira: number | null
          sku: string
          slug_en: string | null
          slug_tr: string
          teklif_modu: boolean
          teknik: NonNullable<Json>
          tenant_id: string
          teslim_gun: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_en?: string | null
          ad_tr: string
          aile_id: string
          created_at?: string
          durum?: string
          ekstra?: Json | null
          hiz_profili?: Json | null
          hiz_profili_kaynak?: Json | null
          id?: string
          isi_egrisi?: Json | null
          isi_egrisi_kaynak?: Json | null
          kaynak?: string | null
          kdv_orani?: number
          kisa_aciklama_en?: string | null
          kisa_aciklama_tr?: string | null
          kontrol?: string | null
          model_kodu?: string | null
          sira?: number | null
          sku: string
          slug_en?: string | null
          slug_tr: string
          teklif_modu?: boolean
          teknik?: NonNullable<Json>
          tenant_id: string
          teslim_gun?: number | null
          updated_at?: string
        }
        Update: {
          ad_en?: string | null
          ad_tr?: string
          aile_id?: string
          created_at?: string
          durum?: string
          ekstra?: Json | null
          hiz_profili?: Json | null
          hiz_profili_kaynak?: Json | null
          id?: string
          isi_egrisi?: Json | null
          isi_egrisi_kaynak?: Json | null
          kaynak?: string | null
          kdv_orani?: number
          kisa_aciklama_en?: string | null
          kisa_aciklama_tr?: string | null
          kontrol?: string | null
          model_kodu?: string | null
          sira?: number | null
          sku?: string
          slug_en?: string | null
          slug_tr?: string
          teklif_modu?: boolean
          teknik?: NonNullable<Json>
          tenant_id?: string
          teslim_gun?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_aile_fk"
            columns: ["tenant_id", "aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_aile"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model_fiyat: {
        Row: {
          brut: number | null
          created_at: string
          durum: string
          gecerli_bas: string
          gecerli_bit: string | null
          id: string
          kaynak: string | null
          kdv_orani: number
          liste_id: string
          model_id: string
          net: number
          para_birimi: string
          tenant_id: string
          turetilmis: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brut?: never
          created_at?: string
          durum?: string
          gecerli_bas: string
          gecerli_bit?: string | null
          id?: string
          kaynak?: string | null
          kdv_orani: number
          liste_id: string
          model_id: string
          net: number
          para_birimi: string
          tenant_id: string
          turetilmis?: boolean
          updated_at?: string
        }
        Update: {
          brut?: never
          created_at?: string
          durum?: string
          gecerli_bas?: string
          gecerli_bit?: string | null
          id?: string
          kaynak?: string | null
          kdv_orani?: number
          liste_id?: string
          model_id?: string
          net?: number
          para_birimi?: string
          tenant_id?: string
          turetilmis?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_fiyat_liste_fk"
            columns: ["tenant_id", "liste_id", "para_birimi"]
            isOneToOne: false
            referencedRelation: "katalog_fiyat_listesi"
            referencedColumns: ["tenant_id", "id", "para_birimi"]
          },
          {
            foreignKeyName: "katalog_model_fiyat_model_fk"
            columns: ["tenant_id", "model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_fiyat_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model_gorsel: {
        Row: {
          alt_en: string | null
          alt_tr: string | null
          created_at: string
          durum: string
          foto_turu: string
          id: string
          kaynak: string | null
          model_id: string
          sira: number
          tenant_id: string
          updated_at: string
          yol: string
        }
        ComputedFields: never
        Insert: {
          alt_en?: string | null
          alt_tr?: string | null
          created_at?: string
          durum?: string
          foto_turu: string
          id?: string
          kaynak?: string | null
          model_id: string
          sira?: number
          tenant_id: string
          updated_at?: string
          yol: string
        }
        Update: {
          alt_en?: string | null
          alt_tr?: string | null
          created_at?: string
          durum?: string
          foto_turu?: string
          id?: string
          kaynak?: string | null
          model_id?: string
          sira?: number
          tenant_id?: string
          updated_at?: string
          yol?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_gorsel_model_fk"
            columns: ["tenant_id", "model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_gorsel_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model_iliski: {
        Row: {
          created_at: string
          ekleyen: string | null
          hedef_model_id: string
          id: string
          kaynak_model_id: string
          sira: number
          tenant_id: string
          tur: string
          updated_at: string
          zaman: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ekleyen?: string | null
          hedef_model_id: string
          id?: string
          kaynak_model_id: string
          sira?: number
          tenant_id: string
          tur: string
          updated_at?: string
          zaman?: string
        }
        Update: {
          created_at?: string
          ekleyen?: string | null
          hedef_model_id?: string
          id?: string
          kaynak_model_id?: string
          sira?: number
          tenant_id?: string
          tur?: string
          updated_at?: string
          zaman?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_iliski_hedef_fk"
            columns: ["tenant_id", "hedef_model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_iliski_kaynak_fk"
            columns: ["tenant_id", "kaynak_model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_iliski_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model_kademe: {
        Row: {
          akim_a: number | null
          basinc_pa: number | null
          basinc_turu: string | null
          created_at: string
          debi_m3h: number | null
          devir_dk: number | null
          durum: string
          egri_pq: Json | null
          egri_pw: Json | null
          etiket_en: string | null
          etiket_tr: string | null
          guc_w: number | null
          id: string
          kademe_no: number
          kalite: string | null
          kaynak: NonNullable<Json>
          model_id: string
          ses_lp: Json | null
          ses_lp_dba: number | null
          ses_lp_mesafe_m: number | null
          ses_lp_olcut: string | null
          ses_lw: Json | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          akim_a?: number | null
          basinc_pa?: number | null
          basinc_turu?: string | null
          created_at?: string
          debi_m3h?: number | null
          devir_dk?: number | null
          durum?: string
          egri_pq?: Json | null
          egri_pw?: Json | null
          etiket_en?: string | null
          etiket_tr?: string | null
          guc_w?: number | null
          id?: string
          kademe_no: number
          kalite?: string | null
          kaynak: NonNullable<Json>
          model_id: string
          ses_lp?: Json | null
          ses_lp_dba?: number | null
          ses_lp_mesafe_m?: number | null
          ses_lp_olcut?: string | null
          ses_lw?: Json | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          akim_a?: number | null
          basinc_pa?: number | null
          basinc_turu?: string | null
          created_at?: string
          debi_m3h?: number | null
          devir_dk?: number | null
          durum?: string
          egri_pq?: Json | null
          egri_pw?: Json | null
          etiket_en?: string | null
          etiket_tr?: string | null
          guc_w?: number | null
          id?: string
          kademe_no?: number
          kalite?: string | null
          kaynak?: NonNullable<Json>
          model_id?: string
          ses_lp?: Json | null
          ses_lp_dba?: number | null
          ses_lp_mesafe_m?: number | null
          ses_lp_olcut?: string | null
          ses_lw?: Json | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_kademe_model_fk"
            columns: ["tenant_id", "model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_kademe_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_model_stok: {
        Row: {
          barkod: string | null
          created_at: string
          depo_yeri: string | null
          dusuk_stok_esigi: number | null
          model_id: string
          stok_adedi: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barkod?: string | null
          created_at?: string
          depo_yeri?: string | null
          dusuk_stok_esigi?: number | null
          model_id: string
          stok_adedi?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          barkod?: string | null
          created_at?: string
          depo_yeri?: string | null
          dusuk_stok_esigi?: number | null
          model_id?: string
          stok_adedi?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_model_stok_model_fk"
            columns: ["tenant_id", "model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_model_stok_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_ozellik: {
        Row: {
          anahtar: string
          bicim: string | null
          birim: string | null
          created_at: string
          durum: string
          etiket_en: string | null
          etiket_tr: string
          grup: string
          id: string
          kaynak: string | null
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anahtar: string
          bicim?: string | null
          birim?: string | null
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr: string
          grup: string
          id?: string
          kaynak?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          anahtar?: string
          bicim?: string | null
          birim?: string | null
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr?: string
          grup?: string
          id?: string
          kaynak?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_ozellik_grup_fk"
            columns: ["tenant_id", "grup"]
            isOneToOne: false
            referencedRelation: "katalog_ozellik_grup"
            referencedColumns: ["tenant_id", "kod"]
          },
          {
            foreignKeyName: "katalog_ozellik_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_ozellik_deger: {
        Row: {
          created_at: string
          durum: string
          etiket_en: string | null
          etiket_tr: string
          id: string
          kaynak: string | null
          kod: string
          ozellik_id: string
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr: string
          id?: string
          kaynak?: string | null
          kod: string
          ozellik_id: string
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr?: string
          id?: string
          kaynak?: string | null
          kod?: string
          ozellik_id?: string
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_ozellik_deger_ozellik_fk"
            columns: ["tenant_id", "ozellik_id"]
            isOneToOne: false
            referencedRelation: "katalog_ozellik"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_ozellik_deger_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_ozellik_grup: {
        Row: {
          created_at: string
          durum: string
          etiket_en: string | null
          etiket_tr: string
          id: string
          kaynak: string | null
          kod: string
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr: string
          id?: string
          kaynak?: string | null
          kod: string
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          durum?: string
          etiket_en?: string | null
          etiket_tr?: string
          id?: string
          kaynak?: string | null
          kod?: string
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_ozellik_grup_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      katalog_tazeleme_kuyrugu: {
        Row: {
          deneme: number
          durum: string
          eski_kayit: Json | null
          gonderilen_surum: number | null
          gonderim_zamani: string | null
          id: number
          ilk_zaman: string
          istek_id: number | null
          kayit_id: string
          son_hata: string | null
          son_zaman: string
          sonraki_deneme_zamani: string | null
          surum: number
          tablo: string
          tenant_id: string
          yeni_kayit: Json | null
        }
        ComputedFields: never
        Insert: {
          deneme?: number
          durum?: string
          eski_kayit?: Json | null
          gonderilen_surum?: number | null
          gonderim_zamani?: string | null
          id?: never
          ilk_zaman?: string
          istek_id?: number | null
          kayit_id: string
          son_hata?: string | null
          son_zaman?: string
          sonraki_deneme_zamani?: string | null
          surum?: number
          tablo: string
          tenant_id: string
          yeni_kayit?: Json | null
        }
        Update: {
          deneme?: number
          durum?: string
          eski_kayit?: Json | null
          gonderilen_surum?: number | null
          gonderim_zamani?: string | null
          id?: never
          ilk_zaman?: string
          istek_id?: number | null
          kayit_id?: string
          son_hata?: string | null
          son_zaman?: string
          sonraki_deneme_zamani?: string | null
          surum?: number
          tablo?: string
          tenant_id?: string
          yeni_kayit?: Json | null
        }
        Relationships: []
      }
      katalog_ust_aile: {
        Row: {
          ad: string
          created_at: string
          durum: string
          icerik: Json | null
          id: string
          kaynak: string | null
          kod: string
          marka_id: string
          sira: number
          slug_en: string | null
          slug_tr: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad: string
          created_at?: string
          durum?: string
          icerik?: Json | null
          id?: string
          kaynak?: string | null
          kod: string
          marka_id: string
          sira?: number
          slug_en?: string | null
          slug_tr: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          ad?: string
          created_at?: string
          durum?: string
          icerik?: Json | null
          id?: string
          kaynak?: string | null
          kod?: string
          marka_id?: string
          sira?: number
          slug_en?: string | null
          slug_tr?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "katalog_ust_aile_marka_fk"
            columns: ["tenant_id", "marka_id"]
            isOneToOne: false
            referencedRelation: "katalog_marka"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "katalog_ust_aile_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      kullanici_riza: {
        Row: {
          geri_alindi_at: string | null
          id: number
          kaynak: string
          metin_hash: string | null
          metin_surumu: string | null
          tenant_id: string
          tur: string
          user_id: string
          verildi_at: string | null
        }
        ComputedFields: never
        Insert: {
          geri_alindi_at?: string | null
          id?: never
          kaynak: string
          metin_hash?: string | null
          metin_surumu?: string | null
          tenant_id?: string
          tur: string
          user_id: string
          verildi_at?: string | null
        }
        Update: {
          geri_alindi_at?: string | null
          id?: never
          kaynak?: string
          metin_hash?: string | null
          metin_surumu?: string | null
          tenant_id?: string
          tur?: string
          user_id?: string
          verildi_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kullanici_riza_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      kullanici_rol: {
        Row: {
          created_at: string
          kullanici_id: string
          rol_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kullanici_id: string
          rol_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          kullanici_id?: string
          rol_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kullanici_rol_kullanici_fk"
            columns: ["kullanici_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kullanici_rol_rol_fk"
            columns: ["tenant_id", "rol_id"]
            isOneToOne: false
            referencedRelation: "tenant_roles"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "kullanici_rol_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      kullanici_tercih: {
        Row: {
          anahtar: string
          created_at: string
          deger: NonNullable<Json>
          kullanici_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anahtar: string
          created_at?: string
          deger?: NonNullable<Json>
          kullanici_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          anahtar?: string
          created_at?: string
          deger?: NonNullable<Json>
          kullanici_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kullanici_tercih_kullanici_fk"
            columns: ["kullanici_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kullanici_tercih_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      misafir_sepet: {
        Row: {
          ara_toplam_net_kurus: number
          belirtec_ozeti: string
          created_at: string
          durum: string
          genel_toplam_kurus: number
          govde_ozeti: string
          id: string
          istek_anahtari: string
          istemci_ozeti: string | null
          kalemler: NonNullable<Json>
          kargo_kdv_kurus: number
          kargo_kurus: number
          kdv_kurus: number
          kullanildi_at: string | null
          para_birimi: string
          siparis_id: string | null
          sir_surumu: number
          son_kullanma: string
          tenant_id: string
          teslim_yontemi: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ara_toplam_net_kurus: number
          belirtec_ozeti: string
          created_at?: string
          durum?: string
          genel_toplam_kurus: number
          govde_ozeti: string
          id?: string
          istek_anahtari: string
          istemci_ozeti?: string | null
          kalemler: NonNullable<Json>
          kargo_kdv_kurus?: number
          kargo_kurus?: number
          kdv_kurus: number
          kullanildi_at?: string | null
          para_birimi?: string
          siparis_id?: string | null
          sir_surumu: number
          son_kullanma: string
          tenant_id: string
          teslim_yontemi: string
          updated_at?: string
        }
        Update: {
          ara_toplam_net_kurus?: number
          belirtec_ozeti?: string
          created_at?: string
          durum?: string
          genel_toplam_kurus?: number
          govde_ozeti?: string
          id?: string
          istek_anahtari?: string
          istemci_ozeti?: string | null
          kalemler?: NonNullable<Json>
          kargo_kdv_kurus?: number
          kargo_kurus?: number
          kdv_kurus?: number
          kullanildi_at?: string | null
          para_birimi?: string
          siparis_id?: string | null
          sir_surumu?: number
          son_kullanma?: string
          tenant_id?: string
          teslim_yontemi?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "misafir_sepet_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_attachments: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          file_path: string
          file_size: number | null
          filename: string
          id: string
          is_internal: boolean | null
          mime_type: string | null
          order_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          file_path: string
          file_size?: number | null
          filename: string
          id?: string
          is_internal?: boolean | null
          mime_type?: string | null
          order_id: string
          tenant_id?: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          file_path?: string
          file_size?: number | null
          filename?: string
          id?: string
          is_internal?: boolean | null
          mime_type?: string | null
          order_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_attachments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_attachments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_attachments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_attachments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_attachments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_email_events: {
        Row: {
          created_at: string
          email_to: string
          error: string | null
          id: string
          kind: string | null
          order_id: string
          provider: string
          provider_message_id: string | null
          status: string | null
          subject: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_to: string
          error?: string | null
          id?: string
          kind?: string | null
          order_id: string
          provider?: string
          provider_message_id?: string | null
          status?: string | null
          subject: string
        }
        Update: {
          created_at?: string
          email_to?: string
          error?: string | null
          id?: string
          kind?: string | null
          order_id?: string
          provider?: string
          provider_message_id?: string | null
          status?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_invoices: {
        Row: {
          created_at: string
          id: string
          invoice_date: string
          invoice_no: string
          invoice_type: string | null
          issued_by: string | null
          note: string | null
          order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invoice_date: string
          invoice_no: string
          invoice_type?: string | null
          issued_by?: string | null
          note?: string | null
          order_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_date?: string
          invoice_no?: string
          invoice_type?: string | null
          issued_by?: string | null
          note?: string | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_invoices_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_notes: {
        Row: {
          created_at: string | null
          id: string
          is_internal: boolean | null
          note: string
          order_id: string
          tenant_id: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          note: string
          order_id: string
          tenant_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_internal?: boolean | null
          note?: string
          order_id?: string
          tenant_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_notes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      order_number_counters: {
        Row: {
          gun: string
          son_no: number
        }
        ComputedFields: never
        Insert: {
          gun: string
          son_no?: number
        }
        Update: {
          gun?: string
          son_no?: number
        }
        Relationships: []
      }
      order_refund_events: {
        Row: {
          actor_user_id: string | null
          amount: number
          created_at: string
          id: string
          order_id: string
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          amount: number
          created_at?: string
          id?: string
          order_id: string
          reason?: string | null
          tenant_id?: string
        }
        Update: {
          actor_user_id?: string | null
          amount?: number
          created_at?: string
          id?: string
          order_id?: string
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_refund_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          tier_level: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          tier_level?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          tier_level?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      payment_transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          order_id: string | null
          payment_method: string
          provider_response: Json | null
          status: string
          transaction_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          order_id?: string | null
          payment_method: string
          provider_response?: Json | null
          status: string
          transaction_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          order_id?: string | null
          payment_method?: string
          provider_response?: Json | null
          status?: string
          transaction_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      price_lists: {
        Row: {
          created_at: string | null
          description: string | null
          effective_from: string | null
          effective_to: string | null
          id: string
          is_active: boolean | null
          name: string
          tenant_id: string
          updated_at: string | null
          user_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          effective_from?: string | null
          effective_to?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          tenant_id?: string
          updated_at?: string | null
          user_type?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          effective_from?: string | null
          effective_to?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          tenant_id?: string
          updated_at?: string | null
          user_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_lists_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_policy: {
        Row: {
          brand_id: string | null
          category_id: string | null
          created_at: string
          frozen_at: string
          frozen_by: string | null
          fx_frozen_rate: number | null
          fx_lock: boolean
          id: string
          is_active: boolean
          note: string | null
          priority: number
          product_id: string | null
          scope: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          frozen_at?: string
          frozen_by?: string | null
          fx_frozen_rate?: number | null
          fx_lock?: boolean
          id?: string
          is_active?: boolean
          note?: string | null
          priority?: number
          product_id?: string | null
          scope: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          frozen_at?: string
          frozen_by?: string | null
          fx_frozen_rate?: number | null
          fx_lock?: boolean
          id?: string
          is_active?: boolean
          note?: string | null
          priority?: number
          product_id?: string | null
          scope?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pricing_policy_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_policy_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_policy_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "pricing_policy_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "pricing_policy_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_policy_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_rule: {
        Row: {
          base: string
          brand_id: string | null
          category_id: string | null
          charm_ending: number | null
          created_at: string
          currency: string | null
          fixed_price: number | null
          id: string
          is_exclusive: boolean
          margin_pct: number | null
          max_margin_abs: number | null
          method: string
          min_margin_abs: number | null
          min_quantity: number
          price_book_id: string | null
          price_is_vat_inclusive: boolean
          priority: number
          product_id: string | null
          round_to: number | null
          scope: number
          surcharge: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
          valid_from: string | null
          valid_to: string | null
          vat_rate_pct: number
        }
        ComputedFields: never
        Insert: {
          base?: string
          brand_id?: string | null
          category_id?: string | null
          charm_ending?: number | null
          created_at?: string
          currency?: string | null
          fixed_price?: number | null
          id?: string
          is_exclusive?: boolean
          margin_pct?: number | null
          max_margin_abs?: number | null
          method: string
          min_margin_abs?: number | null
          min_quantity?: number
          price_book_id?: string | null
          price_is_vat_inclusive?: boolean
          priority?: number
          product_id?: string | null
          round_to?: number | null
          scope: number
          surcharge?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
          vat_rate_pct?: number
        }
        Update: {
          base?: string
          brand_id?: string | null
          category_id?: string | null
          charm_ending?: number | null
          created_at?: string
          currency?: string | null
          fixed_price?: number | null
          id?: string
          is_exclusive?: boolean
          margin_pct?: number | null
          max_margin_abs?: number | null
          method?: string
          min_margin_abs?: number | null
          min_quantity?: number
          price_book_id?: string | null
          price_is_vat_inclusive?: boolean
          priority?: number
          product_id?: string | null
          round_to?: number | null
          scope?: number
          surcharge?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string | null
          valid_to?: string | null
          vat_rate_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "pricing_rule_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rule_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rule_price_book_id_fkey"
            columns: ["price_book_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rule_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "pricing_rule_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "pricing_rule_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rule_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_authorities: {
        Row: {
          badge_text: string | null
          content: string
          created_at: string | null
          expert_avatar_url: string | null
          expert_name: string
          expert_title: string | null
          id: string
          product_id: string
          rating: number | null
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          badge_text?: string | null
          content: string
          created_at?: string | null
          expert_avatar_url?: string | null
          expert_name: string
          expert_title?: string | null
          id?: string
          product_id: string
          rating?: number | null
          tenant_id?: string
          updated_at?: string | null
        }
        Update: {
          badge_text?: string | null
          content?: string
          created_at?: string | null
          expert_avatar_url?: string | null
          expert_name?: string
          expert_title?: string | null
          id?: string
          product_id?: string
          rating?: number | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_authorities_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_authorities_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_authorities_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_authorities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_costs: {
        Row: {
          cost_in_base: number | null
          id: string
          last_purchase_cost: number | null
          last_purchase_currency: string | null
          last_purchased_at: string | null
          product_id: string
          purchase_currency: string
          purchase_price: number
          purchase_rate_to_base: number | null
          supplier_name: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_in_base?: number | null
          id?: string
          last_purchase_cost?: number | null
          last_purchase_currency?: string | null
          last_purchased_at?: string | null
          product_id: string
          purchase_currency?: string
          purchase_price?: number
          purchase_rate_to_base?: number | null
          supplier_name?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cost_in_base?: number | null
          id?: string
          last_purchase_cost?: number | null
          last_purchase_currency?: string | null
          last_purchased_at?: string | null
          product_id?: string
          purchase_currency?: string
          purchase_price?: number
          purchase_rate_to_base?: number | null
          supplier_name?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_costs_product_fk"
            columns: ["product_id", "tenant_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      product_families: {
        Row: {
          brand_id: string
          category_id: string | null
          created_at: string
          deleted_at: string | null
          description: NonNullable<Json>
          id: string
          is_description_manual: boolean
          meta_description: Json | null
          meta_title: Json | null
          name: string
          name_i18n: Json | null
          parent_family_id: string | null
          series_code: string | null
          slug: string
          sort_order: number
          subcategory_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: NonNullable<Json>
          id?: string
          is_description_manual?: boolean
          meta_description?: Json | null
          meta_title?: Json | null
          name: string
          name_i18n?: Json | null
          parent_family_id?: string | null
          series_code?: string | null
          slug: string
          sort_order?: number
          subcategory_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: NonNullable<Json>
          id?: string
          is_description_manual?: boolean
          meta_description?: Json | null
          meta_title?: Json | null
          name?: string
          name_i18n?: Json | null
          parent_family_id?: string | null
          series_code?: string | null
          slug?: string
          sort_order?: number
          subcategory_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_families_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_families_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_families_parent_family_id_fkey"
            columns: ["parent_family_id"]
            isOneToOne: false
            referencedRelation: "product_families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_families_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_families_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt: string | null
          created_at: string
          id: string
          path: string
          product_id: string
          sort_order: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          alt?: string | null
          created_at?: string
          id?: string
          path: string
          product_id: string
          sort_order?: number
          tenant_id?: string
        }
        Update: {
          alt?: string | null
          created_at?: string
          id?: string
          path?: string
          product_id?: string
          sort_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_prices: {
        Row: {
          base_price: number
          computed_at: string
          created_at: string | null
          currency: string
          discount_percentage: number | null
          gross_price: number | null
          id: string
          is_active: boolean | null
          is_derived: boolean
          net_price: number | null
          price_list_id: string
          product_id: string
          sale_price: number | null
          tenant_id: string
          updated_at: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          base_price: number
          computed_at?: string
          created_at?: string | null
          currency?: string
          discount_percentage?: number | null
          gross_price?: number | null
          id?: string
          is_active?: boolean | null
          is_derived?: boolean
          net_price?: number | null
          price_list_id: string
          product_id: string
          sale_price?: number | null
          tenant_id?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          base_price?: number
          computed_at?: string
          created_at?: string | null
          currency?: string
          discount_percentage?: number | null
          gross_price?: number | null
          id?: string
          is_active?: boolean | null
          is_derived?: boolean
          net_price?: number | null
          price_list_id?: string
          product_id?: string
          sale_price?: number | null
          tenant_id?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_prices_price_list_id_fkey"
            columns: ["price_list_id"]
            isOneToOne: false
            referencedRelation: "price_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_prices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_search_index: {
        Row: {
          arama_ek: string | null
          arama_kelime: string | null
          product_id: string
          search_body: string
          search_document: unknown
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arama_ek?: string | null
          arama_kelime?: string | null
          product_id: string
          search_body: string
          search_document: unknown
          tenant_id: string
          updated_at?: string
        }
        Update: {
          arama_ek?: string | null
          arama_kelime?: string | null
          product_id?: string
          search_body?: string
          search_document?: unknown
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_search_index_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_search_index_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "product_search_index_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          brand: string
          category_id: string | null
          cost_in_base: number | null
          created_at: string
          deleted_at: string | null
          depth_mm: number | null
          description_i18n: Json | null
          family_id: string | null
          height_mm: number | null
          id: string
          is_featured: boolean
          is_taxable: boolean
          last_purchase_cost: number | null
          last_purchase_currency: string | null
          last_purchased_at: string | null
          low_stock_override: boolean
          low_stock_threshold: number | null
          model_code: string | null
          name: string
          name_i18n: Json | null
          price: number | null
          purchase_currency: string
          purchase_price: number
          purchase_rate_to_base: number | null
          sku: string
          slug: string | null
          status: string
          stock_qty: number | null
          subcategory_id: string | null
          supplier_name: string | null
          tax_rate: number
          technical_specs: Json | null
          tenant_id: string
          updated_at: string
          warehouse_location: string | null
          weight_kg: number | null
          width_mm: number | null
          display_price: number | null
          display_price_tax_included: boolean | null
        }
        ComputedFields: "display_price" | "display_price_tax_included"
        Insert: {
          barcode?: string | null
          brand: string
          category_id?: string | null
          cost_in_base?: number | null
          created_at?: string
          deleted_at?: string | null
          depth_mm?: number | null
          description_i18n?: Json | null
          family_id?: string | null
          height_mm?: number | null
          id?: string
          is_featured?: boolean
          is_taxable?: boolean
          last_purchase_cost?: number | null
          last_purchase_currency?: string | null
          last_purchased_at?: string | null
          low_stock_override?: boolean
          low_stock_threshold?: number | null
          model_code?: string | null
          name: string
          name_i18n?: Json | null
          price?: number | null
          purchase_currency?: string
          purchase_price?: number
          purchase_rate_to_base?: number | null
          sku: string
          slug?: string | null
          status?: string
          stock_qty?: number | null
          subcategory_id?: string | null
          supplier_name?: string | null
          tax_rate?: number
          technical_specs?: Json | null
          tenant_id?: string
          updated_at?: string
          warehouse_location?: string | null
          weight_kg?: number | null
          width_mm?: number | null
        }
        Update: {
          barcode?: string | null
          brand?: string
          category_id?: string | null
          cost_in_base?: number | null
          created_at?: string
          deleted_at?: string | null
          depth_mm?: number | null
          description_i18n?: Json | null
          family_id?: string | null
          height_mm?: number | null
          id?: string
          is_featured?: boolean
          is_taxable?: boolean
          last_purchase_cost?: number | null
          last_purchase_currency?: string | null
          last_purchased_at?: string | null
          low_stock_override?: boolean
          low_stock_threshold?: number | null
          model_code?: string | null
          name?: string
          name_i18n?: Json | null
          price?: number | null
          purchase_currency?: string
          purchase_price?: number
          purchase_rate_to_base?: number | null
          sku?: string
          slug?: string | null
          status?: string
          stock_qty?: number | null
          subcategory_id?: string | null
          supplier_name?: string | null
          tax_rate?: number
          technical_specs?: Json | null
          tenant_id?: string
          updated_at?: string
          warehouse_location?: string | null
          weight_kg?: number | null
          width_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "product_families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      proje: {
        Row: {
          aciklama: string | null
          ad: string
          asama: string
          created_at: string
          durum: string
          id: string
          kapanis: string | null
          kod: string
          sorumlu_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aciklama?: string | null
          ad: string
          asama?: string
          created_at?: string
          durum?: string
          id?: string
          kapanis?: string | null
          kod: string
          sorumlu_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aciklama?: string | null
          ad?: string
          asama?: string
          created_at?: string
          durum?: string
          id?: string
          kapanis?: string | null
          kod?: string
          sorumlu_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proje_sorumlu_fk"
            columns: ["sorumlu_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proje_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      proje_yer: {
        Row: {
          created_at: string
          id: string
          proje_id: string
          tenant_id: string
          updated_at: string
          yer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          proje_id: string
          tenant_id: string
          updated_at?: string
          yer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          proje_id?: string
          tenant_id?: string
          updated_at?: string
          yer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proje_yer_proje_fk"
            columns: ["tenant_id", "proje_id"]
            isOneToOne: false
            referencedRelation: "proje"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "proje_yer_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proje_yer_yer_fk"
            columns: ["tenant_id", "yer_id"]
            isOneToOne: false
            referencedRelation: "yer"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      project_items: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          product_id: string
          project_id: string
          quantity: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          product_id: string
          project_id: string
          quantity?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          product_id?: string
          project_id?: string
          quantity?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "project_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "project_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "user_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string
          currency: string
          id: string
          po_id: string
          product_id: string
          qty_ordered: number
          qty_received: number
          tax_rate: number
          tenant_id: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          id?: string
          po_id: string
          product_id: string
          qty_ordered: number
          qty_received?: number
          tax_rate?: number
          tenant_id?: string
          unit_cost: number
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          po_id?: string
          product_id?: string
          qty_ordered?: number
          qty_received?: number
          tax_rate?: number
          tenant_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          close_note: string | null
          created_at: string
          created_by: string | null
          currency: string
          expected_at: string | null
          id: string
          note: string | null
          status: string
          supplier_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          close_note?: string | null
          created_at?: string
          created_by?: string | null
          currency: string
          expected_at?: string | null
          id?: string
          note?: string | null
          status?: string
          supplier_id: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          close_note?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_at?: string | null
          id?: string
          note?: string | null
          status?: string
          supplier_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_email_events: {
        Row: {
          created_at: string
          email_to: string | null
          error: string | null
          event: string
          id: string
          provider: string
          provider_message_id: string | null
          quote_id: string
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_to?: string | null
          error?: string | null
          event?: string
          id?: string
          provider?: string
          provider_message_id?: string | null
          quote_id: string
          status: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          email_to?: string | null
          error?: string | null
          event?: string
          id?: string
          provider?: string
          provider_message_id?: string | null
          quote_id?: string
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_email_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_number_counters: {
        Row: {
          gun: string
          son_no: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          gun: string
          son_no?: number
          tenant_id: string
        }
        Update: {
          gun?: string
          son_no?: number
          tenant_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          key: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          count?: number
          key: string
        }
        Update: {
          bucket?: string
          count?: number
          key?: string
        }
        Relationships: []
      }
      refund_attempts: {
        Row: {
          actor_user_id: string | null
          amount: number
          created_at: string
          failure_code: string | null
          id: string
          idempotency_key: string
          kind: string
          order_id: string
          psp_reference: string | null
          psp_result: Json | null
          reason: string | null
          settled_at: string | null
          state: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          amount: number
          created_at?: string
          failure_code?: string | null
          id?: string
          idempotency_key: string
          kind: string
          order_id: string
          psp_reference?: string | null
          psp_result?: Json | null
          reason?: string | null
          settled_at?: string | null
          state?: string
          tenant_id?: string
        }
        Update: {
          actor_user_id?: string | null
          amount?: number
          created_at?: string
          failure_code?: string | null
          id?: string
          idempotency_key?: string
          kind?: string
          order_id?: string
          psp_reference?: string | null
          psp_result?: Json | null
          reason?: string | null
          settled_at?: string | null
          state?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "refund_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      returns_webhook_events: {
        Row: {
          body_hash: string
          carrier: string | null
          event_id: string
          id: number
          order_id: string | null
          processed_at: string | null
          received_at: string
          return_id: string | null
          status_mapped: string | null
          status_raw: string | null
          tenant_id: string
          tracking_number: string | null
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          carrier?: string | null
          event_id: string
          id?: number
          order_id?: string | null
          processed_at?: string | null
          received_at?: string
          return_id?: string | null
          status_mapped?: string | null
          status_raw?: string | null
          tenant_id?: string
          tracking_number?: string | null
        }
        Update: {
          body_hash?: string
          carrier?: string | null
          event_id?: string
          id?: number
          order_id?: string | null
          processed_at?: string | null
          received_at?: string
          return_id?: string | null
          status_mapped?: string | null
          status_raw?: string | null
          tenant_id?: string
          tracking_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "returns_webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          alan: string
          created_at: string
          d: boolean
          e: boolean
          g: boolean
          rol_id: string
          rol_sistem: boolean
          s: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alan: string
          created_at?: string
          d?: boolean
          e?: boolean
          g?: boolean
          rol_id: string
          rol_sistem?: boolean
          s?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          alan?: string
          created_at?: string
          d?: boolean
          e?: boolean
          g?: boolean
          rol_id?: string
          rol_sistem?: boolean
          s?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_rol_fk"
            columns: ["tenant_id", "rol_id", "rol_sistem"]
            isOneToOne: false
            referencedRelation: "tenant_roles"
            referencedColumns: ["tenant_id", "id", "sistem"]
          },
          {
            foreignKeyName: "role_permissions_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      satis_talep: {
        Row: {
          ad: string
          bildirim_durumu: string
          created_at: string
          donus_kanallari: string[]
          durum: string
          ek_not: string | null
          eposta: string | null
          firma: string | null
          id: string
          ihtiyac: string | null
          il: string | null
          kaynak: string
          kullanici_id: string | null
          kvkk_aydinlatma_surumu: string
          kvkk_onay_zamani: string
          montaj: string | null
          muadil: string | null
          pazarlama_izni: boolean
          pazarlama_izni_at: string | null
          pazarlama_izni_dil: string | null
          pazarlama_izni_geri_alindi_at: string | null
          pazarlama_izni_metin_surumu: string | null
          proje_adi: string | null
          proje_durumu: string | null
          red_nedeni: string | null
          rol: string | null
          saklama_bitis: string
          sektorler: string[]
          siklik: string | null
          teknik: Json | null
          telefon: string | null
          tenant_id: string
          tur: string
          urunler: NonNullable<Json>
          yol: string | null
          zaman: string | null
        }
        ComputedFields: never
        Insert: {
          ad: string
          bildirim_durumu?: string
          created_at?: string
          donus_kanallari?: string[]
          durum?: string
          ek_not?: string | null
          eposta?: string | null
          firma?: string | null
          id?: string
          ihtiyac?: string | null
          il?: string | null
          kaynak?: string
          kullanici_id?: string | null
          kvkk_aydinlatma_surumu: string
          kvkk_onay_zamani: string
          montaj?: string | null
          muadil?: string | null
          pazarlama_izni?: boolean
          pazarlama_izni_at?: string | null
          pazarlama_izni_dil?: string | null
          pazarlama_izni_geri_alindi_at?: string | null
          pazarlama_izni_metin_surumu?: string | null
          proje_adi?: string | null
          proje_durumu?: string | null
          red_nedeni?: string | null
          rol?: string | null
          saklama_bitis: string
          sektorler?: string[]
          siklik?: string | null
          teknik?: Json | null
          telefon?: string | null
          tenant_id: string
          tur?: string
          urunler?: NonNullable<Json>
          yol?: string | null
          zaman?: string | null
        }
        Update: {
          ad?: string
          bildirim_durumu?: string
          created_at?: string
          donus_kanallari?: string[]
          durum?: string
          ek_not?: string | null
          eposta?: string | null
          firma?: string | null
          id?: string
          ihtiyac?: string | null
          il?: string | null
          kaynak?: string
          kullanici_id?: string | null
          kvkk_aydinlatma_surumu?: string
          kvkk_onay_zamani?: string
          montaj?: string | null
          muadil?: string | null
          pazarlama_izni?: boolean
          pazarlama_izni_at?: string | null
          pazarlama_izni_dil?: string | null
          pazarlama_izni_geri_alindi_at?: string | null
          pazarlama_izni_metin_surumu?: string | null
          proje_adi?: string | null
          proje_durumu?: string | null
          red_nedeni?: string | null
          rol?: string | null
          saklama_bitis?: string
          sektorler?: string[]
          siklik?: string | null
          teknik?: Json | null
          telefon?: string | null
          tenant_id?: string
          tur?: string
          urunler?: NonNullable<Json>
          yol?: string | null
          zaman?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "satis_talep_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      satis_talep_imha_gunlugu: {
        Row: {
          id: string
          kalan: number
          kosum_id: string
          kosum_zamani: string
          parti_sayisi: number
          silinen: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kalan?: number
          kosum_id: string
          kosum_zamani?: string
          parti_sayisi?: number
          silinen?: number
          tenant_id: string
        }
        Update: {
          id?: string
          kalan?: number
          kosum_id?: string
          kosum_zamani?: string
          parti_sayisi?: number
          silinen?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "satis_talep_imha_gunlugu_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      satis_talep_silme_gunlugu: {
        Row: {
          basvuru_id: string | null
          eslesme_turu: string
          id: string
          silinen: number
          tenant_id: string
          yapan: string | null
          zaman: string
        }
        ComputedFields: never
        Insert: {
          basvuru_id?: string | null
          eslesme_turu: string
          id?: string
          silinen?: number
          tenant_id: string
          yapan?: string | null
          zaman?: string
        }
        Update: {
          basvuru_id?: string | null
          eslesme_turu?: string
          id?: string
          silinen?: number
          tenant_id?: string
          yapan?: string | null
          zaman?: string
        }
        Relationships: [
          {
            foreignKeyName: "satis_talep_silme_gunlugu_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      search_reindex_queue: {
        Row: {
          eklenme: string
          id: number
          kapsam: string
          ref_id: string
        }
        ComputedFields: never
        Insert: {
          eklenme?: string
          id?: number
          kapsam: string
          ref_id: string
        }
        Update: {
          eklenme?: string
          id?: number
          kapsam?: string
          ref_id?: string
        }
        Relationships: []
      }
      shipping_email_events: {
        Row: {
          carrier: string | null
          created_at: string
          email_to: string
          id: string
          order_id: string
          provider: string
          provider_message_id: string | null
          subject: string
          tenant_id: string
          tracking_number: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          created_at?: string
          email_to: string
          id?: string
          order_id: string
          provider?: string
          provider_message_id?: string | null
          subject: string
          tenant_id?: string
          tracking_number?: string | null
        }
        Update: {
          carrier?: string | null
          created_at?: string
          email_to?: string
          id?: string
          order_id?: string
          provider?: string
          provider_message_id?: string | null
          subject?: string
          tenant_id?: string
          tracking_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shipping_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "shipping_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipping_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipping_email_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipping_email_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_idempotency: {
        Row: {
          created_at: string
          key: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          scope?: string
        }
        Update: {
          created_at?: string
          key?: string
          scope?: string
        }
        Relationships: []
      }
      shipping_webhook_events: {
        Row: {
          body_hash: string
          carrier: string | null
          event_id: string
          id: number
          order_id: string | null
          order_number: string | null
          processed_at: string | null
          received_at: string
          status_mapped: string | null
          status_raw: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          carrier?: string | null
          event_id: string
          id?: number
          order_id?: string | null
          order_number?: string | null
          processed_at?: string | null
          received_at?: string
          status_mapped?: string | null
          status_raw?: string | null
          tenant_id?: string
        }
        Update: {
          body_hash?: string
          carrier?: string | null
          event_id?: string
          id?: number
          order_id?: string | null
          order_number?: string | null
          processed_at?: string | null
          received_at?: string
          status_mapped?: string | null
          status_raw?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_carts: {
        Row: {
          created_at: string | null
          id: string
          tenant_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          tenant_id?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          tenant_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_carts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_carts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          description: string | null
          id: string
          key: string
          updated_at: string | null
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          contact_name: string | null
          created_at: string
          created_by: string | null
          currency: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          note: string | null
          phone: string | null
          tax_no: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          note?: string | null
          phone?: string | null
          tax_no?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          note?: string | null
          phone?: string | null
          tax_no?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      teklif_kabul_belirteci: {
        Row: {
          belirtec_ozeti: string
          gonderim_sayisi: number
          id: string
          iptal_at: string | null
          iptal_neden: string | null
          olusturuldu: string
          quote_id: string
          revision_no: number
          son_gonderim: string | null
          son_kullanma: string
          tenant_id: string
          yanlis_deneme: number
          yenileme_sayisi: number
        }
        ComputedFields: never
        Insert: {
          belirtec_ozeti: string
          gonderim_sayisi?: number
          id?: string
          iptal_at?: string | null
          iptal_neden?: string | null
          olusturuldu?: string
          quote_id: string
          revision_no: number
          son_gonderim?: string | null
          son_kullanma: string
          tenant_id: string
          yanlis_deneme?: number
          yenileme_sayisi?: number
        }
        Update: {
          belirtec_ozeti?: string
          gonderim_sayisi?: number
          id?: string
          iptal_at?: string | null
          iptal_neden?: string | null
          olusturuldu?: string
          quote_id?: string
          revision_no?: number
          son_gonderim?: string | null
          son_kullanma?: string
          tenant_id?: string
          yanlis_deneme?: number
          yenileme_sayisi?: number
        }
        Relationships: [
          {
            foreignKeyName: "teklif_kabul_belirteci_teklif_fk"
            columns: ["tenant_id", "quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      teklif_kabul_kaniti: {
        Row: {
          ad: string | null
          belirtec_id: string
          beyan_ozeti: string | null
          beyan_surumu: string | null
          buyer_kind: string | null
          eylem: string
          gonderilen_adres: string | null
          id: string
          istek_ip: unknown
          kalem_ozeti: string
          kod_kanali: string
          kod_ozeti: string
          maske_at: string | null
          metin: string | null
          onaylar: Json | null
          para_birimi: string
          quote_id: string
          revision_no: number
          sunucu_damgasi: string
          tenant_id: string
          teyit_gerekli: boolean
          toplam_kdv_haric: number
          unvan: string | null
        }
        ComputedFields: never
        Insert: {
          ad?: string | null
          belirtec_id: string
          beyan_ozeti?: string | null
          beyan_surumu?: string | null
          buyer_kind?: string | null
          eylem: string
          gonderilen_adres?: string | null
          id?: string
          istek_ip?: unknown
          kalem_ozeti: string
          kod_kanali: string
          kod_ozeti: string
          maske_at?: string | null
          metin?: string | null
          onaylar?: Json | null
          para_birimi: string
          quote_id: string
          revision_no: number
          sunucu_damgasi?: string
          tenant_id: string
          teyit_gerekli?: boolean
          toplam_kdv_haric: number
          unvan?: string | null
        }
        Update: {
          ad?: string | null
          belirtec_id?: string
          beyan_ozeti?: string | null
          beyan_surumu?: string | null
          buyer_kind?: string | null
          eylem?: string
          gonderilen_adres?: string | null
          id?: string
          istek_ip?: unknown
          kalem_ozeti?: string
          kod_kanali?: string
          kod_ozeti?: string
          maske_at?: string | null
          metin?: string | null
          onaylar?: Json | null
          para_birimi?: string
          quote_id?: string
          revision_no?: number
          sunucu_damgasi?: string
          tenant_id?: string
          teyit_gerekli?: boolean
          toplam_kdv_haric?: number
          unvan?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teklif_kabul_kaniti_belirtec_fk"
            columns: ["belirtec_id", "tenant_id", "quote_id", "revision_no"]
            isOneToOne: false
            referencedRelation: "teklif_kabul_belirteci"
            referencedColumns: ["id", "tenant_id", "quote_id", "revision_no"]
          },
          {
            foreignKeyName: "teklif_kabul_kaniti_teklif_fk"
            columns: ["tenant_id", "quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      teklif_kabul_kod: {
        Row: {
          amac: string
          belirtec_id: string
          gonderilen_adres: string
          id: string
          kanal: string
          kod_ozeti: string
          olusturuldu: string
          son_kullanma: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amac: string
          belirtec_id: string
          gonderilen_adres: string
          id?: string
          kanal: string
          kod_ozeti: string
          olusturuldu?: string
          son_kullanma: string
          tenant_id: string
        }
        Update: {
          amac?: string
          belirtec_id?: string
          gonderilen_adres?: string
          id?: string
          kanal?: string
          kod_ozeti?: string
          olusturuldu?: string
          son_kullanma?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teklif_kabul_kod_belirtec_id_fkey"
            columns: ["belirtec_id"]
            isOneToOne: false
            referencedRelation: "teklif_kabul_belirteci"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_modules: {
        Row: {
          created_at: string
          modul: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          modul: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          modul?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_modules_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_roles: {
        Row: {
          ad: string
          created_at: string
          eylemler: string[]
          id: string
          kod: string
          moduller: string[]
          sistem: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad: string
          created_at?: string
          eylemler?: string[]
          id?: string
          kod: string
          moduller?: string[]
          sistem?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          ad?: string
          created_at?: string
          eylemler?: string[]
          id?: string
          kod?: string
          moduller?: string[]
          sistem?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_roles_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          abonelik_plani: string | null
          config: NonNullable<Json>
          created_at: string
          custom_domain: string | null
          features: NonNullable<Json>
          id: string
          is_active: boolean
          name: string
          styles: NonNullable<Json>
          subdomain: string | null
          theme_config: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          abonelik_plani?: string | null
          config?: NonNullable<Json>
          created_at?: string
          custom_domain?: string | null
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name: string
          styles?: NonNullable<Json>
          subdomain?: string | null
          theme_config?: NonNullable<Json>
        }
        Update: {
          abonelik_plani?: string | null
          config?: NonNullable<Json>
          created_at?: string
          custom_domain?: string | null
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name?: string
          styles?: NonNullable<Json>
          subdomain?: string | null
          theme_config?: NonNullable<Json>
        }
        Relationships: []
      }
      url_takma_adlari: {
        Row: {
          created_at: string
          dil: string
          eski_slug: string
          hedef_id: string
          sebep: string
          tenant_id: string
          tur: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dil: string
          eski_slug: string
          hedef_id: string
          sebep: string
          tenant_id: string
          tur: string
        }
        Update: {
          created_at?: string
          dil?: string
          eski_slug?: string
          hedef_id?: string
          sebep?: string
          tenant_id?: string
          tur?: string
        }
        Relationships: []
      }
      user_addresses: {
        Row: {
          address_line: string
          address_type: string
          city: string
          country: string
          created_at: string
          district: string
          full_address: string | null
          full_name: string | null
          id: string
          is_default: boolean
          is_default_billing: boolean | null
          is_default_shipping: boolean | null
          label: string | null
          phone: string | null
          postal_code: string | null
          street_address: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          address_type: string
          city: string
          country?: string
          created_at?: string
          district: string
          full_address?: string | null
          full_name?: string | null
          id?: string
          is_default?: boolean
          is_default_billing?: boolean | null
          is_default_shipping?: boolean | null
          label?: string | null
          phone?: string | null
          postal_code?: string | null
          street_address?: string | null
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line?: string
          address_type?: string
          city?: string
          country?: string
          created_at?: string
          district?: string
          full_address?: string | null
          full_name?: string | null
          id?: string
          is_default?: boolean
          is_default_billing?: boolean | null
          is_default_shipping?: boolean | null
          label?: string | null
          phone?: string | null
          postal_code?: string | null
          street_address?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_addresses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invoice_profiles: {
        Row: {
          address_line: string | null
          city: string | null
          company_name: string | null
          country: string
          created_at: string
          district: string | null
          first_name: string | null
          id: string
          is_default: boolean
          last_name: string | null
          postal_code: string | null
          profile_type: string
          tax_number: string | null
          tax_office: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line?: string | null
          city?: string | null
          company_name?: string | null
          country?: string
          created_at?: string
          district?: string | null
          first_name?: string | null
          id?: string
          is_default?: boolean
          last_name?: string | null
          postal_code?: string | null
          profile_type: string
          tax_number?: string | null
          tax_office?: string | null
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line?: string | null
          city?: string | null
          company_name?: string | null
          country?: string
          created_at?: string
          district?: string | null
          first_name?: string | null
          id?: string
          is_default?: boolean
          last_name?: string | null
          postal_code?: string | null
          profile_type?: string
          tax_number?: string | null
          tax_office?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_invoice_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_invoice_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          organization_id: string | null
          phone: string | null
          role: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          organization_id?: string | null
          phone?: string | null
          role?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          organization_id?: string | null
          phone?: string | null
          role?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_projects: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_alani: {
        Row: {
          ad_en: string | null
          ad_tr: string
          adres_en: string | null
          adres_tr: string | null
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          kod: string
          kume_id: string | null
          onay: string | null
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_en?: string | null
          ad_tr: string
          adres_en?: string | null
          adres_tr?: string | null
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod: string
          kume_id?: string | null
          onay?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          ad_en?: string | null
          ad_tr?: string
          adres_en?: string | null
          adres_tr?: string | null
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod?: string
          kume_id?: string | null
          onay?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_alani_kume_fk"
            columns: ["tenant_id", "kume_id"]
            isOneToOne: false
            referencedRelation: "uygulama_kumesi"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_alani_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_bolum_kalemi: {
        Row: {
          aile_id: string
          bolum_id: string
          created_at: string
          durum: string
          haric: boolean
          id: string
          kaynak: string | null
          kosul_en: string | null
          kosul_kaynak: string | null
          kosul_tr: string | null
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aile_id: string
          bolum_id: string
          created_at?: string
          durum?: string
          haric?: boolean
          id?: string
          kaynak?: string | null
          kosul_en?: string | null
          kosul_kaynak?: string | null
          kosul_tr?: string | null
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          aile_id?: string
          bolum_id?: string
          created_at?: string
          durum?: string
          haric?: boolean
          id?: string
          kaynak?: string | null
          kosul_en?: string | null
          kosul_kaynak?: string | null
          kosul_tr?: string | null
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_bolum_kalemi_aile_fk"
            columns: ["tenant_id", "aile_id"]
            isOneToOne: false
            referencedRelation: "katalog_aile"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_bolum_kalemi_bolum_fk"
            columns: ["tenant_id", "bolum_id"]
            isOneToOne: false
            referencedRelation: "uygulama_bolumu"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_bolum_kalemi_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_bolumu: {
        Row: {
          ad_en: string | null
          ad_tr: string
          alan_id: string
          ana_sayfa: boolean
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          kod: string
          kural_etiket: string | null
          kural_tur: string[]
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_en?: string | null
          ad_tr: string
          alan_id: string
          ana_sayfa?: boolean
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod: string
          kural_etiket?: string | null
          kural_tur?: string[]
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          ad_en?: string | null
          ad_tr?: string
          alan_id?: string
          ana_sayfa?: boolean
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod?: string
          kural_etiket?: string | null
          kural_tur?: string[]
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_bolumu_alan_fk"
            columns: ["tenant_id", "alan_id"]
            isOneToOne: false
            referencedRelation: "uygulama_alani"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_bolumu_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_kumesi: {
        Row: {
          anahtar: string | null
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          kod: string
          notu: string | null
          onay: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anahtar?: string | null
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod: string
          notu?: string | null
          onay?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          anahtar?: string | null
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          kod?: string
          notu?: string | null
          onay?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_kumesi_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_mahal: {
        Row: {
          ad_en: string | null
          ad_tr: string
          adres_en: string | null
          adres_tr: string | null
          alt_en: string | null
          alt_tr: string | null
          baslik_en: string | null
          baslik_tr: string | null
          created_at: string
          durum: string
          hikaye_baslik_en: string | null
          hikaye_baslik_tr: string | null
          hikaye_gorsel: string | null
          hikaye_metin_en: string | null
          hikaye_metin_tr: string | null
          hikaye_tam: boolean
          hikaye_ust_en: string | null
          hikaye_ust_tr: string | null
          id: string
          kaynak: string | null
          kod: string
          mekanlar: string[]
          tenant_id: string
          tip: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_en?: string | null
          ad_tr: string
          adres_en?: string | null
          adres_tr?: string | null
          alt_en?: string | null
          alt_tr?: string | null
          baslik_en?: string | null
          baslik_tr?: string | null
          created_at?: string
          durum?: string
          hikaye_baslik_en?: string | null
          hikaye_baslik_tr?: string | null
          hikaye_gorsel?: string | null
          hikaye_metin_en?: string | null
          hikaye_metin_tr?: string | null
          hikaye_tam?: boolean
          hikaye_ust_en?: string | null
          hikaye_ust_tr?: string | null
          id?: string
          kaynak?: string | null
          kod: string
          mekanlar?: string[]
          tenant_id: string
          tip: string
          updated_at?: string
        }
        Update: {
          ad_en?: string | null
          ad_tr?: string
          adres_en?: string | null
          adres_tr?: string | null
          alt_en?: string | null
          alt_tr?: string | null
          baslik_en?: string | null
          baslik_tr?: string | null
          created_at?: string
          durum?: string
          hikaye_baslik_en?: string | null
          hikaye_baslik_tr?: string | null
          hikaye_gorsel?: string | null
          hikaye_metin_en?: string | null
          hikaye_metin_tr?: string | null
          hikaye_tam?: boolean
          hikaye_ust_en?: string | null
          hikaye_ust_tr?: string | null
          id?: string
          kaynak?: string | null
          kod?: string
          mekanlar?: string[]
          tenant_id?: string
          tip?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_mahal_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      uygulama_mahal_parca: {
        Row: {
          bolum_id: string
          created_at: string
          durum: string
          id: string
          kaynak: string | null
          mahal_id: string
          sira: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bolum_id: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          mahal_id: string
          sira?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bolum_id?: string
          created_at?: string
          durum?: string
          id?: string
          kaynak?: string | null
          mahal_id?: string
          sira?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uygulama_mahal_parca_bolum_fk"
            columns: ["tenant_id", "bolum_id"]
            isOneToOne: false
            referencedRelation: "uygulama_bolumu"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_mahal_parca_mahal_fk"
            columns: ["tenant_id", "mahal_id"]
            isOneToOne: false
            referencedRelation: "uygulama_mahal"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "uygulama_mahal_parca_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      venthub_order_items: {
        Row: {
          created_at: string
          display_currency: string
          display_rate: number
          id: string
          katalog_model_id: string | null
          order_id: string
          price_at_time: number | null
          price_list_id_snapshot: string | null
          product_brand: string | null
          product_id: string | null
          product_image_url: string | null
          product_name: string
          product_name_snapshot: string
          product_sku: string | null
          product_sku_snapshot: string
          product_snapshot: NonNullable<Json>
          quantity: number
          rate_effective_date: string
          tax_rate_snapshot: number
          tenant_id: string
          total_price: number
          unit_price: number
          unit_price_snapshot: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_currency?: string
          display_rate?: number
          id?: string
          katalog_model_id?: string | null
          order_id: string
          price_at_time?: number | null
          price_list_id_snapshot?: string | null
          product_brand?: string | null
          product_id?: string | null
          product_image_url?: string | null
          product_name: string
          product_name_snapshot: string
          product_sku?: string | null
          product_sku_snapshot: string
          product_snapshot: NonNullable<Json>
          quantity?: number
          rate_effective_date?: string
          tax_rate_snapshot: number
          tenant_id?: string
          total_price: number
          unit_price: number
          unit_price_snapshot: number
        }
        Update: {
          created_at?: string
          display_currency?: string
          display_rate?: number
          id?: string
          katalog_model_id?: string | null
          order_id?: string
          price_at_time?: number | null
          price_list_id_snapshot?: string | null
          product_brand?: string | null
          product_id?: string | null
          product_image_url?: string | null
          product_name?: string
          product_name_snapshot?: string
          product_sku?: string | null
          product_sku_snapshot?: string
          product_snapshot?: NonNullable<Json>
          quantity?: number
          rate_effective_date?: string
          tax_rate_snapshot?: number
          tenant_id?: string
          total_price?: number
          unit_price?: number
          unit_price_snapshot?: number
        }
        Relationships: [
          {
            foreignKeyName: "venthub_order_items_katalog_model_fk"
            columns: ["tenant_id", "katalog_model_id"]
            isOneToOne: false
            referencedRelation: "katalog_model"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "venthub_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "venthub_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_order_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      venthub_orders: {
        Row: {
          anonimlestirildi_at: string | null
          billing_address: NonNullable<Json>
          carrier: string | null
          checkout_form_url: string | null
          conversation_id: string | null
          coupon_code: string | null
          coupon_discount: number | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivered_at: string | null
          form_acildi_at: string | null
          form_kilidi_at: string | null
          form_kilidi_sahibi: string | null
          id: string
          invoice_info: Json | null
          invoice_profile: Json | null
          invoice_type: string | null
          kargo_tutari: number | null
          legal_consents: Json | null
          locale: string | null
          misafir: boolean
          misafir_sepet_id: string | null
          on_bilgi_kopyasi: string | null
          onceki_odeme_tokenlari: string[]
          order_number: string
          paid_at: string | null
          paid_email_sent_at: string | null
          payment_debug: Json | null
          payment_method: string | null
          payment_status: string | null
          payment_token: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_carrier: string | null
          shipping_method: string | null
          shipping_tracking_number: string | null
          status: string
          subtotal_snapshot: number | null
          tenant_id: string
          total_amount: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string | null
          yasal_onay_kaydi: Json | null
        }
        ComputedFields: never
        Insert: {
          anonimlestirildi_at?: string | null
          billing_address: NonNullable<Json>
          carrier?: string | null
          checkout_form_url?: string | null
          conversation_id?: string | null
          coupon_code?: string | null
          coupon_discount?: number | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          form_acildi_at?: string | null
          form_kilidi_at?: string | null
          form_kilidi_sahibi?: string | null
          id?: string
          invoice_info?: Json | null
          invoice_profile?: Json | null
          invoice_type?: string | null
          kargo_tutari?: number | null
          legal_consents?: Json | null
          locale?: string | null
          misafir?: boolean
          misafir_sepet_id?: string | null
          on_bilgi_kopyasi?: string | null
          onceki_odeme_tokenlari?: string[]
          order_number: string
          paid_at?: string | null
          paid_email_sent_at?: string | null
          payment_debug?: Json | null
          payment_method?: string | null
          payment_status?: string | null
          payment_token?: string | null
          shipped_at?: string | null
          shipping_address: NonNullable<Json>
          shipping_carrier?: string | null
          shipping_method?: string | null
          shipping_tracking_number?: string | null
          status?: string
          subtotal_snapshot?: number | null
          tenant_id?: string
          total_amount?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
          yasal_onay_kaydi?: Json | null
        }
        Update: {
          anonimlestirildi_at?: string | null
          billing_address?: NonNullable<Json>
          carrier?: string | null
          checkout_form_url?: string | null
          conversation_id?: string | null
          coupon_code?: string | null
          coupon_discount?: number | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          form_acildi_at?: string | null
          form_kilidi_at?: string | null
          form_kilidi_sahibi?: string | null
          id?: string
          invoice_info?: Json | null
          invoice_profile?: Json | null
          invoice_type?: string | null
          kargo_tutari?: number | null
          legal_consents?: Json | null
          locale?: string | null
          misafir?: boolean
          misafir_sepet_id?: string | null
          on_bilgi_kopyasi?: string | null
          onceki_odeme_tokenlari?: string[]
          order_number?: string
          paid_at?: string | null
          paid_email_sent_at?: string | null
          payment_debug?: Json | null
          payment_method?: string | null
          payment_status?: string | null
          payment_token?: string | null
          shipped_at?: string | null
          shipping_address?: NonNullable<Json>
          shipping_carrier?: string | null
          shipping_method?: string | null
          shipping_tracking_number?: string | null
          status?: string
          subtotal_snapshot?: number | null
          tenant_id?: string
          total_amount?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
          yasal_onay_kaydi?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "venthub_orders_misafir_sepet_fk"
            columns: ["tenant_id", "misafir_sepet_id"]
            isOneToOne: false
            referencedRelation: "misafir_sepet"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "venthub_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      venthub_quote_assignments: {
        Row: {
          atandi_at: string
          atayan: string | null
          quote_id: string
          tenant_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          atandi_at?: string
          atayan?: string | null
          quote_id: string
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          atandi_at?: string
          atayan?: string | null
          quote_id?: string
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venthub_quote_assignments_atayan_fkey"
            columns: ["atayan"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quote_assignments_teklif_fk"
            columns: ["tenant_id", "quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "venthub_quote_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      venthub_quote_items: {
        Row: {
          created_at: string
          currency: string | null
          discount_rate: number | null
          group_label: string | null
          id: string
          line_no: number | null
          line_total: number | null
          note: string | null
          product_id: string
          product_name: string
          qty: number
          quote_id: string
          selection_context: Json | null
          tax_rate: number | null
          tenant_id: string
          teslim_tarihi: string | null
          unit_price: number | null
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string | null
          discount_rate?: number | null
          group_label?: string | null
          id?: string
          line_no?: number | null
          line_total?: number | null
          note?: string | null
          product_id: string
          product_name: string
          qty: number
          quote_id: string
          selection_context?: Json | null
          tax_rate?: number | null
          tenant_id?: string
          teslim_tarihi?: string | null
          unit_price?: number | null
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          currency?: string | null
          discount_rate?: number | null
          group_label?: string | null
          id?: string
          line_no?: number | null
          line_total?: number | null
          note?: string | null
          product_id?: string
          product_name?: string
          qty?: number
          quote_id?: string
          selection_context?: Json | null
          tax_rate?: number | null
          tenant_id?: string
          teslim_tarihi?: string | null
          unit_price?: number | null
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venthub_quote_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_quote_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_quote_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quote_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      venthub_quotes: {
        Row: {
          accept_channel: string | null
          accept_confirmed_at: string | null
          accept_confirmed_by: string | null
          accept_declaration_version: string | null
          accept_evidence_ref: string | null
          accept_ip: unknown
          accept_recorded_by: string | null
          accepted_at: string | null
          accepted_revision_no: number | null
          amended_from: string | null
          buyer_kind: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cari_id: string | null
          contact_email: string | null
          contact_name: string
          contact_phone: string
          converted_order_id: string | null
          created_at: string
          currency: string | null
          id: string
          party_role: string | null
          published_email_sent_at: string | null
          quote_no: string | null
          request_email_sent_at: string | null
          resimleri_gizle: boolean | null
          revision_no: number
          root_quote_id: string | null
          sales_project_id: string | null
          sent_at: string | null
          source: string
          source_project_id: string | null
          status: string
          superseded_by: string | null
          teklif_turu: string | null
          tenant_id: string
          teslim_tarihi: string | null
          total_amount: number | null
          updated_at: string
          user_id: string | null
          valid_until: string | null
          yer_id: string | null
          yetkili_id: string | null
        }
        ComputedFields: never
        Insert: {
          accept_channel?: string | null
          accept_confirmed_at?: string | null
          accept_confirmed_by?: string | null
          accept_declaration_version?: string | null
          accept_evidence_ref?: string | null
          accept_ip?: unknown
          accept_recorded_by?: string | null
          accepted_at?: string | null
          accepted_revision_no?: number | null
          amended_from?: string | null
          buyer_kind?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cari_id?: string | null
          contact_email?: string | null
          contact_name: string
          contact_phone: string
          converted_order_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          party_role?: string | null
          published_email_sent_at?: string | null
          quote_no?: string | null
          request_email_sent_at?: string | null
          resimleri_gizle?: boolean | null
          revision_no?: number
          root_quote_id?: string | null
          sales_project_id?: string | null
          sent_at?: string | null
          source: string
          source_project_id?: string | null
          status?: string
          superseded_by?: string | null
          teklif_turu?: string | null
          tenant_id?: string
          teslim_tarihi?: string | null
          total_amount?: number | null
          updated_at?: string
          user_id?: string | null
          valid_until?: string | null
          yer_id?: string | null
          yetkili_id?: string | null
        }
        Update: {
          accept_channel?: string | null
          accept_confirmed_at?: string | null
          accept_confirmed_by?: string | null
          accept_declaration_version?: string | null
          accept_evidence_ref?: string | null
          accept_ip?: unknown
          accept_recorded_by?: string | null
          accepted_at?: string | null
          accepted_revision_no?: number | null
          amended_from?: string | null
          buyer_kind?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cari_id?: string | null
          contact_email?: string | null
          contact_name?: string
          contact_phone?: string
          converted_order_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          party_role?: string | null
          published_email_sent_at?: string | null
          quote_no?: string | null
          request_email_sent_at?: string | null
          resimleri_gizle?: boolean | null
          revision_no?: number
          root_quote_id?: string | null
          sales_project_id?: string | null
          sent_at?: string | null
          source?: string
          source_project_id?: string | null
          status?: string
          superseded_by?: string | null
          teklif_turu?: string | null
          tenant_id?: string
          teslim_tarihi?: string | null
          total_amount?: number | null
          updated_at?: string
          user_id?: string | null
          valid_until?: string | null
          yer_id?: string | null
          yetkili_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venthub_quotes_accept_confirmed_by_fkey"
            columns: ["accept_confirmed_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_accept_recorded_by_fkey"
            columns: ["accept_recorded_by"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_amended_from_fkey"
            columns: ["amended_from"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_cari_fk"
            columns: ["tenant_id", "cari_id"]
            isOneToOne: false
            referencedRelation: "cari"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "venthub_quotes_converted_order_id_fkey"
            columns: ["converted_order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "venthub_quotes_converted_order_id_fkey"
            columns: ["converted_order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_converted_order_id_fkey"
            columns: ["converted_order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_converted_order_id_fkey"
            columns: ["converted_order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_root_quote_id_fkey"
            columns: ["root_quote_id"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_source_project_id_fkey"
            columns: ["source_project_id"]
            isOneToOne: false
            referencedRelation: "user_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "venthub_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_quotes_yer_fk"
            columns: ["tenant_id", "yer_id"]
            isOneToOne: false
            referencedRelation: "yer"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "venthub_quotes_yetkili_fk"
            columns: ["tenant_id", "yetkili_id"]
            isOneToOne: false
            referencedRelation: "cari_yetkili"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      venthub_returns: {
        Row: {
          admin_notes: string | null
          approved_at: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          iade_no: string | null
          id: string
          order_id: string
          order_item_id: string | null
          processed_at: string | null
          quantity: number | null
          reason: string
          refund_amount: number | null
          requested_at: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          approved_at?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          iade_no?: string | null
          id?: string
          order_id: string
          order_item_id?: string | null
          processed_at?: string | null
          quantity?: number | null
          reason: string
          refund_amount?: number | null
          requested_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          approved_at?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          iade_no?: string | null
          id?: string
          order_id?: string
          order_item_id?: string | null
          processed_at?: string | null
          quantity?: number | null
          reason?: string
          refund_amount?: number | null
          requested_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "venthub_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      vitrin_ayari: {
        Row: {
          created_at: string
          durum: string
          garanti_yil: number | null
          id: string
          kaynak: string | null
          satis_kipi: string | null
          sirket: NonNullable<Json>
          sosyal: NonNullable<Json>
          stok_gosterimi: string
          tenant_id: string
          updated_at: string
          yasal_deger: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          durum?: string
          garanti_yil?: number | null
          id?: string
          kaynak?: string | null
          satis_kipi?: string | null
          sirket?: NonNullable<Json>
          sosyal?: NonNullable<Json>
          stok_gosterimi?: string
          tenant_id: string
          updated_at?: string
          yasal_deger?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          durum?: string
          garanti_yil?: number | null
          id?: string
          kaynak?: string | null
          satis_kipi?: string | null
          sirket?: NonNullable<Json>
          sosyal?: NonNullable<Json>
          stok_gosterimi?: string
          tenant_id?: string
          updated_at?: string
          yasal_deger?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "vitrin_ayari_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_olaylari: {
        Row: {
          alindi: string
          olay_kimligi: string
        }
        ComputedFields: never
        Insert: {
          alindi?: string
          olay_kimligi: string
        }
        Update: {
          alindi?: string
          olay_kimligi?: string
        }
        Relationships: []
      }
      wizard_selections: {
        Row: {
          calculated_airflow_m3h: number | null
          calculated_nozzle_velocity: number | null
          calculated_power_w: number | null
          climate_zone: string | null
          created_at: string | null
          door_height_cm: number
          door_width_cm: number
          heating_needed: string | null
          id: string
          ip_address: unknown
          order_id: string | null
          recommended_product_ids: string[] | null
          recommended_series: string | null
          sector: string | null
          selected_product_id: string | null
          session_id: string
          tenant_id: string
          traffic_intensity: string | null
          usage_location: string | null
          user_agent: string | null
          user_id: string | null
          wind_condition: string | null
        }
        ComputedFields: never
        Insert: {
          calculated_airflow_m3h?: number | null
          calculated_nozzle_velocity?: number | null
          calculated_power_w?: number | null
          climate_zone?: string | null
          created_at?: string | null
          door_height_cm: number
          door_width_cm: number
          heating_needed?: string | null
          id?: string
          ip_address?: unknown
          order_id?: string | null
          recommended_product_ids?: string[] | null
          recommended_series?: string | null
          sector?: string | null
          selected_product_id?: string | null
          session_id: string
          tenant_id?: string
          traffic_intensity?: string | null
          usage_location?: string | null
          user_agent?: string | null
          user_id?: string | null
          wind_condition?: string | null
        }
        Update: {
          calculated_airflow_m3h?: number | null
          calculated_nozzle_velocity?: number | null
          calculated_power_w?: number | null
          climate_zone?: string | null
          created_at?: string | null
          door_height_cm?: number
          door_width_cm?: number
          heating_needed?: string | null
          id?: string
          ip_address?: unknown
          order_id?: string | null
          recommended_product_ids?: string[] | null
          recommended_series?: string | null
          sector?: string | null
          selected_product_id?: string | null
          session_id?: string
          tenant_id?: string
          traffic_intensity?: string | null
          usage_location?: string | null
          user_agent?: string | null
          user_id?: string | null
          wind_condition?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wizard_selections_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "wizard_selections_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wizard_selections_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wizard_selections_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wizard_selections_selected_product_id_fkey"
            columns: ["selected_product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "wizard_selections_selected_product_id_fkey"
            columns: ["selected_product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "wizard_selections_selected_product_id_fkey"
            columns: ["selected_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wizard_selections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wizard_selections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      yer: {
        Row: {
          aciklama: string | null
          ad: string
          adres: string | null
          created_at: string
          id: string
          il: string | null
          ilce: string | null
          kod: string
          tenant_id: string
          tur: string
          updated_at: string
          ust_id: string | null
        }
        ComputedFields: never
        Insert: {
          aciklama?: string | null
          ad: string
          adres?: string | null
          created_at?: string
          id?: string
          il?: string | null
          ilce?: string | null
          kod: string
          tenant_id: string
          tur?: string
          updated_at?: string
          ust_id?: string | null
        }
        Update: {
          aciklama?: string | null
          ad?: string
          adres?: string | null
          created_at?: string
          id?: string
          il?: string | null
          ilce?: string | null
          kod?: string
          tenant_id?: string
          tur?: string
          updated_at?: string
          ust_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "yer_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yer_ust_fk"
            columns: ["tenant_id", "ust_id"]
            isOneToOne: false
            referencedRelation: "yer"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
    }
    Views: {
      admin_users: {
        Row: {
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          phone: string | null
          role: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      birim_sozlugu_kullanim: {
        Row: {
          kod: string | null
          kullanim_sayisi: number | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          kod?: string | null
          kullanim_sayisi?: never
          tenant_id?: string | null
        }
        Update: {
          kod?: string | null
          kullanim_sayisi?: never
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "birim_sozlugu_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_summary: {
        Row: {
          abc_class: string | null
          capital_tied_up: number | null
          daily_velocity: number | null
          days_until_empty: number | null
          product_id: string | null
          stock_qty: number | null
          total_out_30d: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      inventory_velocity: {
        Row: {
          available_stock: number | null
          name: string | null
          physical_stock: number | null
          product_id: string | null
          reserved_stock: number | null
          supplier_name: string | null
          warehouse_location: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      reserved_orders: {
        Row: {
          created_at: string | null
          order_id: string | null
          payment_status: string | null
          product_id: string | null
          quantity: number | null
          status: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_summary"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "inventory_velocity"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "venthub_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      view_admin_orders: {
        Row: {
          billing_address: Json | null
          carrier: string | null
          conversation_id: string | null
          conversation_id_text: string | null
          coupon_code: string | null
          coupon_discount: number | null
          created_at: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivered_at: string | null
          id: string | null
          id_text: string | null
          invoice_info: Json | null
          invoice_profile: Json | null
          invoice_type: string | null
          legal_consents: Json | null
          locale: string | null
          order_number: string | null
          payment_method: string | null
          payment_status: string | null
          search_text: string | null
          shipped_at: string | null
          shipping_address: Json | null
          shipping_carrier: string | null
          shipping_method: string | null
          shipping_tracking_number: string | null
          status: string | null
          subtotal_snapshot: number | null
          tenant_id: string | null
          total_amount: number | null
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "venthub_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      view_admin_returns: {
        Row: {
          admin_notes: string | null
          approved_at: string | null
          completed_at: string | null
          created_at: string | null
          customer_email: string | null
          customer_name: string | null
          description: string | null
          id: string | null
          order_id: string | null
          order_number: string | null
          processed_at: string | null
          reason: string | null
          refund_amount: number | null
          requested_at: string | null
          search_text: string | null
          status: string | null
          tenant_id: string | null
          total_amount: number | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "reserved_orders"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "venthub_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "view_admin_uninvoiced_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venthub_returns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      view_admin_uninvoiced_orders: {
        Row: {
          created_at: string | null
          customer_email: string | null
          customer_name: string | null
          id: string | null
          invoice_info: Json | null
          invoice_type: string | null
          order_number: string | null
          total_amount: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          customer_email?: string | null
          customer_name?: string | null
          id?: string | null
          invoice_info?: Json | null
          invoice_type?: string | null
          order_number?: string | null
          total_amount?: number | null
        }
        Update: {
          created_at?: string | null
          customer_email?: string | null
          customer_name?: string | null
          id?: string | null
          invoice_info?: Json | null
          invoice_type?: string | null
          order_number?: string | null
          total_amount?: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      _normalize_rls_expr: { Args: { expr: string }; Returns: string }
      _quote_published_enqueue: {
        Args: { p_quote_id: string; p_zorunlu: boolean }
        Returns: boolean
      }
      adjust_stock:
        | {
            Args: { p_delta: number; p_product_id: string; p_reason: string }
            Returns: undefined
          }
        | {
            Args: {
              p_batch_id: string
              p_delta: number
              p_product_id: string
              p_reason: string
            }
            Returns: undefined
          }
      adjust_stock_v2: {
        Args: { p_delta: number; p_product_id: string }
        Returns: undefined
      }
      admin_iade_detay: {
        Args: { p_id: string }
        Returns: {
          admin_notes: string
          approved_at: string
          completed_at: string
          created_at: string
          description: string
          iade_no: string
          id: string
          order_id: string
          processed_at: string
          reason: string
          refund_amount: number
          requested_at: string
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      admin_iade_listesi: {
        Args: { p_durum?: string; p_limit?: number; p_offset?: number }
        Returns: {
          admin_notes: string
          approved_at: string
          completed_at: string
          created_at: string
          description: string
          iade_no: string
          id: string
          order_id: string
          processed_at: string
          reason: string
          refund_amount: number
          requested_at: string
          status: string
          toplam: number
          updated_at: string
          user_id: string
        }[]
      }
      admin_kupon_gecmisi: {
        Args: { p_kupon_kodu?: string; p_limit?: number; p_offset?: number }
        Returns: {
          action: string
          actor: string
          after: Json
          at: string
          before: Json
          comment: string
          id: string
          row_pk: string
          toplam: number
        }[]
      }
      admin_list_all_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
          role: string
          updated_at: string
        }[]
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string
          role: string
          updated_at: string
        }[]
      }
      admin_publish_quote: {
        Args: { p_currency: string; p_quote_id: string; p_valid_until: string }
        Returns: undefined
      }
      admin_resend_quote_published: {
        Args: { p_quote_id: string }
        Returns: undefined
      }
      admin_search_products: {
        Args: {
          p_category_id?: string
          p_limit?: number
          p_offset?: number
          p_q: string
        }
        Returns: {
          brand: string
          category_id: string
          id: string
          is_featured: boolean
          low_stock_threshold: number
          model_code: string
          name: string
          price: number
          purchase_price: number
          rank: number
          sku: string
          slug: string
          status: string
          stock_qty: number
          total_count: number
        }[]
      }
      anonymize_user_personal_data: {
        Args: { p_dry_run?: boolean; p_request_id?: string; p_user_id: string }
        Returns: Json
      }
      arama_ad_isabeti: {
        Args: { p_ad_metni: string; p_q: string }
        Returns: number
      }
      arama_bulanik_ifade: { Args: { p_q: string }; Returns: string }
      arama_dogrula: {
        Args: { p_govde: string; p_q: string }
        Returns: boolean
      }
      arama_eslesen_urunler: {
        Args: { p_q: string }
        Returns: {
          basamak: number
          product_id: string
        }[]
      }
      arama_govde_kokleri: { Args: { p_t: string }; Returns: string[] }
      arama_indeksi_tazele: { Args: { p_ids?: string[] }; Returns: number }
      arama_kelimeler: { Args: { p_q: string }; Returns: string[] }
      arama_kesin_ifade: { Args: { p_q: string }; Returns: string }
      arama_kuyrugu_bosalt: { Args: { p_tavan?: number }; Returns: number }
      arama_marka_es: { Args: { p_k: string }; Returns: string }
      arama_marka_kelimeleri: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      arama_normalize: { Args: { p_t: string }; Returns: string }
      arama_sozluk_ifade: { Args: { p_q: string }; Returns: string }
      bump_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      cari_banka_oku: {
        Args: { p_cari_id: string }
        Returns: {
          banka: string
          birincil: boolean
          iban: string
          id: string
          para: string
          sube: string
          updated_at: string
        }[]
      }
      cari_banka_sil: { Args: { p_id: string }; Returns: undefined }
      cari_banka_yaz: {
        Args: {
          p_banka: string
          p_beklenen: string
          p_birincil: boolean
          p_cari_id: string
          p_iban: string
          p_id: string
          p_para: string
          p_sube: string
        }
        Returns: {
          banka: string
          birincil: boolean
          iban: string
          id: string
          para: string
          sube: string
          updated_at: string
        }[]
      }
      cari_blokaj_mi: { Args: { p_cari_id: string }; Returns: boolean }
      cari_finans_liste: {
        Args: { p_limit: number; p_sonra_kod: string }
        Returns: {
          blokaj: boolean
          blokaj_neden: string
          cari_id: string
          kod: string
          muhasebe_kodu: string
          odeme: string
          risk_limiti: number
          tevkifat: string
          unvan: string
          updated_at: string
          vade_gun: number
        }[]
      }
      cari_finans_oku: {
        Args: { p_cari_idler: string[] }
        Returns: {
          blokaj: boolean
          blokaj_neden: string
          cari_id: string
          kod: string
          muhasebe_kodu: string
          odeme: string
          risk_limiti: number
          tevkifat: string
          unvan: string
          updated_at: string
          vade_gun: number
        }[]
      }
      cari_finans_yaz: {
        Args: {
          p_beklenen: string
          p_blokaj: boolean
          p_blokaj_neden: string
          p_cari_id: string
          p_muhasebe_kodu: string
          p_odeme: string
          p_risk_limiti: number
          p_tevkifat: string
          p_vade_gun: number
        }
        Returns: {
          blokaj: boolean
          blokaj_neden: string
          cari_id: string
          kod: string
          muhasebe_kodu: string
          odeme: string
          risk_limiti: number
          tevkifat: string
          unvan: string
          updated_at: string
          vade_gun: number
        }[]
      }
      cari_kimlik_oku: {
        Args: { p_cari_idler: string[] }
        Returns: {
          cari_id: string
          kod: string
          unvan: string
        }[]
      }
      cari_risk_ozet_oku: {
        Args: { p_cari_idler: string[] }
        Returns: {
          cari_id: string
          kullanim_orani: number
          risk_limiti: number
        }[]
      }
      cari_teminat_oku: {
        Args: { p_cari_id: string }
        Returns: {
          aciklama: string
          id: string
          para: string
          tur: string
          tutar: number
          updated_at: string
          vade: string
        }[]
      }
      cari_teminat_sil: { Args: { p_id: string }; Returns: undefined }
      cari_teminat_yaz: {
        Args: {
          p_aciklama: string
          p_beklenen: string
          p_cari_id: string
          p_id: string
          p_para: string
          p_tur: string
          p_tutar: number
          p_vade: string
        }
        Returns: {
          aciklama: string
          id: string
          para: string
          tur: string
          tutar: number
          updated_at: string
          vade: string
        }[]
      }
      cari_yetkili_ile_olustur: {
        Args: { p_cari: Json; p_yetkili: Json }
        Returns: Json
      }
      create_quote_with_items: {
        Args: { p_items: Json; p_quote: Json }
        Returns: string
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      display_price:
        | {
            Args: {
              p: Omit<
                Database["public"]["Tables"]["products"]["Row"],
                Database["public"]["Tables"]["products"]["ComputedFields"]
              >
            }
            Returns: number
          }
        | { Args: { p_product_id: string }; Returns: number }
      display_price_tax_included: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      erp_alan_modul_mu: {
        Args: { p_alan: string; p_modul: string }
        Returns: boolean
      }
      erp_eylem_k: { Args: { p_eylem: string }; Returns: boolean }
      erp_kiracim: { Args: Record<PropertyKey, never>; Returns: string }
      erp_kvkk_temizle: {
        Args: { p_dry_run: boolean; p_user_id: string }
        Returns: Json
      }
      erp_maske_ilk4_son4: { Args: { p_deger: string }; Returns: string }
      erp_maske_son4: { Args: { p_deger: string }; Returns: string }
      erp_sayac_al: {
        Args: { p_tenant_id: string; p_tur: string }
        Returns: number
      }
      erp_yetki_alan_k: {
        Args: { p_alan: string; p_eylem: string }
        Returns: boolean
      }
      erp_yetki_ic: {
        Args: { p_eylem: string; p_modul: string }
        Returns: boolean
      }
      erp_yetki_k: {
        Args: { p_eylem: string; p_modul: string }
        Returns: boolean
      }
      erp_yetkilerim: {
        Args: Record<PropertyKey, never>
        Returns: {
          eylem: string
          modul: string
        }[]
      }
      firma_ayar_bicim_gecerli: {
        Args: { p_alan: string; p_deger: Json }
        Returns: boolean
      }
      firma_ayar_denetim_maskele: {
        Args: { p_alan: string; p_deger: Json }
        Returns: Json
      }
      fn_admin_get_orders: {
        Args: {
          p_conv?: string
          p_id?: string
          p_limit?: number
          p_status?: string
        }
        Returns: {
          anonimlestirildi_at: string | null
          billing_address: NonNullable<Json>
          carrier: string | null
          checkout_form_url: string | null
          conversation_id: string | null
          coupon_code: string | null
          coupon_discount: number | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivered_at: string | null
          form_acildi_at: string | null
          form_kilidi_at: string | null
          form_kilidi_sahibi: string | null
          id: string
          invoice_info: Json | null
          invoice_profile: Json | null
          invoice_type: string | null
          kargo_tutari: number | null
          legal_consents: Json | null
          locale: string | null
          misafir: boolean
          misafir_sepet_id: string | null
          on_bilgi_kopyasi: string | null
          onceki_odeme_tokenlari: string[]
          order_number: string
          paid_at: string | null
          paid_email_sent_at: string | null
          payment_debug: Json | null
          payment_method: string | null
          payment_status: string | null
          payment_token: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_carrier: string | null
          shipping_method: string | null
          shipping_tracking_number: string | null
          status: string
          subtotal_snapshot: number | null
          tenant_id: string
          total_amount: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string | null
          yasal_onay_kaydi: Json | null
        }[]
        SetofOptions: {
          from: "*"
          to: "venthub_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      fn_admin_update_order_status: {
        Args: { p_conv?: string; p_id?: string; p_status?: string }
        Returns: {
          anonimlestirildi_at: string | null
          billing_address: NonNullable<Json>
          carrier: string | null
          checkout_form_url: string | null
          conversation_id: string | null
          coupon_code: string | null
          coupon_discount: number | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivered_at: string | null
          form_acildi_at: string | null
          form_kilidi_at: string | null
          form_kilidi_sahibi: string | null
          id: string
          invoice_info: Json | null
          invoice_profile: Json | null
          invoice_type: string | null
          kargo_tutari: number | null
          legal_consents: Json | null
          locale: string | null
          misafir: boolean
          misafir_sepet_id: string | null
          on_bilgi_kopyasi: string | null
          onceki_odeme_tokenlari: string[]
          order_number: string
          paid_at: string | null
          paid_email_sent_at: string | null
          payment_debug: Json | null
          payment_method: string | null
          payment_status: string | null
          payment_token: string | null
          shipped_at: string | null
          shipping_address: NonNullable<Json>
          shipping_carrier: string | null
          shipping_method: string | null
          shipping_tracking_number: string | null
          status: string
          subtotal_snapshot: number | null
          tenant_id: string
          total_amount: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string | null
          yasal_onay_kaydi: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "venthub_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_enrich_product_specs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fts_search_products: {
        Args: { p_filters?: Json; p_limit?: number; p_q: string }
        Returns: {
          brand: string
          cover_image_path: string
          family_slug: string
          id: string
          name: string
          price: number
          rank: number
          sku: string
        }[]
      }
      generate_order_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_order_number_saat_tabanli_20260906: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_admin_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          role: string
        }[]
      }
      get_category_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_id: string
          product_count: number
        }[]
      }
      get_display_prices: {
        Args: { p_product_ids: string[] }
        Returns: {
          display_price: number
          product_id: string
          tax_included: boolean
        }[]
      }
      get_family_detail: {
        Args: { p_lang?: string; p_slug: string }
        Returns: Json
      }
      get_product_families_enriched: {
        Args: {
          p_brand?: string
          p_category_ids?: string[]
          p_limit?: number
          p_offset?: number
          p_search_query?: string
        }
        Returns: {
          brand_name: string
          category_id: string
          cover_image_path: string
          description: Json
          id: string
          min_price: number
          name: string
          series_code: string
          slug: string
          subcategory_id: string
          total_count: number
          variant_count: number
        }[]
      }
      get_search_suggestions: {
        Args: { p_limit?: number; p_q: string }
        Returns: {
          label: string
          metadata: Json
          type: string
          url: string
        }[]
      }
      get_user_role: { Args: { user_id: string }; Returns: string }
      hesap_taleplerim: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          durum: string
          id: string
          toplam: number
          tur: string
          urun_adedi: number
          urun_sayisi: number
        }[]
      }
      iade_acik_talep_tavani: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      iade_durumu_acik: { Args: { p_durum: string }; Returns: boolean }
      iade_gecis: {
        Args: {
          p_beklenen_guncelleme: string
          p_hedef: string
          p_id: string
          p_neden: string
        }
        Returns: Json
      }
      increment_coupon_usage: { Args: { p_code: string }; Returns: undefined }
      increment_error_group_count: {
        Args: { p_group_id: string }
        Returns: undefined
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_claim: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_user_admin: { Args: { user_id: string }; Returns: boolean }
      jwt_price_segment: { Args: Record<PropertyKey, never>; Returns: string }
      jwt_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      katalog_arama_norm: { Args: { p_metin: string }; Returns: string }
      katalog_ic_kolon: {
        Args: { p_kolon: string; p_tablo: string }
        Returns: boolean
      }
      katalog_isle: {
        Args: {
          p_satirlar: Json
          p_sinif: string
          p_tablo: string
          p_tenant_id: string
          p_yaz: boolean
        }
        Returns: Json
      }
      katalog_onizle: {
        Args: { p_satirlar: Json; p_tablo: string; p_tenant_id: string }
        Returns: Json
      }
      katalog_panel_kategori_agaci: {
        Args: { p_tenant: string }
        Returns: Json
      }
      katalog_panel_model_liste: {
        Args: {
          p_aile_id?: string
          p_ara?: string
          p_boyut?: number
          p_durum?: string
          p_fotosuz?: boolean
          p_grup?: string
          p_kaynak?: string
          p_marka?: string
          p_sayfa?: number
          p_sirala?: string
          p_stok?: string
          p_teklif_modu?: boolean
          p_tenant: string
          p_tur?: string
          p_yon?: string
        }
        Returns: Json
      }
      katalog_panel_model_oku: {
        Args: { p_id: string; p_tenant: string }
        Returns: Json
      }
      katalog_satir_dogrula: {
        Args: { p_eski?: Json; p_satir: Json; p_tablo: string }
        Returns: string[]
      }
      katalog_seri_ekle: {
        Args: {
          p_aciklama_en?: string
          p_aciklama_tr?: string
          p_ad_en?: string
          p_ad_tr: string
          p_kapak_gorsel_yol?: string
          p_kategori_id: string
          p_marka_ad?: string
          p_marka_id: string
          p_seri_kodu?: string
          p_tenant_id: string
          p_ust_aile_id?: string
        }
        Returns: Json
      }
      katalog_seri_marka_zorunlu: {
        Args: { p_tenant_id: string }
        Returns: boolean
      }
      katalog_tablo_kurali:
        | { Args: { p_tablo: string }; Returns: Json }
        | { Args: { p_eski: Json; p_tablo: string }; Returns: Json }
      katalog_tablolar: { Args: Record<PropertyKey, never>; Returns: string[] }
      katalog_tazeleme_bosalt: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      katalog_tazeleme_durum: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      katalog_tazeleme_yeniden_silahlandir: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      katalog_urun_ekle: {
        Args: { p_satir: Json; p_tenant_id: string }
        Returns: Json
      }
      katalog_urun_guncelle: {
        Args: {
          p_alanlar: Json
          p_beklenen_guncelleme: string
          p_id: string
          p_tenant_id: string
        }
        Returns: Json
      }
      katalog_yetki_coz: {
        Args: { p_kaynak: string; p_tenant_id: string }
        Returns: string
      }
      katalog_yukle: {
        Args: {
          p_kaynak: string
          p_kuru_kosu?: boolean
          p_satirlar: Json
          p_tablo: string
          p_tenant_id: string
        }
        Returns: Json
      }
      kupon_durdur: {
        Args: {
          p_beklenen_guncelleme: string
          p_etkin: boolean
          p_id: string
          p_neden: string
        }
        Returns: Json
      }
      kupon_guncelle: {
        Args: {
          p_alanlar: Json
          p_beklenen_guncelleme: string
          p_id: string
          p_neden: string
        }
        Returns: Json
      }
      kupon_olustur: {
        Args: {
          p_baslangic?: string
          p_bitis?: string
          p_deger: number
          p_enaz?: number
          p_kod: string
          p_neden: string
          p_sinir?: number
          p_tur: string
        }
        Returns: Json
      }
      maliyet_yenile: { Args: { p_satirlar: Json }; Returns: number }
      misafir_kargo_kurus_ayir: {
        Args: { p_brut_kurus: number; p_kdv_orani: number }
        Returns: Json
      }
      misafir_kurus: { Args: { p_tutar: number }; Returns: number }
      misafir_sepet_temizle: {
        Args: { p_azami_parti?: number; p_parti?: number }
        Returns: Json
      }
      misafir_siparis_anonimlestir: {
        Args: {
          p_dry_run?: boolean
          p_eposta?: string
          p_saklama_yil?: number
          p_silme_talebi?: boolean
          p_siparis_id?: string
          p_talep_id?: string
          p_tenant_id: string
          p_yapan?: string
        }
        Returns: Json
      }
      misafir_siparis_olustur: {
        Args: {
          p_belirtec_ozeti: string
          p_conversation_id?: string
          p_dil?: string
          p_eposta: string
          p_fatura_adresi: Json
          p_fatura_bilgisi: Json
          p_fatura_tipi: string
          p_musteri_adi: string
          p_on_bilgi_kopyasi?: string
          p_sepet_id: string
          p_telefon: string
          p_tenant_id: string
          p_teslimat_adresi: Json
          p_user_id: string
          p_yasal_onay_kaydi?: Json
        }
        Returns: Json
      }
      panel_yonetici_kiracisi: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      payment_debug_izin_listesi: { Args: { p_debug: Json }; Returns: Json }
      process_goods_receipt: {
        Args: {
          p_document_no: string
          p_lines: Json
          p_note?: string
          p_po_id: string
        }
        Returns: Json
      }
      process_order_stock_reduction: {
        Args: { p_order_id: string }
        Returns: Json
      }
      process_order_stock_restore: {
        Args: { p_order_id: string; p_reason: string }
        Returns: Json
      }
      quote_manual_baslik_dogrula: {
        Args: {
          p_aktor: string
          p_baslik: Json
          p_iletisim_coz: boolean
          p_islev: string
          p_kiraci: string
        }
        Returns: Json
      }
      quote_manual_kalem_dogrula: {
        Args: { p_islev: string; p_kalemler: Json; p_kiraci: string }
        Returns: Json
      }
      quote_manual_tarih_coz: {
        Args: { p_alan: string; p_ham: Json; p_islev: string }
        Returns: string
      }
      quote_manual_taslak_guncelle: {
        Args: {
          p_baslik: Json
          p_beklenen_surum: string
          p_istek_kimligi?: string
          p_kalemler: Json
          p_teklif: string
        }
        Returns: Json
      }
      quote_manual_taslak_olustur:
        | { Args: { p_baslik: Json; p_kalemler: Json }; Returns: string }
        | {
            Args: { p_baslik: Json; p_istek_kimligi: string; p_kalemler: Json }
            Returns: string
          }
      quote_sorumlu_ata: {
        Args: { p_quote: string; p_user: string | null }
        Returns: Json
      }
      quote_toplu_sil: { Args: { p_ids: string[] }; Returns: Json }
      rate_limits_temizle: { Args: { p_saklama?: string }; Returns: number }
      reverse_inventory_batch:
        | { Args: { p_batch_id: string }; Returns: undefined }
        | {
            Args: { p_batch_id: string; p_max_minutes?: number }
            Returns: number
          }
      riza_durumum: {
        Args: Record<PropertyKey, never>
        Returns: {
          kaynak: string
          metin_surumu: string
          tur: string
          verildi: boolean
          zaman: string
        }[]
      }
      riza_geri_al: {
        Args: { p_tur: string }
        Returns: {
          kaynak: string
          metin_surumu: string
          tur: string
          verildi: boolean
          zaman: string
        }[]
      }
      riza_ver: {
        Args: {
          p_kaynak: string
          p_metin_hash: string
          p_metin_surumu: string
          p_tur: string
        }
        Returns: {
          kaynak: string
          metin_surumu: string
          tur: string
          verildi: boolean
          zaman: string
        }[]
      }
      satis_kipi_oku: { Args: Record<PropertyKey, never>; Returns: Json }
      satis_talep_imha: {
        Args: { p_azami_parti?: number; p_butce_sn?: number; p_parti?: number }
        Returns: Json
      }
      satis_talep_sil_iletisim: {
        Args: {
          p_basvuru_id?: string
          p_beklenen?: number
          p_eposta?: string
          p_silme?: boolean
          p_telefon?: string
          p_tenant_id: string
          p_yapan?: string
        }
        Returns: Json
      }
      set_stock:
        | {
            Args: { p_new_qty: number; p_product_id: string; p_reason: string }
            Returns: undefined
          }
        | {
            Args: {
              p_batch_id: string
              p_new_qty: number
              p_product_id: string
              p_reason: string
            }
            Returns: undefined
          }
      set_user_admin_role: {
        Args: { new_role: string; user_id: string }
        Returns: boolean
      }
      set_user_role: {
        Args: { new_role: string; user_id: string }
        Returns: boolean
      }
      siparis_hazirlaniyor: {
        Args: {
          p_beklenen_guncelleme: string
          p_neden: string
          p_order_id: string
        }
        Returns: Json
      }
      siparis_iptal_odenmemis: {
        Args: {
          p_beklenen_guncelleme: string
          p_neden: string
          p_order_id: string
        }
        Returns: Json
      }
      siparis_teslim_edildi: {
        Args: {
          p_beklenen_guncelleme: string
          p_neden: string
          p_order_id: string
        }
        Returns: Json
      }
      submit_contact_message: {
        Args: {
          p_application_area?: string
          p_city?: string
          p_company?: string
          p_consent?: boolean
          p_email?: string
          p_message: string
          p_name: string
          p_phone?: string
          p_subject?: string
        }
        Returns: string
      }
      teklif_kabul_belirtec_ver: {
        Args: {
          p_belirtec_ozeti: string
          p_quote_id: string
          p_son_kullanma: string
          p_tenant_id: string
        }
        Returns: string
      }
      teklif_kabul_eylem_kaydet: {
        Args: {
          p_ad?: string
          p_belirtec_ozeti: string
          p_beyan_ozeti?: string
          p_beyan_surumu?: string
          p_eylem: string
          p_gorulen_revizyon: number
          p_gorulen_toplam: number
          p_istek_ip: unknown
          p_kod_ozeti: string
          p_metin?: string
          p_onaylar?: Json
          p_tenant_id: string
          p_unvan?: string
        }
        Returns: {
          guncel_toplam: number
          para_birimi: string
          sonuc: string
        }[]
      }
      teklif_kabul_kaniti_maskele: {
        Args: {
          p_aktor: string
          p_neden: string
          p_quote_id: string
          p_tenant_id: string
        }
        Returns: string
      }
      teklif_kabul_kod_kontrol: {
        Args: { p_amac: string; p_belirtec_id: string; p_kod_ozeti: string }
        Returns: string
      }
      teklif_kabul_kod_ver: {
        Args: {
          p_amac: string
          p_belirtec_ozeti: string
          p_kanal: string
          p_kod_ozeti: string
          p_tenant_id: string
        }
        Returns: {
          adres: string
          sonuc: string
        }[]
      }
      teklif_kabul_sinir: { Args: { p_ad: string }; Returns: number }
      teklif_suresi_doldu: { Args: { p_valid_until: string }; Returns: boolean }
      update_inventory_settings: {
        Args: { p_default_low_stock_threshold: number }
        Returns: undefined
      }
      update_inventory_thresholds: {
        Args: { p_default: number; p_reset_overrides?: boolean }
        Returns: undefined
      }
      url_takma_ad_coz: {
        Args: { p_dil: string; p_eski_slug: string; p_tur: string }
        Returns: string
      }
      url_takma_adlari_listele: {
        Args: Record<PropertyKey, never>
        Returns: {
          dil: string
          eski_slug: string
          hedef_id: string
          tenant_id: string
          tur: string
        }[]
      }
      vitrin_fiyat: {
        Args: { p_model_idleri: string[] }
        Returns: {
          brut: number
          kdv_orani: number
          liste_id: string
          model_id: string
          net: number
          para_birimi: string
        }[]
      }
      vitrin_fiyat_kiraci: {
        Args: { p_model_idleri: string[]; p_tenant_id: string }
        Returns: {
          brut: number
          kdv_orani: number
          liste_id: string
          model_id: string
          net: number
          para_birimi: string
        }[]
      }
      webhook_olay_tuket: {
        Args: { p_govde: string; p_imza: string; p_zaman: string }
        Returns: string
      }
    }
    Enums: {
      contact_department: "sales" | "support" | "consulting"
      contact_status: "new" | "read" | "archived"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      contact_department: ["sales", "support", "consulting"],
      contact_status: ["new", "read", "archived"],
    },
  },
} as const
