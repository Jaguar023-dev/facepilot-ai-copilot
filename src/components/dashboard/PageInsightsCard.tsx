import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, BarChart3, AlertCircle } from "lucide-react";
import { getPageInsights } from "@/server/insights.functions";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";

interface SeriesPoint {
  end_time: string;
  value: number;
}
interface Series {
  name: string;
  title: string;
  points: SeriesPoint[];
}

export function PageInsightsCard() {
  const [pages, setPages] = useState<Array<{ id: string; name: string }>>([]);
  const [pageId, setPageId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [series, setSeries] = useState<Series[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [requiresApproval, setRequiresApproval] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("pages").select("id, name").order("name");
      const list = (data ?? []) as Array<{ id: string; name: string }>;
      setPages(list);
      if (list.length > 0) setPageId(list[0].id);
    })();
  }, []);

  async function load() {
    if (!pageId) return;
    setLoading(true);
    setError(null);
    setRequiresApproval(false);
    try {
      const r = await getPageInsights({ data: { pageId } });
      setSeries(r.series);
      setRequiresApproval(r.requiresApproval);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  // Merge series into one dataset by end_time for the line chart.
  const allDates = Array.from(new Set(series.flatMap((s) => s.points.map((p) => p.end_time)))).sort();
  const merged = allDates.map((d) => {
    const row: Record<string, number | string> = { date: d.slice(5, 10) };
    for (const s of series) {
      const pt = s.points.find((p) => p.end_time === d);
      row[s.name] = pt?.value ?? 0;
    }
    return row;
  });

  const colors = ["hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--success))", "hsl(var(--warning))"];

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h3 className="font-display font-semibold flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" /> Facebook Page Insights
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Live impressions, engagement, fans, and views from the Meta Graph API.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={pageId} onValueChange={setPageId}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select Page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={load} disabled={!pageId || loading} size="sm">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Load"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="text-sm text-destructive flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      {requiresApproval && !error && (
        <div className="text-xs text-muted-foreground p-3 rounded-lg bg-warning/10 border border-warning/20">
          No insight data returned. Page Insights metrics require <code>read_insights</code> permission to be approved
          for your Meta App. Once approved, click Load to pull live data.
        </div>
      )}

      {merged.length > 0 && (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={merged}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 8,
                }}
              />
              <Legend />
              {series.map((s, i) => (
                <Line
                  key={s.name}
                  type="monotone"
                  dataKey={s.name}
                  stroke={colors[i % colors.length]}
                  dot={false}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
