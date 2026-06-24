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
      ai_actions: {
        Row: {
          action_type: string
          approval_state: string | null
          confidence: number | null
          created_at: string
          description: string | null
          id: string
          input: Json | null
          outcome: string | null
          output: Json | null
          page_id: string | null
          source: string | null
          user_id: string
          user_override: boolean | null
        }
        Insert: {
          action_type: string
          approval_state?: string | null
          confidence?: number | null
          created_at?: string
          description?: string | null
          id?: string
          input?: Json | null
          outcome?: string | null
          output?: Json | null
          page_id?: string | null
          source?: string | null
          user_id: string
          user_override?: boolean | null
        }
        Update: {
          action_type?: string
          approval_state?: string | null
          confidence?: number | null
          created_at?: string
          description?: string | null
          id?: string
          input?: Json | null
          outcome?: string | null
          output?: Json | null
          page_id?: string | null
          source?: string | null
          user_id?: string
          user_override?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_actions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      approvals: {
        Row: {
          action_type: string
          ai_reasoning: string | null
          confidence: number | null
          created_at: string
          id: string
          page_id: string
          payload: Json
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          risk_level: Database["public"]["Enums"]["risk_level"]
          status: Database["public"]["Enums"]["approval_status"]
          user_id: string
        }
        Insert: {
          action_type: string
          ai_reasoning?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          page_id: string
          payload: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"]
          status?: Database["public"]["Enums"]["approval_status"]
          user_id: string
        }
        Update: {
          action_type?: string
          ai_reasoning?: string | null
          confidence?: number | null
          created_at?: string
          id?: string
          page_id?: string
          payload?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"]
          status?: Database["public"]["Enums"]["approval_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          created_at: string
          description: string | null
          event_type: string
          id: string
          ip_address: string | null
          metadata: Json | null
          page_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          event_type: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          page_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          event_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          page_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      autopilot_configs: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          interval_minutes: number
          language: string
          last_error: string | null
          last_run_at: string | null
          next_run_at: string
          page_id: string
          tone: string
          topic: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          interval_minutes?: number
          language?: string
          last_error?: string | null
          last_run_at?: string | null
          next_run_at?: string
          page_id: string
          tone?: string
          topic: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          interval_minutes?: number
          language?: string
          last_error?: string | null
          last_run_at?: string | null
          next_run_at?: string
          page_id?: string
          tone?: string
          topic?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bulk_operation_items: {
        Row: {
          created_at: string
          error_code: string | null
          error_message: string | null
          fb_post_id: string
          id: string
          local_post_id: string | null
          operation_id: string
          processed_at: string | null
          retries: number
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          fb_post_id: string
          id?: string
          local_post_id?: string | null
          operation_id: string
          processed_at?: string | null
          retries?: number
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          fb_post_id?: string
          id?: string
          local_post_id?: string | null
          operation_id?: string
          processed_at?: string | null
          retries?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulk_operation_items_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "bulk_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      bulk_operations: {
        Row: {
          created_at: string
          error: string | null
          failed: number
          finished_at: string | null
          id: string
          op_type: string
          page_id: string | null
          payload: Json
          processed: number
          result: Json
          started_at: string | null
          status: string
          succeeded: number
          total: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          op_type: string
          page_id?: string | null
          payload?: Json
          processed?: number
          result?: Json
          started_at?: string | null
          status?: string
          succeeded?: number
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          op_type?: string
          page_id?: string | null
          payload?: Json
          processed?: number
          result?: Json
          started_at?: string | null
          status?: string
          succeeded?: number
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulk_operations_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          conversation_id?: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          ai_confidence: number | null
          ai_draft_reply: string | null
          author_fb_id: string | null
          author_name: string | null
          content: string
          created_at: string
          fb_comment_id: string | null
          id: string
          intent: string | null
          is_hidden: boolean | null
          is_spam: boolean | null
          language: string | null
          page_id: string
          post_id: string | null
          replied_at: string | null
          risk_level: Database["public"]["Enums"]["risk_level"] | null
          sentiment: Database["public"]["Enums"]["sentiment"] | null
        }
        Insert: {
          ai_confidence?: number | null
          ai_draft_reply?: string | null
          author_fb_id?: string | null
          author_name?: string | null
          content: string
          created_at?: string
          fb_comment_id?: string | null
          id?: string
          intent?: string | null
          is_hidden?: boolean | null
          is_spam?: boolean | null
          language?: string | null
          page_id: string
          post_id?: string | null
          replied_at?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"] | null
          sentiment?: Database["public"]["Enums"]["sentiment"] | null
        }
        Update: {
          ai_confidence?: number | null
          ai_draft_reply?: string | null
          author_fb_id?: string | null
          author_name?: string | null
          content?: string
          created_at?: string
          fb_comment_id?: string | null
          id?: string
          intent?: string | null
          is_hidden?: boolean | null
          is_spam?: boolean | null
          language?: string | null
          page_id?: string
          post_id?: string | null
          replied_at?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"] | null
          sentiment?: Database["public"]["Enums"]["sentiment"] | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_context: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          page_id: string
          turns: Json
          updated_at: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          page_id: string
          turns?: Json
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          page_id?: string
          turns?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_context_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      error_logs: {
        Row: {
          context: Json | null
          created_at: string
          id: string
          level: string
          message: string
          source: string
          stack: string | null
          url: string | null
          user_id: string | null
          workspace_id: string | null
        }
        Insert: {
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          message: string
          source: string
          stack?: string | null
          url?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          message?: string
          source?: string
          stack?: string | null
          url?: string | null
          user_id?: string | null
          workspace_id?: string | null
        }
        Relationships: []
      }
      facebook_connections: {
        Row: {
          access_token: string
          created_at: string
          fb_name: string | null
          fb_user_id: string
          id: string
          last_health_check: string | null
          last_refreshed_at: string | null
          page_token_expires_at: string | null
          scopes: string[] | null
          status: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          workspace_id: string | null
        }
        Insert: {
          access_token: string
          created_at?: string
          fb_name?: string | null
          fb_user_id: string
          id?: string
          last_health_check?: string | null
          last_refreshed_at?: string | null
          page_token_expires_at?: string | null
          scopes?: string[] | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string
          fb_name?: string | null
          fb_user_id?: string
          id?: string
          last_health_check?: string | null
          last_refreshed_at?: string | null
          page_token_expires_at?: string | null
          scopes?: string[] | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facebook_connections_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_sessions: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string | null
          fb_user_id: string
          granted_scopes: string[]
          last_refreshed_at: string
          token_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          created_at?: string
          expires_at?: string | null
          fb_user_id: string
          granted_scopes?: string[]
          last_refreshed_at?: string
          token_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string | null
          fb_user_id?: string
          granted_scopes?: string[]
          last_refreshed_at?: string
          token_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      fb_groups: {
        Row: {
          category: string | null
          country: string | null
          created_at: string
          fb_url: string
          id: string
          is_admin: boolean
          joined: boolean
          member_count: number | null
          name: string
          notes: string | null
          updated_at: string
          user_id: string
          workspace_id: string | null
        }
        Insert: {
          category?: string | null
          country?: string | null
          created_at?: string
          fb_url: string
          id?: string
          is_admin?: boolean
          joined?: boolean
          member_count?: number | null
          name: string
          notes?: string | null
          updated_at?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          category?: string | null
          country?: string | null
          created_at?: string
          fb_url?: string
          id?: string
          is_admin?: boolean
          joined?: boolean
          member_count?: number | null
          name?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: []
      }
      fb_page_posts: {
        Row: {
          caption: string | null
          comments_count: number
          created_at: string
          fb_post_id: string
          hashtags: string[]
          id: string
          impressions: number
          media_url: string | null
          page_id: string
          permalink: string | null
          post_type: string
          published_at: string | null
          raw_insights: Json
          reach: number
          reactions: number
          scheduled_at: string | null
          shares_count: number
          status: string
          synced_at: string
          thumbnail_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          caption?: string | null
          comments_count?: number
          created_at?: string
          fb_post_id: string
          hashtags?: string[]
          id?: string
          impressions?: number
          media_url?: string | null
          page_id: string
          permalink?: string | null
          post_type?: string
          published_at?: string | null
          raw_insights?: Json
          reach?: number
          reactions?: number
          scheduled_at?: string | null
          shares_count?: number
          status?: string
          synced_at?: string
          thumbnail_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          caption?: string | null
          comments_count?: number
          created_at?: string
          fb_post_id?: string
          hashtags?: string[]
          id?: string
          impressions?: number
          media_url?: string | null
          page_id?: string
          permalink?: string | null
          post_type?: string
          published_at?: string | null
          raw_insights?: Json
          reach?: number
          reactions?: number
          scheduled_at?: string | null
          shares_count?: number
          status?: string
          synced_at?: string
          thumbnail_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fb_page_posts_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      fb_post_archive: {
        Row: {
          analytics: Json
          archived_at: string
          caption: string | null
          created_at: string
          fb_post_id: string
          id: string
          media_refs: Json
          page_id: string
          snapshot: Json
          user_id: string
        }
        Insert: {
          analytics?: Json
          archived_at?: string
          caption?: string | null
          created_at?: string
          fb_post_id: string
          id?: string
          media_refs?: Json
          page_id: string
          snapshot?: Json
          user_id: string
        }
        Update: {
          analytics?: Json
          archived_at?: string
          caption?: string | null
          created_at?: string
          fb_post_id?: string
          id?: string
          media_refs?: Json
          page_id?: string
          snapshot?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fb_post_archive_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      group_post_drafts: {
        Row: {
          content: string
          created_at: string
          group_id: string
          id: string
          posted_at: string | null
          scheduled_for: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          group_id: string
          id?: string
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          group_id?: string
          id?: string
          posted_at?: string | null
          scheduled_for?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_post_drafts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "fb_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_credentials: {
        Row: {
          configured_by: string | null
          created_at: string
          id: string
          meta_app_id: string | null
          meta_app_secret: string | null
          meta_graph_version: string | null
          meta_redirect_uri: string | null
          meta_webhook_verify_token: string | null
          provider: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          configured_by?: string | null
          created_at?: string
          id?: string
          meta_app_id?: string | null
          meta_app_secret?: string | null
          meta_graph_version?: string | null
          meta_redirect_uri?: string | null
          meta_webhook_verify_token?: string | null
          provider?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          configured_by?: string | null
          created_at?: string
          id?: string
          meta_app_id?: string | null
          meta_app_secret?: string | null
          meta_graph_version?: string | null
          meta_redirect_uri?: string | null
          meta_webhook_verify_token?: string | null
          provider?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_credentials_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          ai_handled: boolean | null
          content: string
          conversation_id: string
          created_at: string
          direction: string
          fb_user_id: string | null
          id: string
          intent: string | null
          language: string | null
          needs_human: boolean | null
          page_id: string
          sentiment: Database["public"]["Enums"]["sentiment"] | null
          urgency: string | null
          user_name: string | null
        }
        Insert: {
          ai_handled?: boolean | null
          content: string
          conversation_id: string
          created_at?: string
          direction: string
          fb_user_id?: string | null
          id?: string
          intent?: string | null
          language?: string | null
          needs_human?: boolean | null
          page_id: string
          sentiment?: Database["public"]["Enums"]["sentiment"] | null
          urgency?: string | null
          user_name?: string | null
        }
        Update: {
          ai_handled?: boolean | null
          content?: string
          conversation_id?: string
          created_at?: string
          direction?: string
          fb_user_id?: string | null
          id?: string
          intent?: string | null
          language?: string | null
          needs_human?: boolean | null
          page_id?: string
          sentiment?: Database["public"]["Enums"]["sentiment"] | null
          urgency?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          metadata: Json | null
          read: boolean | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read?: boolean | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read?: boolean | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: []
      }
      page_intelligence: {
        Row: {
          audience_profile: Json | null
          brand_voice: Json | null
          competitor_pages: string[] | null
          created_at: string
          geographic_distribution: Json | null
          id: string
          language_distribution: Json | null
          last_scanned_at: string | null
          moderation_sensitivity: string | null
          page_id: string
          peak_hours: Json | null
          scan_status: string | null
          tone: string | null
          top_themes: string[] | null
          updated_at: string
        }
        Insert: {
          audience_profile?: Json | null
          brand_voice?: Json | null
          competitor_pages?: string[] | null
          created_at?: string
          geographic_distribution?: Json | null
          id?: string
          language_distribution?: Json | null
          last_scanned_at?: string | null
          moderation_sensitivity?: string | null
          page_id: string
          peak_hours?: Json | null
          scan_status?: string | null
          tone?: string | null
          top_themes?: string[] | null
          updated_at?: string
        }
        Update: {
          audience_profile?: Json | null
          brand_voice?: Json | null
          competitor_pages?: string[] | null
          created_at?: string
          geographic_distribution?: Json | null
          id?: string
          language_distribution?: Json | null
          last_scanned_at?: string | null
          moderation_sensitivity?: string | null
          page_id?: string
          peak_hours?: Json | null
          scan_status?: string | null
          tone?: string | null
          top_themes?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_intelligence_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: true
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          assistant_config: Json | null
          assistant_enabled: boolean | null
          category: string | null
          connection_id: string | null
          created_at: string
          fb_page_id: string
          follower_count: number | null
          id: string
          name: string
          page_access_token: string | null
          picture_url: string | null
          posting_timezone: string | null
          primary_language: string | null
          supported_languages: string[] | null
          updated_at: string
          user_id: string
          workspace_id: string | null
        }
        Insert: {
          assistant_config?: Json | null
          assistant_enabled?: boolean | null
          category?: string | null
          connection_id?: string | null
          created_at?: string
          fb_page_id: string
          follower_count?: number | null
          id?: string
          name: string
          page_access_token?: string | null
          picture_url?: string | null
          posting_timezone?: string | null
          primary_language?: string | null
          supported_languages?: string[] | null
          updated_at?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          assistant_config?: Json | null
          assistant_enabled?: boolean | null
          category?: string | null
          connection_id?: string | null
          created_at?: string
          fb_page_id?: string
          follower_count?: number | null
          id?: string
          name?: string
          page_access_token?: string | null
          picture_url?: string | null
          posting_timezone?: string | null
          primary_language?: string | null
          supported_languages?: string[] | null
          updated_at?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "facebook_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          actual_engagement: Json | null
          ai_generated: boolean | null
          ai_reasoning: string | null
          content: string
          created_at: string
          fb_post_id: string | null
          id: string
          language: string | null
          media_urls: string[] | null
          page_id: string
          predicted_engagement: number | null
          published_at: string | null
          risk_level: Database["public"]["Enums"]["risk_level"] | null
          risk_score: number | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["post_status"]
          target_audience: string | null
          trend_source: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_engagement?: Json | null
          ai_generated?: boolean | null
          ai_reasoning?: string | null
          content: string
          created_at?: string
          fb_post_id?: string | null
          id?: string
          language?: string | null
          media_urls?: string[] | null
          page_id: string
          predicted_engagement?: number | null
          published_at?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"] | null
          risk_score?: number | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          target_audience?: string | null
          trend_source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_engagement?: Json | null
          ai_generated?: boolean | null
          ai_reasoning?: string | null
          content?: string
          created_at?: string
          fb_post_id?: string | null
          id?: string
          language?: string | null
          media_urls?: string[] | null
          page_id?: string
          predicted_engagement?: number | null
          published_at?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"] | null
          risk_score?: number | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          target_audience?: string | null
          trend_source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          locale: string | null
          timezone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          locale?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          locale?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      trends: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          expires_at: string | null
          id: string
          language: string | null
          page_id: string | null
          region: string | null
          relevance_score: number | null
          source: string | null
          topic: string
          velocity: number | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          language?: string | null
          page_id?: string | null
          region?: string | null
          relevance_score?: number | null
          source?: string | null
          topic: string
          velocity?: number | null
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          language?: string | null
          page_id?: string | null
          region?: string | null
          relevance_score?: number | null
          source?: string | null
          topic?: string
          velocity?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "trends_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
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
      workspace_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: string
          status: string
          token: string
          workspace_id: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role?: string
          status?: string
          token?: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: string
          status?: string
          token?: string
          workspace_id?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          plan: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          plan?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          plan?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_workspace_member: {
        Args: { _user_id: string; _workspace_id: string }
        Returns: boolean
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      app_role: "admin" | "member" | "viewer"
      approval_status: "pending" | "approved" | "rejected" | "auto_approved"
      notification_type:
        | "approval_needed"
        | "high_risk"
        | "viral_opportunity"
        | "sentiment_spike"
        | "inbox_escalation"
        | "token_expiry"
        | "moderation"
        | "performance_win"
        | "system"
      post_status:
        | "draft"
        | "pending_approval"
        | "scheduled"
        | "published"
        | "failed"
        | "rejected"
      risk_level: "low" | "medium" | "high" | "critical"
      sentiment: "positive" | "neutral" | "negative" | "mixed"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "member", "viewer"],
      approval_status: ["pending", "approved", "rejected", "auto_approved"],
      notification_type: [
        "approval_needed",
        "high_risk",
        "viral_opportunity",
        "sentiment_spike",
        "inbox_escalation",
        "token_expiry",
        "moderation",
        "performance_win",
        "system",
      ],
      post_status: [
        "draft",
        "pending_approval",
        "scheduled",
        "published",
        "failed",
        "rejected",
      ],
      risk_level: ["low", "medium", "high", "critical"],
      sentiment: ["positive", "neutral", "negative", "mixed"],
    },
  },
} as const
