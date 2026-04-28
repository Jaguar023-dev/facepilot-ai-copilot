import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendar — FACEPILOT AI" }] }),
  component: CalendarPage,
});

interface PostRow {
  id: string;
  content: string;
  status: string;
  scheduled_for: string | null;
  published_at: string | null;
}

function CalendarPage() {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [posts, setPosts] = useState<PostRow[]>([]);

  useEffect(() => {
    void load();
  }, [cursor]);

  async function load() {
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1).toISOString();
    const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1).toISOString();
    const { data } = await supabase
      .from("posts")
      .select("id, content, status, scheduled_for, published_at")
      .or(`scheduled_for.gte.${start},published_at.gte.${start}`)
      .or(`scheduled_for.lt.${end},published_at.lt.${end}`)
      .order("scheduled_for", { ascending: true })
      .limit(500);
    setPosts((data ?? []) as PostRow[]);
  }

  const grid = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const cells: Array<{ date: Date | null; posts: PostRow[] }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ date: null, posts: [] });
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth(), day);
      const dayKey = date.toISOString().slice(0, 10);
      const dayPosts = posts.filter((p) => {
        const k = (p.scheduled_for ?? p.published_at ?? "").slice(0, 10);
        return k === dayKey;
      });
      cells.push({ date, posts: dayPosts });
    }
    while (cells.length % 7 !== 0) cells.push({ date: null, posts: [] });
    return cells;
  }, [cursor, posts]);

  const monthLabel = cursor.toLocaleString("default", { month: "long", year: "numeric" });

  return (
    <PageContainer>
      <PageHeader
        title="Content Calendar"
        description="See your scheduled and published Facebook posts at a glance."
        action={
          <Link to="/content">
            <Button className="bg-gradient-primary text-primary-foreground shadow-glow-sm">
              <Plus className="h-4 w-4 mr-2" /> New post
            </Button>
          </Link>
        }
      />

      <div className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-primary" />
            <h3 className="font-display font-semibold">{monthLabel}</h3>
          </div>
          <div className="flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>
              Today
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-[10px] text-muted-foreground mb-1 px-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="text-center font-semibold uppercase tracking-wider">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {grid.map((cell, i) => {
            const isToday =
              cell.date && cell.date.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
            return (
              <div
                key={i}
                className={`min-h-[96px] rounded-lg p-2 border text-xs ${
                  cell.date
                    ? `bg-surface/30 border-border ${isToday ? "ring-1 ring-primary" : ""}`
                    : "bg-transparent border-transparent"
                }`}
              >
                {cell.date && (
                  <>
                    <div className={`text-[11px] mb-1 ${isToday ? "text-primary font-bold" : "text-muted-foreground"}`}>
                      {cell.date.getDate()}
                    </div>
                    <div className="space-y-1">
                      {cell.posts.slice(0, 3).map((p) => (
                        <div
                          key={p.id}
                          className="truncate p-1 rounded bg-primary/10 border border-primary/20 text-[10px]"
                          title={p.content}
                        >
                          <Badge
                            variant="outline"
                            className="h-3 text-[8px] mr-1 px-1 border-primary/30 text-primary"
                          >
                            {p.status}
                          </Badge>
                          {p.content.slice(0, 30)}
                        </div>
                      ))}
                      {cell.posts.length > 3 && (
                        <div className="text-[10px] text-muted-foreground">+{cell.posts.length - 3} more</div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </PageContainer>
  );
}
