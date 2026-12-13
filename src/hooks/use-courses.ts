import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  orderLessons,
  summarizeCourse,
  type CourseSummary,
  type LessonRef,
} from "@/lib/course-progress";
import { useAuth } from "./use-auth";

export type CourseWithProgress = CourseSummary & {
  id: string;
  title: string;
  description: string | null;
  tag: string | null;
  cover_url: string | null;
  /** Wide billboard image; falls back to cover_url. */
  banner_url: string | null;
  gradient_from: string | null;
  gradient_to: string | null;
  title_visible: boolean;
};

export function useCourses() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["courses", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<CourseWithProgress[]> => {
      const [coursesRes, lessonsRes, modulesRes, progressRes] = await Promise.all([
        supabase.from("courses").select("*").eq("status", "published").order("created_at"),
        supabase
          .from("lessons_public")
          .select("id, course_id, module_id, position, title, duration, duration_min"),
        supabase.from("modules").select("id, course_id, position"),
        supabase.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", user!.id),
      ]);
      if (coursesRes.error) throw coursesRes.error;
      if (lessonsRes.error) throw lessonsRes.error;
      if (progressRes.error) throw progressRes.error;

      const done = new Set<string>();
      const completedAt = new Map<string, string>();
      for (const p of progressRes.data ?? []) {
        done.add(p.lesson_id);
        if (p.completed_at) completedAt.set(p.lesson_id, p.completed_at);
      }
      const lessonsByCourse = new Map<string, LessonRef[]>();
      for (const l of lessonsRes.data ?? []) {
        if (!l.course_id) continue;
        const list = lessonsByCourse.get(l.course_id) ?? [];
        list.push(l);
        lessonsByCourse.set(l.course_id, list);
      }
      // Sem leitura de módulos (ex.: política), a ordem cai para a posição das aulas.
      const modules = modulesRes.error ? [] : (modulesRes.data ?? []);

      return (coursesRes.data ?? []).map((c) => {
        const ordered = orderLessons(
          lessonsByCourse.get(c.id) ?? [],
          modules.filter((m) => m.course_id === c.id),
        );
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          tag: c.tag,
          cover_url: c.cover_url ?? null,
          banner_url: (c as { banner_url?: string | null }).banner_url || null,
          gradient_from: c.gradient_from ?? null,
          gradient_to: c.gradient_to ?? null,
          title_visible: (c as { title_visible?: boolean | null }).title_visible !== false,
          ...summarizeCourse(ordered, done, completedAt),
        };
      });
    },
  });
}
