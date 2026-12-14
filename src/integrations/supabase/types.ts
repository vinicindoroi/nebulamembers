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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          ip: string | null
          metadata: Json | null
          target: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          target?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json | null
          target?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      categories: {
        Row: {
          color: string | null
          created_at: string
          icon: string | null
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          content: string
          course_id: string | null
          created_at: string
          id: string
          image_url: string | null
          lesson_id: string | null
          post_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          course_id?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          lesson_id?: string | null
          post_id: string
          status?: string
          user_id: string
        }
        Update: {
          content?: string
          course_id?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          lesson_id?: string | null
          post_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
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
      community_stories: {
        Row: {
          content: string
          created_at: string
          gradient: string
          id: string
          image_url: string | null
          user_avatar: string
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          gradient: string
          id?: string
          image_url?: string | null
          user_avatar: string
          user_id: string
          user_name: string
        }
        Update: {
          content?: string
          created_at?: string
          gradient?: string
          id?: string
          image_url?: string | null
          user_avatar?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      content_passwords: {
        Row: {
          password_hash: string
          target_id: string
          target_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          password_hash: string
          target_id: string
          target_type: string
          updated_at?: string
        }
        Update: {
          password_hash?: string
          target_id?: string
          target_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      content_unlocks: {
        Row: {
          target_id: string
          target_type: string
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          target_id: string
          target_type: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          target_id?: string
          target_type?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          expires_at: string | null
          id: string
          kind: string
          max_uses: number | null
          uses: number
          value: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          kind?: string
          max_uses?: number | null
          uses?: number
          value: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          kind?: string
          max_uses?: number | null
          uses?: number
          value?: number
        }
        Relationships: []
      }
      courses: {
        Row: {
          access_level: string
          access_levels: string[] | null
          banner_url: string | null
          category_id: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          gradient_from: string | null
          gradient_to: string | null
          id: string
          is_premium: boolean
          offer_id: string | null
          price: number | null
          status: string
          tag: string | null
          title: string
          title_visible: boolean
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          access_levels?: string[] | null
          banner_url?: string | null
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          gradient_from?: string | null
          gradient_to?: string | null
          id?: string
          is_premium?: boolean
          offer_id?: string | null
          price?: number | null
          status?: string
          tag?: string | null
          title: string
          title_visible?: boolean
        }
        Update: {
          access_level?: string
          access_levels?: string[] | null
          banner_url?: string | null
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          gradient_from?: string | null
          gradient_to?: string | null
          id?: string
          is_premium?: boolean
          offer_id?: string | null
          price?: number | null
          status?: string
          tag?: string | null
          title?: string
          title_visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "courses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          created_at: string
          email: string
          id: string
          mentorship: string
          name: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          mentorship: string
          name: string
          phone: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          mentorship?: string
          name?: string
          phone?: string
        }
        Relationships: []
      }
      forum_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_post_tags: {
        Row: {
          post_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          post_id: string
          tag_id: string
        }
        Update: {
          post_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_post_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "forum_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_posts: {
        Row: {
          content: string
          created_at: string
          id: string
          image_url: string | null
          is_service: boolean
          pinned: boolean
          service_price: string | null
          title: string
          updated_at: string
          user_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_service?: boolean
          pinned?: boolean
          service_price?: string | null
          title: string
          updated_at?: string
          user_id: string
          views?: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_service?: boolean
          pinned?: boolean
          service_price?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          views?: number
        }
        Relationships: []
      }
      forum_replies: {
        Row: {
          content: string
          created_at: string
          id: string
          image_url: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_tags: {
        Row: {
          color: string | null
          created_at: string
          icon: string | null
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          color?: string | null
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      funnel_events: {
        Row: {
          browser: string | null
          country: string | null
          created_at: string | null
          device_type: string | null
          event_type: string
          fbclid: string | null
          funnel_id: string | null
          gclid: string | null
          id: string
          ip_address: string | null
          metadata: Json | null
          node_id: string
          page_url: string | null
          referrer: string | null
          session_id: string | null
          ttclid: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          country?: string | null
          created_at?: string | null
          device_type?: string | null
          event_type: string
          fbclid?: string | null
          funnel_id?: string | null
          gclid?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          node_id: string
          page_url?: string | null
          referrer?: string | null
          session_id?: string | null
          ttclid?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Update: {
          browser?: string | null
          country?: string | null
          created_at?: string | null
          device_type?: string | null
          event_type?: string
          fbclid?: string | null
          funnel_id?: string | null
          gclid?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          node_id?: string
          page_url?: string | null
          referrer?: string | null
          session_id?: string | null
          ttclid?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "funnel_events_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "funnels"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      funnels: {
        Row: {
          created_at: string
          description: string | null
          edges: Json | null
          folder_id: string | null
          funnel_type: string
          id: string
          name: string
          nodes: Json | null
          organization_id: string | null
          tracking_token: string | null
          updated_at: string
          user_id: string
          viewport: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          edges?: Json | null
          folder_id?: string | null
          funnel_type?: string
          id?: string
          name: string
          nodes?: Json | null
          organization_id?: string | null
          tracking_token?: string | null
          updated_at?: string
          user_id: string
          viewport?: Json | null
        }
        Update: {
          created_at?: string
          description?: string | null
          edges?: Json | null
          folder_id?: string | null
          funnel_type?: string
          id?: string
          name?: string
          nodes?: Json | null
          organization_id?: string | null
          tracking_token?: string | null
          updated_at?: string
          user_id?: string
          viewport?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "funnels_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "funnel_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      generations: {
        Row: {
          created_at: string
          credits_used: number
          id: string
          model_id: string | null
          payload: Json | null
          status: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_used?: number
          id?: string
          model_id?: string | null
          payload?: Json | null
          status?: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          credits_used?: number
          id?: string
          model_id?: string | null
          payload?: Json | null
          status?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      global_settings: {
        Row: {
          id: string
          logo_url: string
          name: string
          primary_color: string
          restrict_to_leads: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          logo_url?: string
          name?: string
          primary_color?: string
          restrict_to_leads?: boolean
          updated_at?: string
        }
        Update: {
          id?: string
          logo_url?: string
          name?: string
          primary_color?: string
          restrict_to_leads?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      gurufucker_configs: {
        Row: {
          api_token: string
          funnel: NonNullable<Json>
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_token?: string
          funnel?: NonNullable<Json>
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          api_token?: string
          funnel?: NonNullable<Json>
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gurufucker_jobs: {
        Row: {
          active: boolean
          interval_sec: number
          last_run_at: string | null
          last_status: string | null
          next_run_at: string
          random_enabled: boolean
          random_max_sec: number
          random_min_sec: number
          remaining: number
          total: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          interval_sec?: number
          last_run_at?: string | null
          last_status?: string | null
          next_run_at?: string
          random_enabled?: boolean
          random_max_sec?: number
          random_min_sec?: number
          remaining?: number
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          interval_sec?: number
          last_run_at?: string | null
          last_status?: string | null
          next_run_at?: string
          random_enabled?: boolean
          random_max_sec?: number
          random_min_sec?: number
          remaining?: number
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gurufucker_logs: {
        Row: {
          amount_cents: number
          buyer_id: string | null
          currency: string
          error: string | null
          fired_at: string
          id: string
          ok: boolean
          order_id: string | null
          product_name: string | null
          source: string
          status_code: number | null
          step_index: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          buyer_id?: string | null
          currency?: string
          error?: string | null
          fired_at?: string
          id?: string
          ok: boolean
          order_id?: string | null
          product_name?: string | null
          source?: string
          status_code?: number | null
          step_index?: number
          user_id: string
        }
        Update: {
          amount_cents?: number
          buyer_id?: string | null
          currency?: string
          error?: string | null
          fired_at?: string
          id?: string
          ok?: boolean
          order_id?: string | null
          product_name?: string | null
          source?: string
          status_code?: number | null
          step_index?: number
          user_id?: string
        }
        Relationships: []
      }
      lesson_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          lesson_id: string
          mime_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number
          id?: string
          lesson_id: string
          mime_type?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          lesson_id?: string
          mime_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_attachments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_attachments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_attachments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_bookmarks: {
        Row: {
          created_at: string
          id: string
          label: string | null
          lesson_id: string
          time_seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          lesson_id: string
          time_seconds: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          lesson_id?: string
          time_seconds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_bookmarks_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_bookmarks_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_bookmarks_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string
          lesson_id: string
          resume_seconds: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          lesson_id: string
          resume_seconds?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string
          lesson_id?: string
          resume_seconds?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          content: string
          created_at: string
          id: string
          lesson_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          content: string
          created_at?: string
          id?: string
          lesson_id: string
          user_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          content?: string
          created_at?: string
          id?: string
          lesson_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_video_progress: {
        Row: {
          current_time: number
          duration: number | null
          lesson_id: string
          playback_rate: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_time?: number
          duration?: number | null
          lesson_id: string
          playback_rate?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          current_time?: number
          duration?: number | null
          lesson_id?: string
          playback_rate?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_video_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_video_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_video_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          access_level: string
          access_levels: string[] | null
          allow_download: boolean | null
          autoplay_next: boolean | null
          captions_url: string | null
          chapters: Json | null
          content: string | null
          course_id: string
          created_at: string
          default_playback_rate: number | null
          description: string | null
          duration: number | null
          duration_min: number | null
          id: string
          is_free: boolean
          is_premium: boolean
          module_id: string | null
          offer_id: string | null
          password_protected: boolean
          position: number
          poster_url: string | null
          title: string
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          access_levels?: string[] | null
          allow_download?: boolean | null
          autoplay_next?: boolean | null
          captions_url?: string | null
          chapters?: Json | null
          content?: string | null
          course_id: string
          created_at?: string
          default_playback_rate?: number | null
          description?: string | null
          duration?: number | null
          duration_min?: number | null
          id?: string
          is_free?: boolean
          is_premium?: boolean
          module_id?: string | null
          offer_id?: string | null
          password_protected?: boolean
          position?: number
          poster_url?: string | null
          title: string
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          access_level?: string
          access_levels?: string[] | null
          allow_download?: boolean | null
          autoplay_next?: boolean | null
          captions_url?: string | null
          chapters?: Json | null
          content?: string | null
          course_id?: string
          created_at?: string
          default_playback_rate?: number | null
          description?: string | null
          duration?: number | null
          duration_min?: number | null
          id?: string
          is_free?: boolean
          is_premium?: boolean
          module_id?: string | null
          offer_id?: string | null
          password_protected?: boolean
          position?: number
          poster_url?: string | null
          title?: string
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      mailmkt_configs: {
        Row: {
          default_from_email: string
          default_from_name: string
          default_reply_to: string
          resend_api_key: string
          updated_at: string
          user_id: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          default_from_email?: string
          default_from_name?: string
          default_reply_to?: string
          resend_api_key?: string
          updated_at?: string
          user_id: string
          webhook_secret?: string
        }
        Update: {
          default_from_email?: string
          default_from_name?: string
          default_reply_to?: string
          resend_api_key?: string
          updated_at?: string
          user_id?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "mailmkt_configs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_configs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mailmkt_enrollments: {
        Row: {
          created_at: string
          current_node_id: string | null
          flow_id: string
          id: string
          last_error: string | null
          next_run_at: string
          recipient_email: string
          recipient_name: string
          status: string
          steps_executed: number
          updated_at: string
          user_id: string
          variables: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_node_id?: string | null
          flow_id: string
          id?: string
          last_error?: string | null
          next_run_at?: string
          recipient_email: string
          recipient_name?: string
          status?: string
          steps_executed?: number
          updated_at?: string
          user_id: string
          variables?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          current_node_id?: string | null
          flow_id?: string
          id?: string
          last_error?: string | null
          next_run_at?: string
          recipient_email?: string
          recipient_name?: string
          status?: string
          steps_executed?: number
          updated_at?: string
          user_id?: string
          variables?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "mailmkt_enrollments_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "mailmkt_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mailmkt_flows: {
        Row: {
          active: boolean
          created_at: string
          description: string
          edges: NonNullable<Json>
          id: string
          name: string
          nodes: NonNullable<Json>
          trigger_event: string
          trigger_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          edges?: NonNullable<Json>
          id?: string
          name: string
          nodes?: NonNullable<Json>
          trigger_event?: string
          trigger_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          edges?: NonNullable<Json>
          id?: string
          name?: string
          nodes?: NonNullable<Json>
          trigger_event?: string
          trigger_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mailmkt_flows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_flows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mailmkt_logs: {
        Row: {
          enrollment_id: string | null
          error: string | null
          flow_id: string | null
          id: string
          ok: boolean
          recipient_email: string
          resend_id: string | null
          sent_at: string
          source: string
          status_code: number | null
          step_label: string | null
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enrollment_id?: string | null
          error?: string | null
          flow_id?: string | null
          id?: string
          ok: boolean
          recipient_email: string
          resend_id?: string | null
          sent_at?: string
          source?: string
          status_code?: number | null
          step_label?: string | null
          subject?: string
          user_id: string
        }
        Update: {
          enrollment_id?: string | null
          error?: string | null
          flow_id?: string | null
          id?: string
          ok?: boolean
          recipient_email?: string
          resend_id?: string | null
          sent_at?: string
          source?: string
          status_code?: number | null
          step_label?: string | null
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mailmkt_logs_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "mailmkt_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_logs_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "mailmkt_flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mailmkt_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_group_members: {
        Row: {
          created_at: string
          group_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          member_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "member_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_group_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_group_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_groups: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      member_offer_files: {
        Row: {
          created_at: string
          id: string
          name: string
          offer_id: string
          size: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          offer_id: string
          size: number
          storage_path: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          offer_id?: string
          size?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_offer_files_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "member_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      member_offers: {
        Row: {
          access_levels: string[]
          active: boolean
          created_at: string
          description: string
          id: string
          link_url: string | null
          links: NonNullable<Json>
          prompts: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          access_levels: string[]
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          link_url?: string | null
          links?: NonNullable<Json>
          prompts?: NonNullable<Json>
          title: string
        }
        Update: {
          access_levels?: string[]
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          link_url?: string | null
          links?: NonNullable<Json>
          prompts?: NonNullable<Json>
          title?: string
        }
        Relationships: []
      }
      member_reported_revenue: {
        Row: {
          amount_brl: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_brl: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_brl?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_reported_revenue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_reported_revenue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_tag_assignments: {
        Row: {
          created_at: string
          member_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          member_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_tag_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_tag_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "member_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      member_tags: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      mentor_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          start_time: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          start_time: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: []
      }
      mentor_blocked_slots: {
        Row: {
          created_at: string
          id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          starts_at: string
        }
        Update: {
          created_at?: string
          id?: string
          starts_at?: string
        }
        Relationships: []
      }
      mentor_booking_events: {
        Row: {
          booking_id: string
          by_admin: boolean
          created_at: string
          id: string
          kind: string
          new_starts_at: string | null
          old_starts_at: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          by_admin?: boolean
          created_at?: string
          id?: string
          kind: string
          new_starts_at?: string | null
          old_starts_at: string
          reason?: string | null
          user_id: string
        }
        Update: {
          booking_id?: string
          by_admin?: boolean
          created_at?: string
          id?: string
          kind?: string
          new_starts_at?: string | null
          old_starts_at?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "mentor_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_booking_links: {
        Row: {
          booking_id: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          updated_at?: string
          url: string
        }
        Update: {
          booking_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_booking_links_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "mentor_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_bookings: {
        Row: {
          change_reason: string | null
          created_at: string
          ends_at: string
          google_event_id: string | null
          id: string
          makeup_pending: boolean
          notes: string | null
          starts_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          change_reason?: string | null
          created_at?: string
          ends_at: string
          google_event_id?: string | null
          id?: string
          makeup_pending?: boolean
          notes?: string | null
          starts_at: string
          status?: string
          user_id: string
        }
        Update: {
          change_reason?: string | null
          created_at?: string
          ends_at?: string
          google_event_id?: string | null
          id?: string
          makeup_pending?: boolean
          notes?: string | null
          starts_at?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      mentor_call_feedback: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          rating: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          rating: number
          user_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_call_feedback_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "mentor_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_call_notes: {
        Row: {
          booking_id: string
          created_at: string
          summary: string
          tasks: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          summary?: string
          tasks?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          summary?: string
          tasks?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_call_notes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "mentor_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_extra_slots: {
        Row: {
          created_at: string
          id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          starts_at: string
        }
        Update: {
          created_at?: string
          id?: string
          starts_at?: string
        }
        Relationships: []
      }
      mentor_schedule_settings: {
        Row: {
          allowed_plans: string[]
          blocked_dates: string[]
          enabled: boolean
          id: number
          instructions: string | null
          max_days_ahead: number
          meeting_link: string | null
          min_notice_hours: number
          slot_minutes: number
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_plans?: string[]
          blocked_dates?: string[]
          enabled?: boolean
          id?: number
          instructions?: string | null
          max_days_ahead?: number
          meeting_link?: string | null
          min_notice_hours?: number
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Update: {
          allowed_plans?: string[]
          blocked_dates?: string[]
          enabled?: boolean
          id?: number
          instructions?: string | null
          max_days_ahead?: number
          meeting_link?: string | null
          min_notice_hours?: number
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      mentor_waitlist: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      modules: {
        Row: {
          access_level: string
          access_levels: string[] | null
          course_id: string
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          is_premium: boolean
          offer_id: string | null
          password_protected: boolean
          position: number
          title: string
          title_visible: boolean
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          access_levels?: string[] | null
          course_id: string
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_premium?: boolean
          offer_id?: string | null
          password_protected?: boolean
          position?: number
          title: string
          title_visible?: boolean
        }
        Update: {
          access_level?: string
          access_levels?: string[] | null
          course_id?: string
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_premium?: boolean
          offer_id?: string | null
          password_protected?: boolean
          position?: number
          title?: string
          title_visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modules_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      monitored_sites: {
        Row: {
          active: boolean
          check_interval_seconds: number
          created_at: string
          id: string
          label: string | null
          last_checked_at: string | null
          last_ok: boolean | null
          notify_email: boolean
          notify_push: boolean
          updated_at: string
          url: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          check_interval_seconds?: number
          created_at?: string
          id?: string
          label?: string | null
          last_checked_at?: string | null
          last_ok?: boolean | null
          notify_email?: boolean
          notify_push?: boolean
          updated_at?: string
          url: string
          workspace_id: string
        }
        Update: {
          active?: boolean
          check_interval_seconds?: number
          created_at?: string
          id?: string
          label?: string | null
          last_checked_at?: string | null
          last_ok?: boolean | null
          notify_email?: boolean
          notify_push?: boolean
          updated_at?: string
          url?: string
          workspace_id?: string
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          notification_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          audience: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          recipient_id: string | null
          scheduled_at: string | null
          sent_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          recipient_id?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          title: string
        }
        Update: {
          audience?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          recipient_id?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          title?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          active: boolean
          badge_text: string | null
          checkout_url: string
          created_at: string
          description: string | null
          id: string
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          badge_text?: string | null
          checkout_url?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          price?: number
        }
        Update: {
          active?: boolean
          badge_text?: string | null
          checkout_url?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          price?: number
        }
        Relationships: []
      }
      payment_reminders: {
        Row: {
          amount: number | null
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          label: string
          note: string | null
          paid_at: string | null
          unblocked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          due_date: string
          id?: string
          label?: string
          note?: string | null
          paid_at?: string | null
          unblocked_at?: string | null
          user_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          due_date?: string
          id?: string
          label?: string
          note?: string | null
          paid_at?: string | null
          unblocked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_settings: {
        Row: {
          accent_color: string
          autoplay_next: boolean
          block_devtools: boolean
          block_download: boolean
          block_right_click: boolean
          bookmarks_enabled: boolean
          controls_bg: string
          created_at: string
          id: string
          logo_url: string | null
          notes_enabled: boolean
          progress_color: string
          resume_playback: boolean
          speed_control: boolean
          updated_at: string
          watermark_enabled: boolean
          watermark_opacity: number
          watermark_position: string
          watermark_text: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          autoplay_next?: boolean
          block_devtools?: boolean
          block_download?: boolean
          block_right_click?: boolean
          bookmarks_enabled?: boolean
          controls_bg?: string
          created_at?: string
          id?: string
          logo_url?: string | null
          notes_enabled?: boolean
          progress_color?: string
          resume_playback?: boolean
          speed_control?: boolean
          updated_at?: string
          watermark_enabled?: boolean
          watermark_opacity?: number
          watermark_position?: string
          watermark_text?: string | null
        }
        Update: {
          accent_color?: string
          autoplay_next?: boolean
          block_devtools?: boolean
          block_download?: boolean
          block_right_click?: boolean
          bookmarks_enabled?: boolean
          controls_bg?: string
          created_at?: string
          id?: string
          logo_url?: string | null
          notes_enabled?: boolean
          progress_color?: string
          resume_playback?: boolean
          speed_control?: boolean
          updated_at?: string
          watermark_enabled?: boolean
          watermark_opacity?: number
          watermark_position?: string
          watermark_text?: string | null
        }
        Relationships: []
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          content: string
          created_at: string
          id: string
          image_url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      private_settings: {
        Row: {
          api_key: string
          deploy_hook_url: string
          gateway: string
          id: string
          min_password_len: number
          public_key: string
          require_2fa_admins: boolean
          sender: string
          smtp_host: string
          updated_at: string
          webhook_url: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string
          deploy_hook_url?: string
          gateway?: string
          id?: string
          min_password_len?: number
          public_key?: string
          require_2fa_admins?: boolean
          sender?: string
          smtp_host?: string
          updated_at?: string
          webhook_url?: string
        }
        Update: {
          api_key?: string
          deploy_hook_url?: string
          gateway?: string
          id?: string
          min_password_len?: number
          public_key?: string
          require_2fa_admins?: boolean
          sender?: string
          smtp_host?: string
          updated_at?: string
          webhook_url?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          instagram: string | null
          last_seen_at: string | null
          location: string | null
          phone: string | null
          plan: string | null
          status: string
          updated_at: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          instagram?: string | null
          last_seen_at?: string | null
          location?: string | null
          phone?: string | null
          plan?: string | null
          status?: string
          updated_at?: string
          xp?: number
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          instagram?: string | null
          last_seen_at?: string | null
          location?: string | null
          phone?: string | null
          plan?: string | null
          status?: string
          updated_at?: string
          xp?: number
        }
        Relationships: []
      }
      saved_posts: {
        Row: {
          created_at: string
          id: string
          post_id: string
          post_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          post_type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          post_type?: string
          user_id?: string
        }
        Relationships: []
      }
      stripe_lifetime_totals: {
        Row: {
          currency: string
          livemode: boolean
          orders: number
          revenue: number
          through_ts: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          currency: string
          livemode?: boolean
          orders?: number
          revenue?: number
          through_ts?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          currency?: string
          livemode?: boolean
          orders?: number
          revenue?: number
          through_ts?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_meta_account_settings: {
        Row: {
          account_id: string
          enabled: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          enabled?: boolean
          user_id: string
        }
        Update: {
          account_id?: string
          enabled?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_account_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_account_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_automation_conditions: {
        Row: {
          created_at: string
          id: string
          metric: string
          operator: string
          rule_id: string
          value: number
          value_max: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metric: string
          operator: string
          rule_id: string
          value: number
          value_max?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          metric?: string
          operator?: string
          rule_id?: string
          value?: number
          value_max?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_automation_conditions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "student_meta_automation_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_automation_rules: {
        Row: {
          action: string
          action_max_bid: number | null
          action_max_budget: number | null
          action_min_bid: number | null
          action_min_budget: number | null
          action_value: number | null
          action_value_type: string | null
          active: boolean
          active_from: string | null
          active_to: string | null
          ad_account_ids: string[]
          apply_to: string
          condition_level: string
          cooldown_minutes: number
          created_at: string
          daily_execution_limit: number | null
          frequency: string
          id: string
          last_run_at: string | null
          name: string
          name_filter: string | null
          next_run_at: string | null
          period: string
          simulation_mode: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          action_max_bid?: number | null
          action_max_budget?: number | null
          action_min_bid?: number | null
          action_min_budget?: number | null
          action_value?: number | null
          action_value_type?: string | null
          active?: boolean
          active_from?: string | null
          active_to?: string | null
          ad_account_ids?: string[]
          apply_to: string
          condition_level?: string
          cooldown_minutes?: number
          created_at?: string
          daily_execution_limit?: number | null
          frequency?: string
          id?: string
          last_run_at?: string | null
          name: string
          name_filter?: string | null
          next_run_at?: string | null
          period?: string
          simulation_mode?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          action?: string
          action_max_bid?: number | null
          action_max_budget?: number | null
          action_min_bid?: number | null
          action_min_budget?: number | null
          action_value?: number | null
          action_value_type?: string | null
          active?: boolean
          active_from?: string | null
          active_to?: string | null
          ad_account_ids?: string[]
          apply_to?: string
          condition_level?: string
          cooldown_minutes?: number
          created_at?: string
          daily_execution_limit?: number | null
          frequency?: string
          id?: string
          last_run_at?: string | null
          name?: string
          name_filter?: string | null
          next_run_at?: string | null
          period?: string
          simulation_mode?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_automation_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_automation_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_automation_runs: {
        Row: {
          error_detail: string | null
          executed_at: string
          id: string
          objects_affected: NonNullable<Json>
          objects_evaluated: number
          result: string
          rule_id: string
          simulated: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          error_detail?: string | null
          executed_at?: string
          id?: string
          objects_affected?: NonNullable<Json>
          objects_evaluated?: number
          result: string
          rule_id: string
          simulated?: boolean
          user_id: string
        }
        Update: {
          error_detail?: string | null
          executed_at?: string
          id?: string
          objects_affected?: NonNullable<Json>
          objects_evaluated?: number
          result?: string
          rule_id?: string
          simulated?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_automation_runs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "student_meta_automation_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_automation_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_automation_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_automation_settings: {
        Row: {
          created_at: string
          emergency_pause: boolean
          global_daily_bid_change_limit: number | null
          global_daily_budget_change_limit: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emergency_pause?: boolean
          global_daily_bid_change_limit?: number | null
          global_daily_budget_change_limit?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          emergency_pause?: boolean
          global_daily_bid_change_limit?: number | null
          global_daily_budget_change_limit?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_automation_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_automation_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_connections: {
        Row: {
          app_id: string | null
          app_secret_ciphertext: string | null
          can_manage: boolean
          connected_at: string
          expires_at: string | null
          facebook_name: string
          facebook_user_id: string
          id: string
          token_ciphertext: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string | null
          app_secret_ciphertext?: string | null
          can_manage?: boolean
          connected_at?: string
          expires_at?: string | null
          facebook_name: string
          facebook_user_id?: string
          id?: string
          token_ciphertext: string
          user_id: string
        }
        Update: {
          app_id?: string | null
          app_secret_ciphertext?: string | null
          can_manage?: boolean
          connected_at?: string
          expires_at?: string | null
          facebook_name?: string
          facebook_user_id?: string
          id?: string
          token_ciphertext?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_oauth_states: {
        Row: {
          created_at: string
          expires_at: string
          redirect_uri: string
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          redirect_uri: string
          state_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          redirect_uri?: string
          state_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_oauth_states_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_oauth_states_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_reports: {
        Row: {
          cache_key: string
          expires_at: string
          report: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          expires_at: string
          report: NonNullable<Json>
          user_id: string
        }
        Update: {
          cache_key?: string
          expires_at?: string
          report?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_meta_table_prefs: {
        Row: {
          columns: NonNullable<Json>
          kind: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          columns?: NonNullable<Json>
          kind: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          columns?: NonNullable<Json>
          kind?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_meta_table_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_meta_table_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_stripe_alerts: {
        Row: {
          active: boolean
          code: string
          first_seen_at: string
          id: string
          last_seen_at: string
          message: string
          resolved_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message: string
          resolved_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          active?: boolean
          code?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message?: string
          resolved_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_stripe_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_stripe_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_stripe_connections: {
        Row: {
          account_name: string | null
          connected_at: string
          key_ciphertext: string
          key_last4: string
          livemode: boolean
          monitor_checked_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          connected_at?: string
          key_ciphertext: string
          key_last4: string
          livemode?: boolean
          monitor_checked_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string | null
          connected_at?: string
          key_ciphertext?: string
          key_last4?: string
          livemode?: boolean
          monitor_checked_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_stripe_sales_cache: {
        Row: {
          connection_version: string
          from_ts: number
          payload: NonNullable<Json>
          to_ts: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_version: string
          from_ts: number
          payload: NonNullable<Json>
          to_ts: number
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_version?: string
          from_ts?: number
          payload?: NonNullable<Json>
          to_ts?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_stripe_sales_cache_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_stripe_sales_cache_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_funnel_events: {
        Row: {
          amount: number | null
          click_id: string | null
          created_at: string
          currency: string | null
          funnel_id: string
          id: string
          ip: string | null
          is_bot: boolean
          metadata: Json | null
          referrer: string | null
          session_id: string
          step: string
          transaction_id: string | null
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          click_id?: string | null
          created_at?: string
          currency?: string | null
          funnel_id: string
          id?: string
          ip?: string | null
          is_bot?: boolean
          metadata?: Json | null
          referrer?: string | null
          session_id: string
          step: string
          transaction_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          workspace_id: string
        }
        Update: {
          amount?: number | null
          click_id?: string | null
          created_at?: string
          currency?: string | null
          funnel_id?: string
          id?: string
          ip?: string | null
          is_bot?: boolean
          metadata?: Json | null
          referrer?: string | null
          session_id?: string
          step?: string
          transaction_id?: string | null
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracker_funnel_events_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "tracker_funnels"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_funnel_steps: {
        Row: {
          created_at: string
          funnel_id: string
          id: string
          key: string
          label: string
          position: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          funnel_id: string
          id?: string
          key: string
          label: string
          position?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          funnel_id?: string
          id?: string
          key?: string
          label?: string
          position?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracker_funnel_steps_funnel_id_fkey"
            columns: ["funnel_id"]
            isOneToOne: false
            referencedRelation: "tracker_funnels"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_funnels: {
        Row: {
          created_at: string
          id: string
          name: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          workspace_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string | null
          plan: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method?: string | null
          plan: string
          status?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string | null
          plan?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      uptime_checks: {
        Row: {
          checked_at: string
          error: string | null
          id: string
          ok: boolean
          response_ms: number | null
          site_id: string
          status_code: number | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          error?: string | null
          id?: string
          ok?: boolean
          response_ms?: number | null
          site_id: string
          status_code?: number | null
          workspace_id: string
        }
        Update: {
          checked_at?: string
          error?: string | null
          id?: string
          ok?: boolean
          response_ms?: number | null
          site_id?: string
          status_code?: number | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "uptime_checks_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "monitored_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notes: {
        Row: {
          color: string | null
          content: string
          created_at: string
          id: string
          lesson_id: string | null
          pinned: boolean
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          content?: string
          created_at?: string
          id?: string
          lesson_id?: string | null
          pinned?: boolean
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          content?: string
          created_at?: string
          id?: string
          lesson_id?: string | null
          pinned?: boolean
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lesson_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons_public"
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
      lesson_content: {
        Row: {
          captions_url: string | null
          content: string | null
          course_id: string | null
          id: string | null
          module_id: string | null
          poster_url: string | null
          video_path: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          captions_url?: string | null
          content?: string | null
          course_id?: string | null
          id?: string | null
          module_id?: string | null
          poster_url?: string | null
          video_path?: string | null
          video_url?: string | null
        }
        Update: {
          captions_url?: string | null
          content?: string | null
          course_id?: string | null
          id?: string | null
          module_id?: string | null
          poster_url?: string | null
          video_path?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons_public: {
        Row: {
          access_level: string | null
          access_levels: string[] | null
          allow_download: boolean | null
          autoplay_next: boolean | null
          chapters: Json | null
          course_id: string | null
          created_at: string | null
          default_playback_rate: number | null
          description: string | null
          duration: number | null
          duration_min: number | null
          id: string | null
          is_free: boolean | null
          is_premium: boolean | null
          module_id: string | null
          password_protected: boolean | null
          position: number | null
          poster_url: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          access_level?: string | null
          access_levels?: string[] | null
          allow_download?: boolean | null
          autoplay_next?: boolean | null
          chapters?: Json | null
          course_id?: string | null
          created_at?: string | null
          default_playback_rate?: number | null
          description?: string | null
          duration?: number | null
          duration_min?: number | null
          id?: string | null
          is_free?: boolean | null
          is_premium?: boolean | null
          module_id?: string | null
          password_protected?: boolean | null
          position?: number | null
          poster_url?: string | null
          title?: string | null
        }
        Update: {
          access_level?: string | null
          access_levels?: string[] | null
          allow_download?: boolean | null
          autoplay_next?: boolean | null
          chapters?: Json | null
          course_id?: string | null
          created_at?: string | null
          default_playback_rate?: number | null
          description?: string | null
          duration?: number | null
          duration_min?: number | null
          id?: string | null
          is_free?: boolean | null
          is_premium?: boolean | null
          module_id?: string | null
          password_protected?: boolean | null
          position?: number | null
          poster_url?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          full_name: string | null
          id: string | null
          instagram: string | null
          last_seen_at: string | null
          status: string | null
          xp: number | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          full_name?: string | null
          id?: string | null
          instagram?: string | null
          last_seen_at?: string | null
          status?: string | null
          xp?: number | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          full_name?: string | null
          id?: string | null
          instagram?: string | null
          last_seen_at?: string | null
          status?: string | null
          xp?: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_add_call: {
        Args: {
          _notes?: string
          _starts_at: string
          _status?: string
          _user_id: string
        }
        Returns: string
      }
      admin_copy_plan_access: {
        Args: { _from: string; _to: string }
        Returns: undefined
      }
      admin_list_profiles: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          instagram: string | null
          last_seen_at: string | null
          location: string | null
          phone: string | null
          plan: string | null
          status: string
          updated_at: string
          xp: number
        }[]
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_reschedule_booking: {
        Args: { _id: string; _reason?: string; _starts_at: string }
        Returns: undefined
      }
      book_mentor_call: {
        Args: { _notes?: string; _starts_at: string }
        Returns: string
      }
      can_access_lesson: { Args: { _lesson_id: string }; Returns: boolean }
      can_access_mentor_schedule: {
        Args: { _user_id?: string }
        Returns: boolean
      }
      can_read_lesson_content: {
        Args: { _lesson_id: string }
        Returns: boolean
      }
      cancel_mentor_booking: {
        Args: { _id: string; _reason?: string }
        Returns: undefined
      }
      check_email_in_leads: { Args: { check_email: string }; Returns: boolean }
      content_unlocked: { Args: { _lesson_id: string }; Returns: boolean }
      generate_tracking_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_member: { Args: { _user_id?: string }; Returns: boolean }
      is_group_peer: { Args: { _other: string }; Returns: boolean }
      is_member_approved: { Args: { _user_id?: string }; Returns: boolean }
      leads_restriction_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mentor_busy_slots: {
        Args: { _from: string; _to: string }
        Returns: {
          ends_at: string
          starts_at: string
        }[]
      }
      mentor_my_booked_weeks: {
        Args: Record<PropertyKey, never>
        Returns: {
          week_start: string
        }[]
      }
      my_call_link: { Args: { _booking_id: string }; Returns: string }
      my_group_bookings: {
        Args: Record<PropertyKey, never>
        Returns: {
          booked_by: string
          ends_at: string
          id: string
          starts_at: string
        }[]
      }
      notify_mentor_waitlist: {
        Args: { _except: string; _starts: string }
        Returns: undefined
      }
      plan_level: { Args: { _plan: string }; Returns: number }
      plan_slug: { Args: { _plan: string }; Returns: string }
      set_content_password: {
        Args: { _id: string; _password: string; _type: string }
        Returns: undefined
      }
      unlock_content: {
        Args: { _id: string; _password: string; _type: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "member"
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
      app_role: ["admin", "moderator", "member"],
    },
  },
} as const
