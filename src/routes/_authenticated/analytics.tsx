import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { FileText, MessageSquare, ShieldCheck, Sparkles } from "lucide-react";
import { PageInsightsCard } from "@/components/dashboard/PageInsightsCard";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: "Analytics — FACEPILOT AI" }] }),
  component: AnalyticsPage,
});

const COLORS = ["hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--success))", "hsl(var(--warning))"];

function AnalyticsPage() {
  const [posts, setPosts] = useState<Array<{ created_at: string; status: string; risk_level: string | null }>>([]);
  const [comments, setComments] = useState<Array<{ created_at: string; sentiment: string | null }>>([]);
  const [messages, setMessages] = useState<Array<{ created_at: string }>>([]);
  const [approvals, setApprovals] = useState<Array<{ status: string }>>([]);

  useEffect(() => {
    void (async () => {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [p, c, m, a] = await Promise.all([
        supabase.from("posts").select("created_at, status, risk_level").gte("created_at", since),
        supabase.from("comments").select("created_at, sentiment").gte("created_at", since),
        supabase.from("messages").select("created_at").gte("created_at", since),
        supabase.from("approvals").select("status"),
      ]);
      setPosts((p.data ?? []) as never);
      setComments((c.data ?? []) as never);
      setMessages((m.data ?? []) as never);
      setApprovals((a.data ?? []) as never);
    })();
  }, []);

  const daily = useMemo(() => {
    const days: Record<string, { date: string; posts: number; comments: number; messages: number }> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      days[d] = { date: d.slice(5), posts: 0, comments: 0, messages: 0 };
    }
    for (const p of posts) {
      const k = p.created_at.slice(0, 10);
      if (days[k]) days[k].posts++;
    }
    for (const c of comments) {
      const k = c.created_at.slice(0, 10);
      if (days[k]) days[k].comments++;
    }
    for (const m of messages) {
      const k = m.created_at.slice(0, 10);
      if (days[k]) days[k].messages++;
    }
    return Object.values(days);
  }, [posts, comments, messages]);

  const sentimentData = useMemo(() => {
    const counts: Record<string, number> = { positive: 0, neutral: 0, negative: 0, mixed: 0 };
    for (const c of comments) {
      const k = c.sentiment ?? "neutral";
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [comments]);

  const riskData = useMemo(() => {
    const counts: Record<string, number> = { low: 0, medium: 0, high: 0 };
    for (const p of posts) counts[p.risk_level ?? "low"] = (counts[p.risk_level ?? "low"] ?? 0) + 1;
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [posts]);

  const pendingApprovals = approvals.filter((a) => a.status === "pending").length;

  return (
    <PageContainer>
      <PageHeader title="Analytics" description="The last 30 days across your AI operations." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard label="Posts (30d)" value={posts.length} icon={FileText} />
        <StatCard label="Comments (30d)" value={comments.length} icon={MessageSquare} />
        <StatCard label="Messages (30d)" value={messages.length} icon={Sparkles} />
        <StatCard label="Pending Approvals" value={pendingApprovals} icon={ShieldCheck} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="glass rounded-2xl p-6 lg:col-span-2">
          <h3 className="font-display font-semibold mb-4">Activity (last 14 days)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <Area type="monotone" dataKey="comments" stroke="hsl(var(--accent))" fill="url(#g2)" />
                <Area type="monotone" dataKey="messages" stroke="hsl(var(--primary))" fill="url(#g1)" />
                <Area type="monotone" dataKey="posts" stroke="hsl(var(--success))" fill="hsl(var(--success) / 0.2)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-2xl p-6">
          <h3 className="font-display font-semibold mb-4">Comment sentiment</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sentimentData} dataKey="value" nameKey="name" outerRadius={80} label>
                  {sentimentData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-2xl p-6 lg:col-span-3">
          <h3 className="font-display font-semibold mb-4">Posts by risk level</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-3">
          <PageInsightsCard />
        </div>
      </div>
    </PageContainer>
  );
}
