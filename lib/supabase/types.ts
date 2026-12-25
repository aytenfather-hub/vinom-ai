/**
 * Generated from the live schema of the staging project (Supabase generate_typescript_types).
 * Do not edit by hand: regenerate after every migration.
 */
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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_alerts: {
        Row: {
          created_at: string
          dedupe_key: string | null
          details: Json
          emailed_at: string | null
          id: string
          kind: string
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key?: string | null
          details?: Json
          emailed_at?: string | null
          id?: string
          kind: string
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          title: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string | null
          details?: Json
          emailed_at?: string | null
          id?: string
          kind?: string
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          title?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          id: string
          ip: unknown
          reason: string | null
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          ip?: unknown
          reason?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          ip?: unknown
          reason?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      agent_conversations: {
        Row: {
          created_at: string
          data: Json
          id: string
          stage: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: Json
          id?: string
          stage?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          stage?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          batch: boolean
          cache_read_tokens: number
          cache_write_tokens: number
          created_at: string
          feature: string
          id: string
          input_tokens: number
          model: string
          ok: boolean
          output_tokens: number
          ref: string | null
          usd: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch?: boolean
          cache_read_tokens?: number
          cache_write_tokens?: number
          created_at?: string
          feature: string
          id?: string
          input_tokens?: number
          model: string
          ok?: boolean
          output_tokens?: number
          ref?: string | null
          usd?: number
          user_id?: string | null
        }
        Update: {
          batch?: boolean
          cache_read_tokens?: number
          cache_write_tokens?: number
          created_at?: string
          feature?: string
          id?: string
          input_tokens?: number
          model?: string
          ok?: boolean
          output_tokens?: number
          ref?: string | null
          usd?: number
          user_id?: string | null
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
          secret_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
          secret_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          secret_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      assets: {
        Row: {
          created_at: string
          duration_sec: number | null
          favorite: boolean
          folder_id: string | null
          generation_id: string | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          mime_type: string | null
          name: string
          size_bytes: number | null
          source: string
          storage_path: string
          thumb_path: string | null
          trashed_at: string | null
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_sec?: number | null
          favorite?: boolean
          folder_id?: string | null
          generation_id?: string | null
          height?: number | null
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          mime_type?: string | null
          name: string
          size_bytes?: number | null
          source: string
          storage_path: string
          thumb_path?: string | null
          trashed_at?: string | null
          user_id: string
          width?: number | null
        }
        Update: {
          created_at?: string
          duration_sec?: number | null
          favorite?: boolean
          folder_id?: string | null
          generation_id?: string | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          mime_type?: string | null
          name?: string
          size_bytes?: number | null
          source?: string
          storage_path?: string
          thumb_path?: string | null
          trashed_at?: string | null
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      banned_words: {
        Row: {
          word: string
        }
        ComputedFields: never
        Insert: {
          word: string
        }
        Update: {
          word?: string
        }
        Relationships: []
      }
      billing_counters: {
        Row: {
          kind: string
          last: number
          livemode: boolean
          year: number
        }
        ComputedFields: never
        Insert: {
          kind: string
          last?: number
          livemode: boolean
          year: number
        }
        Update: {
          kind?: string
          last?: number
          livemode?: boolean
          year?: number
        }
        Relationships: []
      }
      billing_documents: {
        Row: {
          currency: string
          id: string
          issued_at: string
          kind: string
          livemode: boolean
          number: string
          order_id: string | null
          original_id: string | null
          seq: number
          snapshot: Json
          stripe_ref: string | null
          total_minor: number
          user_id: string
          verify_token: string
          year: number
        }
        ComputedFields: never
        Insert: {
          currency: string
          id?: string
          issued_at?: string
          kind: string
          livemode: boolean
          number: string
          order_id?: string | null
          original_id?: string | null
          seq: number
          snapshot: Json
          stripe_ref?: string | null
          total_minor: number
          user_id: string
          verify_token?: string
          year: number
        }
        Update: {
          currency?: string
          id?: string
          issued_at?: string
          kind?: string
          livemode?: boolean
          number?: string
          order_id?: string | null
          original_id?: string | null
          seq?: number
          snapshot?: Json
          stripe_ref?: string | null
          total_minor?: number
          user_id?: string
          verify_token?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "billing_documents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "billing_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_documents_original_id_fkey"
            columns: ["original_id"]
            isOneToOne: false
            referencedRelation: "billing_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_orders: {
        Row: {
          amount_minor: number
          consent_at: string
          consent_text: string
          created_at: string
          credits: number
          currency: string
          id: string
          immediate_access_consent: boolean
          interval: Database["public"]["Enums"]["billing_interval"] | null
          kind: string
          livemode: boolean
          pack_id: string | null
          paid_at: string | null
          payment_ref: string | null
          plan_id: Database["public"]["Enums"]["plan_id"] | null
          receipt_url: string | null
          status: string
          stripe_session_id: string | null
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          consent_at: string
          consent_text: string
          created_at?: string
          credits?: number
          currency?: string
          id?: string
          immediate_access_consent: boolean
          interval?: Database["public"]["Enums"]["billing_interval"] | null
          kind: string
          livemode?: boolean
          pack_id?: string | null
          paid_at?: string | null
          payment_ref?: string | null
          plan_id?: Database["public"]["Enums"]["plan_id"] | null
          receipt_url?: string | null
          status?: string
          stripe_session_id?: string | null
          terms_version: string
          user_id: string
        }
        Update: {
          amount_minor?: number
          consent_at?: string
          consent_text?: string
          created_at?: string
          credits?: number
          currency?: string
          id?: string
          immediate_access_consent?: boolean
          interval?: Database["public"]["Enums"]["billing_interval"] | null
          kind?: string
          livemode?: boolean
          pack_id?: string | null
          paid_at?: string | null
          payment_ref?: string | null
          plan_id?: Database["public"]["Enums"]["plan_id"] | null
          receipt_url?: string | null
          status?: string
          stripe_session_id?: string | null
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      legal_consents: {
        Row: {
          accepted_at: string
          consent_text: string
          id: string
          ip: string | null
          locale: string
          privacy_version: string
          source: string
          terms_version: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          consent_text: string
          id?: string
          ip?: string | null
          locale: string
          privacy_version: string
          source: string
          terms_version: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          consent_text?: string
          id?: string
          ip?: string | null
          locale?: string
          privacy_version?: string
          source?: string
          terms_version?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      order_consents: {
        Row: {
          consent_checked: boolean
          consent_text: string
          consent_text_version: string
          consented_at: string
          created_at: string
          ip: string | null
          locale: string
          order_id: string
          terms_version: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_checked: boolean
          consent_text: string
          consent_text_version: string
          consented_at: string
          created_at?: string
          ip?: string | null
          locale: string
          order_id: string
          terms_version: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          consent_checked?: boolean
          consent_text?: string
          consent_text_version?: string
          consented_at?: string
          created_at?: string
          ip?: string | null
          locale?: string
          order_id?: string
          terms_version?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_consents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "billing_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_first_use: {
        Row: {
          captured_at: string | null
          credits_spent: number | null
          first_used_at: string
          generation_id: string
          model_slug: string | null
          order_id: string
          recorded_at: string
          tool: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string | null
          credits_spent?: number | null
          first_used_at: string
          generation_id: string
          model_slug?: string | null
          order_id: string
          recorded_at?: string
          tool?: string | null
          user_id: string
        }
        Update: {
          captured_at?: string | null
          credits_spent?: number | null
          first_used_at?: string
          generation_id?: string
          model_slug?: string | null
          order_id?: string
          recorded_at?: string
          tool?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_first_use_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "billing_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_profiles: {
        Row: {
          company_address: string | null
          company_name: string | null
          country: string | null
          full_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_address?: string | null
          company_name?: string | null
          country?: string | null
          full_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_address?: string | null
          company_name?: string | null
          country?: string | null
          full_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_reminders: {
        Row: {
          id: string
          kind: string
          ref: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          ref: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          ref?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      brand_kits: {
        Row: {
          body_font: string | null
          colors: string[]
          heading_font: string | null
          logo_asset_id: string | null
          name: string
          tone: string
          updated_at: string
          use_in_prompts: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_font?: string | null
          colors?: string[]
          heading_font?: string | null
          logo_asset_id?: string | null
          name?: string
          tone?: string
          updated_at?: string
          use_in_prompts?: boolean
          user_id: string
        }
        Update: {
          body_font?: string | null
          colors?: string[]
          heading_font?: string | null
          logo_asset_id?: string | null
          name?: string
          tone?: string
          updated_at?: string
          use_in_prompts?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_kits_logo_asset_id_fkey"
            columns: ["logo_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      character_images: {
        Row: {
          asset_id: string | null
          character_id: string
          created_at: string
          id: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          character_id: string
          created_at?: string
          id?: string
          storage_path: string
          user_id: string
        }
        Update: {
          asset_id?: string | null
          character_id?: string
          created_at?: string
          id?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_images_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_images_character_id_fkey"
            columns: ["character_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["id"]
          },
        ]
      }
      characters: {
        Row: {
          consent_at: string
          cover_path: string | null
          created_at: string
          description: string | null
          generation_id: string | null
          handle: string
          id: string
          name: string
          status: Database["public"]["Enums"]["character_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_at: string
          cover_path?: string | null
          created_at?: string
          description?: string | null
          generation_id?: string | null
          handle: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["character_status"]
          user_id: string
        }
        Update: {
          consent_at?: string
          cover_path?: string | null
          created_at?: string
          description?: string | null
          generation_id?: string | null
          handle?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["character_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "characters_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          generation_id: string
          hidden: boolean
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          generation_id: string
          hidden?: boolean
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          generation_id?: string
          hidden?: boolean
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          applies_to: string
          code: string
          created_at: string
          expires_at: string | null
          max_uses: number | null
          percent_off: number
          show_banner: boolean
          stripe_coupon_id: string | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          applies_to?: string
          code: string
          created_at?: string
          expires_at?: string | null
          max_uses?: number | null
          percent_off: number
          show_banner?: boolean
          stripe_coupon_id?: string | null
          uses?: number
        }
        Update: {
          active?: boolean
          applies_to?: string
          code?: string
          created_at?: string
          expires_at?: string | null
          max_uses?: number | null
          percent_off?: number
          show_banner?: boolean
          stripe_coupon_id?: string | null
          uses?: number
        }
        Relationships: []
      }
      credit_holds: {
        Row: {
          amount: number
          created_at: string
          generation_id: string
          id: string
          settled_at: string | null
          status: Database["public"]["Enums"]["hold_status"]
          trial_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          generation_id: string
          id?: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["hold_status"]
          trial_amount?: number
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          generation_id?: string
          id?: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["hold_status"]
          trial_amount?: number
          user_id?: string
        }
        Relationships: []
      }
      db_backups: {
        Row: { id: string; created_at: string; finished_at: string | null; trigger: string; ok: boolean | null; object_key: string | null; bytes: number | null; tables: number | null; rows: number | null; sha256: string | null; key_source: string | null; restore_ok: boolean | null; restore_ms: number | null; restore_detail: Json | null; error: string | null }
        Insert: { id?: string; created_at?: string; finished_at?: string | null; trigger?: string; ok?: boolean | null; object_key?: string | null; bytes?: number | null; tables?: number | null; rows?: number | null; sha256?: string | null; key_source?: string | null; restore_ok?: boolean | null; restore_ms?: number | null; restore_detail?: Json | null; error?: string | null }
        Update: { id?: string; created_at?: string; finished_at?: string | null; trigger?: string; ok?: boolean | null; object_key?: string | null; bytes?: number | null; tables?: number | null; rows?: number | null; sha256?: string | null; key_source?: string | null; restore_ok?: boolean | null; restore_ms?: number | null; restore_detail?: Json | null; error?: string | null }
        Relationships: []
      }
      job_requests: {
        Row: { job: string; requested_at: string; requested_by: string | null }
        Insert: { job: string; requested_at?: string; requested_by?: string | null }
        Update: { job?: string; requested_at?: string; requested_by?: string | null }
        Relationships: []
      }
      ops_usage_samples: {
        Row: { taken_at: string; data: Json }
        Insert: { taken_at?: string; data: Json }
        Update: { taken_at?: string; data?: Json }
        Relationships: []
      }
      job_runs: {
        Row: { job: string; last_started_at: string | null; last_finished_at: string | null; last_ok: boolean | null; last_result: Json | null; runs: number }
        Insert: { job: string; last_started_at?: string | null; last_finished_at?: string | null; last_ok?: boolean | null; last_result?: Json | null; runs?: number }
        Update: { job?: string; last_started_at?: string | null; last_finished_at?: string | null; last_ok?: boolean | null; last_result?: Json | null; runs?: number }
        Relationships: []
      }
      credit_trials: {
        Row: {
          amount: number
          device_id: string | null
          email_canon: string
          expired_amount: number | null
          expired_at: string | null
          expires_at: string
          granted_at: string
          ip: unknown
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          device_id?: string | null
          email_canon: string
          expired_amount?: number | null
          expired_at?: string | null
          expires_at: string
          granted_at?: string
          ip?: unknown
          user_id: string
        }
        Update: {
          amount?: number
          device_id?: string | null
          email_canon?: string
          expired_amount?: number | null
          expired_at?: string | null
          expires_at?: string
          granted_at?: string
          ip?: unknown
          user_id?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          actor_id: string | null
          amount: number
          balance_after: number
          created_at: string
          description: string
          id: string
          kind: Database["public"]["Enums"]["ledger_kind"]
          ref: string | null
          status: Database["public"]["Enums"]["ledger_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          balance_after: number
          created_at?: string
          description: string
          id?: string
          kind: Database["public"]["Enums"]["ledger_kind"]
          ref?: string | null
          status?: Database["public"]["Enums"]["ledger_status"]
          user_id: string
        }
        Update: {
          actor_id?: string | null
          amount?: number
          balance_after?: number
          created_at?: string
          description?: string
          id?: string
          kind?: Database["public"]["Enums"]["ledger_kind"]
          ref?: string | null
          status?: Database["public"]["Enums"]["ledger_status"]
          user_id?: string
        }
        Relationships: []
      }
      feature_flags: {
        Row: {
          description: string | null
          enabled: boolean
          key: string
          rollout_pct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          enabled?: boolean
          key: string
          rollout_pct?: number
          updated_at?: string
        }
        Update: {
          description?: string | null
          enabled?: boolean
          key?: string
          rollout_pct?: number
          updated_at?: string
        }
        Relationships: []
      }
      folders: {
        Row: {
          created_at: string
          id: string
          name: string
          parent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          followee_id: string
          follower_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followee_id: string
          follower_id: string
        }
        Update: {
          created_at?: string
          followee_id?: string
          follower_id?: string
        }
        Relationships: []
      }
      generations: {
        Row: {
          cost: number
          created_at: string
          deadline_at: string | null
          deleted_at: string | null
          error: string | null
          external_id: string | null
          favorite: boolean
          finished_at: string | null
          finishing_at: string | null
          id: string
          inputs: Json
          last_polled_at: string | null
          likes_count: number
          model_slug: string | null
          negative_prompt: string | null
          outputs: Json
          params: Json
          progress: number
          project_id: string | null
          prompt: string
          provider_id: string | null
          provider_meta: Json
          provider_model: string | null
          provider_usd: number
          published: boolean
          refunded: boolean
          spend_day: string | null
          spend_provider: string | null
          spend_usd: number
          started_at: string | null
          status: Database["public"]["Enums"]["gen_status"]
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost: number
          created_at?: string
          deadline_at?: string | null
          deleted_at?: string | null
          error?: string | null
          external_id?: string | null
          favorite?: boolean
          finished_at?: string | null
          finishing_at?: string | null
          id?: string
          inputs?: Json
          last_polled_at?: string | null
          likes_count?: number
          model_slug?: string | null
          negative_prompt?: string | null
          outputs?: Json
          params?: Json
          progress?: number
          project_id?: string | null
          prompt?: string
          provider_id?: string | null
          provider_meta?: Json
          provider_model?: string | null
          provider_usd?: number
          published?: boolean
          refunded?: boolean
          spend_day?: string | null
          spend_provider?: string | null
          spend_usd?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["gen_status"]
          tool: string
          user_id: string
        }
        Update: {
          cost?: number
          created_at?: string
          deadline_at?: string | null
          deleted_at?: string | null
          error?: string | null
          external_id?: string | null
          favorite?: boolean
          finished_at?: string | null
          finishing_at?: string | null
          id?: string
          inputs?: Json
          last_polled_at?: string | null
          likes_count?: number
          model_slug?: string | null
          negative_prompt?: string | null
          outputs?: Json
          params?: Json
          progress?: number
          project_id?: string | null
          prompt?: string
          provider_id?: string | null
          provider_meta?: Json
          provider_model?: string | null
          provider_usd?: number
          published?: boolean
          refunded?: boolean
          spend_day?: string | null
          spend_provider?: string | null
          spend_usd?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["gen_status"]
          tool?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "generations_model_slug_fkey"
            columns: ["model_slug"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "generations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generations_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_usd: number
          created_at: string
          description: string
          id: string
          number: string
          pdf_url: string | null
          status: string
          stripe_invoice_id: string | null
          tax_usd: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_usd: number
          created_at?: string
          description: string
          id?: string
          number: string
          pdf_url?: string | null
          status: string
          stripe_invoice_id?: string | null
          tax_usd?: number
          user_id: string
        }
        Update: {
          amount_usd?: number
          created_at?: string
          description?: string
          id?: string
          number?: string
          pdf_url?: string | null
          status?: string
          stripe_invoice_id?: string | null
          tax_usd?: number
          user_id?: string
        }
        Relationships: []
      }
      likes: {
        Row: {
          created_at: string
          generation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generation_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          generation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      model_routes: {
        Row: {
          enabled: boolean
          id: string
          model_slug: string
          priority: number
          provider_id: string
          provider_model: string
          provider_model_with_image: string | null
          updated_at: string
          versioned: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: string
          model_slug: string
          priority?: number
          provider_id: string
          provider_model: string
          provider_model_with_image?: string | null
          updated_at?: string
          versioned?: boolean
        }
        Update: {
          enabled?: boolean
          id?: string
          model_slug?: string
          priority?: number
          provider_id?: string
          provider_model?: string
          provider_model_with_image?: string | null
          updated_at?: string
          versioned?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "model_routes_model_slug_fkey"
            columns: ["model_slug"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "model_routes_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      models: {
        Row: {
          coming_soon: boolean
          enabled: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          meta: Json
          name: string
          provider_id: string
          provider_model: string | null
          slug: string
          sort: number
          tags: string[]
        }
        ComputedFields: never
        Insert: {
          coming_soon?: boolean
          enabled?: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          meta?: Json
          name: string
          provider_id: string
          provider_model?: string | null
          slug: string
          sort?: number
          tags?: string[]
        }
        Update: {
          coming_soon?: boolean
          enabled?: boolean
          kind?: Database["public"]["Enums"]["media_kind"]
          meta?: Json
          name?: string
          provider_id?: string
          provider_model?: string | null
          slug?: string
          sort?: number
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "models_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          href: string | null
          id: string
          kind: string
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          kind: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          kind?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          boost_included: boolean
          commercial_use: boolean
          concurrency: number
          daily_free_credits: number
          features: Json
          id: Database["public"]["Enums"]["plan_id"]
          max_resolution: string
          monthly_credits: number
          name: Json
          price_month_usd: number
          price_year_usd: number
          seats: number
          sort: number
          stripe_price_month: string | null
          stripe_price_year: string | null
          tagline: Json
          watermark: boolean
        }
        ComputedFields: never
        Insert: {
          boost_included?: boolean
          commercial_use?: boolean
          concurrency: number
          daily_free_credits?: number
          features?: Json
          id: Database["public"]["Enums"]["plan_id"]
          max_resolution: string
          monthly_credits: number
          name: Json
          price_month_usd: number
          price_year_usd: number
          seats?: number
          sort?: number
          stripe_price_month?: string | null
          stripe_price_year?: string | null
          tagline?: Json
          watermark?: boolean
        }
        Update: {
          boost_included?: boolean
          commercial_use?: boolean
          concurrency?: number
          daily_free_credits?: number
          features?: Json
          id?: Database["public"]["Enums"]["plan_id"]
          max_resolution?: string
          monthly_credits?: number
          name?: Json
          price_month_usd?: number
          price_year_usd?: number
          seats?: number
          sort?: number
          stripe_price_month?: string | null
          stripe_price_year?: string | null
          tagline?: Json
          watermark?: boolean
        }
        Relationships: []
      }
      preset_categories: {
        Row: {
          id: string
          name: Json
          sort: number
        }
        ComputedFields: never
        Insert: {
          id: string
          name: Json
          sort?: number
        }
        Update: {
          id?: string
          name?: Json
          sort?: number
        }
        Relationships: []
      }
      presets: {
        Row: {
          category_id: string
          description: Json
          enabled: boolean
          featured: boolean
          hidden_prompt: string
          is_new: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          models: string[]
          name: Json
          popularity: number
          preview_path: string | null
          slug: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          category_id: string
          description?: Json
          enabled?: boolean
          featured?: boolean
          hidden_prompt: string
          is_new?: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          models?: string[]
          name: Json
          popularity?: number
          preview_path?: string | null
          slug: string
          sort?: number
        }
        Update: {
          category_id?: string
          description?: Json
          enabled?: boolean
          featured?: boolean
          hidden_prompt?: string
          is_new?: boolean
          kind?: Database["public"]["Enums"]["media_kind"]
          models?: string[]
          name?: Json
          popularity?: number
          preview_path?: string | null
          slug?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "presets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "preset_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_rules: {
        Row: {
          active: boolean
          credits_per_unit: number
          id: string
          model_slug: string | null
          multipliers: Json
          provider_usd_per_unit: number
          tool: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          credits_per_unit: number
          id?: string
          model_slug?: string | null
          multipliers?: Json
          provider_usd_per_unit?: number
          tool: string
          unit: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          credits_per_unit?: number
          id?: string
          model_slug?: string | null
          multipliers?: Json
          provider_usd_per_unit?: number
          tool?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_rules_model_slug_fkey"
            columns: ["model_slug"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["slug"]
          },
        ]
      }
      product_ads: {
        Row: {
          advancing_until: string | null
          aspect: string
          brief: string
          compose_started_at: string | null
          created_at: string
          endcard_asset_id: string | null
          error: string | null
          id: string
          locale: string
          music: Json
          outputs: Json
          product_asset_ids: string[]
          quote: number
          shots: Json
          status: string
          tier: string
          title: string
          updated_at: string
          user_id: string
          watermark: boolean
        }
        ComputedFields: never
        Insert: {
          advancing_until?: string | null
          aspect?: string
          brief?: string
          compose_started_at?: string | null
          created_at?: string
          endcard_asset_id?: string | null
          error?: string | null
          id?: string
          locale?: string
          music?: Json
          outputs?: Json
          product_asset_ids?: string[]
          quote?: number
          shots?: Json
          status?: string
          tier?: string
          title: string
          updated_at?: string
          user_id: string
          watermark?: boolean
        }
        Update: {
          advancing_until?: string | null
          aspect?: string
          brief?: string
          compose_started_at?: string | null
          created_at?: string
          endcard_asset_id?: string | null
          error?: string | null
          id?: string
          locale?: string
          music?: Json
          outputs?: Json
          product_asset_ids?: string[]
          quote?: number
          shots?: Json
          status?: string
          tier?: string
          title?: string
          updated_at?: string
          user_id?: string
          watermark?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "product_ads_endcard_asset_id_fkey"
            columns: ["endcard_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string
          created_at: string
          deletion_requested_at: string | null
          display_name: string
          is_public: boolean
          links: Json
          locale: string
          onboarded_at: string | null
          preferences: Json
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          bio?: string
          created_at?: string
          deletion_requested_at?: string | null
          display_name?: string
          is_public?: boolean
          links?: Json
          locale?: string
          onboarded_at?: string | null
          preferences?: Json
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          avatar_path?: string | null
          bio?: string
          created_at?: string
          deletion_requested_at?: string | null
          display_name?: string
          is_public?: boolean
          links?: Json
          locale?: string
          onboarded_at?: string | null
          preferences?: Json
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      project_members: {
        Row: {
          accepted: boolean
          email: string
          invited_at: string
          project_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted?: boolean
          email: string
          invited_at?: string
          project_id: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string | null
        }
        Update: {
          accepted?: boolean
          email?: string
          invited_at?: string
          project_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          cover_path: string | null
          created_at: string
          data: Json
          description: string | null
          id: string
          kind: Database["public"]["Enums"]["project_kind"]
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cover_path?: string | null
          created_at?: string
          data?: Json
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["project_kind"]
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_path?: string | null
          created_at?: string
          data?: Json
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["project_kind"]
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      providers: {
        Row: {
          config: Json
          enabled: boolean
          id: string
          last_error: string | null
          last_error_at: string | null
          name: string
          unavailable_until: string | null
        }
        ComputedFields: never
        Insert: {
          config?: Json
          enabled?: boolean
          id: string
          last_error?: string | null
          last_error_at?: string | null
          name: string
          unavailable_until?: string | null
        }
        Update: {
          config?: Json
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          name?: string
          unavailable_until?: string | null
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          credits_awarded: number
          id: string
          referred_id: string | null
          referrer_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          credits_awarded?: number
          id?: string
          referred_id?: string | null
          referrer_id: string
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          credits_awarded?: number
          id?: string
          referred_id?: string | null
          referrer_id?: string
          status?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          generation_id: string | null
          id: string
          reason: string
          reporter_id: string | null
          resolved_by: string | null
          status: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          generation_id?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          resolved_by?: string | null
          status?: string
          target_user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          generation_id?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          resolved_by?: string | null
          status?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_events: {
        Row: {
          allowed: boolean
          created_at: string
          device_id: string | null
          id: string
          ip: unknown
          method: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          allowed: boolean
          created_at?: string
          device_id?: string | null
          id?: string
          ip?: unknown
          method: string
          user_id?: string | null
        }
        Update: {
          allowed?: boolean
          created_at?: string
          device_id?: string | null
          id?: string
          ip?: unknown
          method?: string
          user_id?: string | null
        }
        Relationships: []
      }
      onboarding_answers: {
        Row: {
          user_id: string
          usage: string | null
          goal: string | null
          experience: string | null
          interests: string[]
          heard_from: string | null
          heard_ai: string | null
          pain: string | null
          username_changed: boolean
          skipped_steps: string[]
          skipped_all: boolean
          locale: string | null
          completed_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          usage?: string | null
          goal?: string | null
          experience?: string | null
          interests?: string[]
          heard_from?: string | null
          heard_ai?: string | null
          pain?: string | null
          username_changed?: boolean
          skipped_steps?: string[]
          skipped_all?: boolean
          locale?: string | null
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          usage?: string | null
          goal?: string | null
          experience?: string | null
          interests?: string[]
          heard_from?: string | null
          heard_ai?: string | null
          pain?: string | null
          username_changed?: boolean
          skipped_steps?: string[]
          skipped_all?: boolean
          locale?: string | null
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          id: string
          user_id: string
          stars: number
          text: string | null
          display_name: string
          role: string | null
          consent: boolean
          status: string
          reward_given: boolean
          locale: string | null
          source: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          stars: number
          text?: string | null
          display_name: string
          role?: string | null
          consent?: boolean
          status?: string
          reward_given?: boolean
          locale?: string | null
          source?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          stars?: number
          text?: string | null
          display_name?: string
          role?: string | null
          consent?: boolean
          status?: string
          reward_given?: boolean
          locale?: string | null
          source?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      testimonial_prompts: {
        Row: {
          user_id: string
          last_gen_count: number
          shown_count: number
          last_shown_at: string
        }
        Insert: {
          user_id: string
          last_gen_count: number
          shown_count?: number
          last_shown_at?: string
        }
        Update: {
          user_id?: string
          last_gen_count?: number
          shown_count?: number
          last_shown_at?: string
        }
        Relationships: []
      }
      signup_sources: {
        Row: {
          user_id: string
          source: string
          medium: string | null
          campaign: string | null
          content: string | null
          term: string | null
          referrer_host: string | null
          landing_path: string | null
          method: string
          created_at: string
        }
        Insert: {
          user_id: string
          source: string
          medium?: string | null
          campaign?: string | null
          content?: string | null
          term?: string | null
          referrer_host?: string | null
          landing_path?: string | null
          method: string
          created_at?: string
        }
        Update: {
          user_id?: string
          source?: string
          medium?: string | null
          campaign?: string | null
          content?: string | null
          term?: string | null
          referrer_host?: string | null
          landing_path?: string | null
          method?: string
          created_at?: string
        }
        Relationships: []
      }
      spend_daily: {
        Row: {
          calls: number
          day: string
          provider: string
          updated_at: string
          usd: number
        }
        ComputedFields: never
        Insert: {
          calls?: number
          day: string
          provider: string
          updated_at?: string
          usd?: number
        }
        Update: {
          calls?: number
          day?: string
          provider?: string
          updated_at?: string
          usd?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          currency: string | null
          current_period_end: string
          extra_concurrency: number
          id: string
          internal: boolean
          interval: Database["public"]["Enums"]["billing_interval"]
          plan_id: Database["public"]["Enums"]["plan_id"]
          price_minor: number | null
          status: Database["public"]["Enums"]["sub_status"]
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_end: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string | null
          current_period_end: string
          extra_concurrency?: number
          id?: string
          internal?: boolean
          interval?: Database["public"]["Enums"]["billing_interval"]
          plan_id: Database["public"]["Enums"]["plan_id"]
          price_minor?: number | null
          status?: Database["public"]["Enums"]["sub_status"]
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string | null
          current_period_end?: string
          extra_concurrency?: number
          id?: string
          internal?: boolean
          interval?: Database["public"]["Enums"]["billing_interval"]
          plan_id?: Database["public"]["Enums"]["plan_id"]
          price_minor?: number | null
          status?: Database["public"]["Enums"]["sub_status"]
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      subtitle_tracks: {
        Row: {
          created_at: string
          cues: Json
          generation_id: string
          language: string
          source_asset_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cues?: Json
          generation_id: string
          language?: string
          source_asset_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          cues?: Json
          generation_id?: string
          language?: string
          source_asset_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subtitle_tracks_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: true
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subtitle_tracks_source_asset_id_fkey"
            columns: ["source_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assignee_id: string | null
          body: string
          category: string
          created_at: string
          email: string
          id: string
          messages: Json
          priority: string
          status: string
          subject: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          body: string
          category: string
          created_at?: string
          email: string
          id?: string
          messages?: Json
          priority?: string
          status?: string
          subject: string
          user_id?: string | null
        }
        Update: {
          assignee_id?: string | null
          body?: string
          category?: string
          created_at?: string
          email?: string
          id?: string
          messages?: Json
          priority?: string
          status?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          held: number
          last_daily_grant: string | null
          lifetime_spent: number
          trial_balance: number
          trial_expires_at: string | null
          trial_granted_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          held?: number
          last_daily_grant?: string | null
          lifetime_spent?: number
          trial_balance?: number
          trial_expires_at?: string | null
          trial_granted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          held?: number
          last_daily_grant?: string | null
          lifetime_spent?: number
          trial_balance?: number
          trial_expires_at?: string | null
          trial_granted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          attempts: number
          error: string | null
          event_id: string
          payload: Json | null
          processed_at: string | null
          provider: string
          received_at: string
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          error?: string | null
          event_id: string
          payload?: Json | null
          processed_at?: string | null
          provider: string
          received_at?: string
          status?: string
          type: string
        }
        Update: {
          attempts?: number
          error?: string | null
          event_id?: string
          payload?: Json | null
          processed_at?: string | null
          provider?: string
          received_at?: string
          status?: string
          type?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_spend: {
        Args: { p_day?: string; p_delta: number; p_provider: string }
        Returns: undefined
      }
      admin_grant_credits: {
        Args: {
          p_actor: string
          p_amount: number
          p_cap?: number
          p_reason: string
          p_user: string
        }
        Returns: {
          balance: number
          code: string
          granted_today: number
        }[]
      }
      admin_list_users: {
        Args: {
          p_page: number
          p_plan: string
          p_q: string
          p_role: string
          p_size: number
          p_status: string
        }
        Returns: {
          balance: number
          created_at: string
          display_name: string
          email: string
          id: string
          last_sign_in_at: string
          plan_id: Database["public"]["Enums"]["plan_id"]
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          total: number
          username: string
        }[]
      }
      admin_set_plan: {
        Args: {
          p_actor: string
          p_plan: Database["public"]["Enums"]["plan_id"]
          p_reason: string
          p_user: string
        }
        Returns: string
      }
      admin_set_status: {
        Args: {
          p_actor: string
          p_reason: string
          p_status: Database["public"]["Enums"]["user_status"]
          p_user: string
        }
        Returns: string
      }
      ai_user_spend_today: { Args: { p_user: string }; Returns: number }
      auth_cancel_email_change: { Args: { p_user: string }; Returns: boolean }
      auth_revoke_session: {
        Args: { p_session: string; p_user: string }
        Returns: boolean
      }
      auth_sessions_for: {
        Args: { p_user: string }
        Returns: {
          aal: string
          created_at: string
          id: string
          ip: string
          last_active_at: string
          user_agent: string
        }[]
      }
      capture_credits: { Args: { p_generation: string }; Returns: undefined }
      claim_generation_finish: { Args: { p_gen: string }; Returns: boolean }
      expire_trial_credits: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          first_time: boolean
          user_id: string
        }[]
      }
      finish_generation: {
        Args: {
          p_actual_usd: number
          p_assets: Json
          p_error: string
          p_gen: string
          p_outputs: Json
          p_status: Database["public"]["Enums"]["gen_status"]
        }
        Returns: boolean
      }
      grant_credits: {
        Args: {
          p_actor?: string
          p_amount: number
          p_description: string
          p_kind: Database["public"]["Enums"]["ledger_kind"]
          p_ref?: string
          p_user: string
        }
        Returns: number
      }
      grant_daily_credits: { Args: { p_user: string }; Returns: number }
      record_order_first_use: { Args: { p_user: string }; Returns: number }
      submit_testimonial: {
        Args: {
          p_user: string
          p_stars: number
          p_text: string | null
          p_name: string
          p_role: string | null
          p_consent: boolean
          p_locale: string
          p_source: string
          p_reward_on: boolean
          p_reward_amount: number
          p_reward_cap: number
          p_min_text?: number
        }
        Returns: { code: string; rewarded: number; id: string | null }[]
      }
      testimonial_prompt_due: {
        Args: { p_user: string; p_every?: number }
        Returns: boolean
      }
      testimonial_rewards_given: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      grant_trial_credits: {
        Args: {
          p_amount: number
          p_days: number
          p_email: string
          p_peer_limit?: number
          p_user: string
        }
        Returns: number
      }
      issue_billing_document: {
        Args: {
          p_currency: string
          p_kind: string
          p_livemode: boolean
          p_order: string
          p_original: string
          p_snapshot: Json
          p_stripe_ref: string
          p_total: number
          p_user: string
        }
        Returns: {
          currency: string
          id: string
          issued_at: string
          kind: string
          livemode: boolean
          number: string
          order_id: string | null
          original_id: string | null
          seq: number
          snapshot: Json
          stripe_ref: string | null
          total_minor: number
          user_id: string
          verify_token: string
          year: number
        }
        SetofOptions: {
          from: "*"
          to: "billing_documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_generation_submitted: {
        Args: {
          p_external: string
          p_gen: string
          p_meta: Json
          p_provider: string
          p_provider_model: string
        }
        Returns: undefined
      }
      backup_catalog: { Args: never; Returns: Json }
      backup_ddl: { Args: never; Returns: Json }
      backup_rows: { Args: { p_schema: string; p_table: string; p_offset: number; p_limit: number }; Returns: Json }
      ops_usage_snapshot: { Args: never; Returns: Json }
      ops_record_usage: { Args: never; Returns: Json }
      claim_job_run: {
        Args: { p_job: string; p_gap_minutes: number }
        Returns: boolean
      }
      finish_job_run: {
        Args: { p_job: string; p_ok: boolean; p_result: Json }
        Returns: undefined
      }
      provider_cooldown: {
        Args: { p_error: string; p_provider: string; p_seconds: number }
        Returns: undefined
      }
      raise_admin_alert: {
        Args: {
          p_dedupe: string
          p_details: Json
          p_kind: string
          p_severity: string
          p_title: string
        }
        Returns: string
      }
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_sec: number }
        Returns: boolean
      }
      release_credits: {
        Args: { p_generation: string; p_reason: string }
        Returns: undefined
      }
      revoke_purchase_credits: {
        Args: { p_amount: number; p_description: string; p_ref: string; p_user: string }
        Returns: number
      }
      reserve_credits: {
        Args: {
          p_amount: number
          p_description: string
          p_generation: string
          p_user: string
        }
        Returns: string
      }
      reserve_spend: {
        Args: { p_provider: string; p_usd: number }
        Returns: boolean
      }
      setting_numeric: { Args: { p_key: string }; Returns: number }
      signup_attempt: {
        Args: {
          p_device: string
          p_ip: unknown
          p_method: string
          p_user?: string
        }
        Returns: {
          allowed: boolean
          event_id: string
        }[]
      }
      signup_flagged: { Args: { p_user: string }; Returns: boolean }
      signup_link_user: {
        Args: { p_event: string; p_user: string }
        Returns: undefined
      }
      start_generation: {
        Args: {
          p_concurrency: number
          p_cost: number
          p_description: string
          p_inputs: Json
          p_model: string
          p_negative: string
          p_params: Json
          p_project: string
          p_prompt: string
          p_provider: string
          p_published: boolean
          p_timeout_sec: number
          p_tool: string
          p_usd: number
          p_user: string
        }
        Returns: {
          code: string
          generation_id: string
        }[]
      }
      update_generation_progress: {
        Args: {
          p_gen: string
          p_progress: number
          p_status: Database["public"]["Enums"]["gen_status"]
        }
        Returns: undefined
      }
      verify_billing_document: {
        Args: { p_token: string }
        Returns: {
          currency: string
          issued_at: string
          kind: string
          livemode: boolean
          number: string
          original_number: string
          total_minor: number
        }[]
      }
      webhook_claim: {
        Args: {
          p_event_id: string
          p_payload: Json
          p_provider: string
          p_type: string
        }
        Returns: string
      }
      webhook_finish: {
        Args: {
          p_error?: string
          p_event_id: string
          p_provider: string
          p_status: string
        }
        Returns: undefined
      }
    }
    Enums: {
      billing_interval: "month" | "year"
      character_status: "training" | "ready" | "failed"
      gen_status: "queued" | "running" | "succeeded" | "failed" | "canceled"
      hold_status: "held" | "captured" | "released"
      ledger_kind:
        | "purchase"
        | "subscription"
        | "spend"
        | "refund"
        | "referral"
        | "admin_adjust"
        | "bonus"
        | "daily_grant"
      ledger_status: "pending" | "settled" | "reversed"
      media_kind: "image" | "video" | "audio"
      member_role: "owner" | "edit" | "view"
      plan_id: "free" | "basic" | "pro" | "ultimate" | "business"
      project_kind: "general" | "marketing" | "film"
      sub_status: "active" | "trialing" | "past_due" | "canceled"
      user_role: "user" | "admin"
      user_status: "active" | "suspended" | "banned" | "deleted"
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
      billing_interval: ["month", "year"],
      character_status: ["training", "ready", "failed"],
      gen_status: ["queued", "running", "succeeded", "failed", "canceled"],
      hold_status: ["held", "captured", "released"],
      ledger_kind: [
        "purchase",
        "subscription",
        "spend",
        "refund",
        "referral",
        "admin_adjust",
        "bonus",
        "daily_grant",
      ],
      ledger_status: ["pending", "settled", "reversed"],
      media_kind: ["image", "video", "audio"],
      member_role: ["owner", "edit", "view"],
      plan_id: ["free", "basic", "pro", "ultimate", "business"],
      project_kind: ["general", "marketing", "film"],
      sub_status: ["active", "trialing", "past_due", "canceled"],
      user_role: ["user", "admin"],
      user_status: ["active", "suspended", "banned", "deleted"],
    },
  },
} as const
