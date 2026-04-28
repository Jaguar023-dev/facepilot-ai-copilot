import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, Sparkles, Loader2, Wand2, PenLine } from "lucide-react";
import { toast } from "sonner";
import { discoverTrends } from "@/server/trends.functions";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/trends")({
  head: () => ({ meta: [{ title: "Trends — FACEPILOT AI" }] }),
  component: TrendsPage,
});

interface TrendRow {
  id: string;
  topic: string;
  description: string | null;
  category: string | null;
  region: string | null;
  language: string | null;
  velocity: number | null;
  relevance_score: number | null;
  created_at: string;
}

function TrendsPage() {
  const navigate = useNavigate();
  const [trends, setTrends] = useState<TrendRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);

  function createPostFromTrend(t: TrendRow) {
    const topic = `${t.topic}${t.description ? ` — ${t.description}` : ""}`;
    void navigate({ to: "/content", search: { topic, lang: t.language ?? "en" } });
  }

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("trends")
      .select("*")
      .order("relevance_score", { ascending: false })
      .limit(40);
    setTrends((data ?? []) as TrendRow[]);
    setLoading(false);
  }

  async function discover() {
    setDiscovering(true);
    try {
      const r = await discoverTrends({ data: { region: "global", count: 8 } });
      toast.success(`Discovered ${r.added} new trends`);
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Discovery failed");
    } finally {
      setDiscovering(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Trends"
        description="AI-discovered topics and themes with velocity and relevance to your Pages."
        action={
          <Button
            onClick={discover}
            disabled={discovering}
            className="bg-gradient-primary text-primary-foreground shadow-glow-sm"
          >
            {discovering ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Wand2 className="h-4 w-4 mr-2" />}
            Discover trends with AI
          </Button>
        }
      />

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : trends.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No trends yet"
          description="Click 'Discover trends with AI' to generate fresh ideas based on your Pages and audience."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {trends.map((t) => (
            <div key={t.id} className="glass rounded-2xl p-5 flex flex-col">
              <div className="flex items-start justify-between mb-2">
                <div className="font-display font-semibold text-sm">{t.topic}</div>
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
              {t.description && <p className="text-xs text-muted-foreground mb-3 flex-1">{t.description}</p>}
              <div className="flex flex-wrap gap-1.5 mb-3">
                {t.category && (
                  <Badge variant="outline" className="text-[10px] h-5">
                    {t.category}
                  </Badge>
                )}
                {t.region && (
                  <Badge variant="outline" className="text-[10px] h-5">
                    {t.region}
                  </Badge>
                )}
                {t.language && (
                  <Badge variant="outline" className="text-[10px] h-5">
                    {t.language}
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] mt-auto">
                <div className="p-2 rounded-lg bg-surface/40 border border-border">
                  <div className="text-muted-foreground">Relevance</div>
                  <div className="font-display font-semibold text-primary">
                    {Math.round((t.relevance_score ?? 0) * 100)}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-surface/40 border border-border">
                  <div className="text-muted-foreground">Velocity</div>
                  <div className="font-display font-semibold text-accent">{(t.velocity ?? 0).toFixed(1)}×</div>
                </div>
              </div>
              <div className="text-[10px] text-muted-foreground mt-2">
                {formatDistanceToNow(new Date(t.created_at), { addSuffix: true })}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-3 w-full h-8 text-xs"
                onClick={() => createPostFromTrend(t)}
              >
                <PenLine className="h-3 w-3 mr-1.5" /> Create post from this trend
              </Button>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
