import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Scroll } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/audit")({
  head: () => ({ meta: [{ title: "Audit Logs — FACEPILOT AI" }] }),
  component: AuditPage,
});

interface AuditRow {
  id: string;
  event_type: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  user_id: string | null;
  page_id: string | null;
}

function AuditPage() {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    setItems((data ?? []) as AuditRow[]);
    setLoading(false);
  }

  const filtered = items.filter((i) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      i.event_type.toLowerCase().includes(q) ||
      (i.description ?? "").toLowerCase().includes(q) ||
      JSON.stringify(i.metadata ?? {}).toLowerCase().includes(q)
    );
  });

  return (
    <PageContainer>
      <PageHeader
        title="Audit Logs"
        description="Every AI and human action is recorded for compliance and trust."
        action={
          <Input
            placeholder="Search events…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        }
      />
      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Scroll} title="No audit entries" description="Activity will appear as your AI operates." />
      ) : (
        <div className="glass rounded-2xl divide-y divide-border overflow-hidden">
          {filtered.map((row) => (
            <div key={row.id} className="px-5 py-3 hover:bg-surface/40 transition-colors">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="outline" className="text-[10px] h-5 font-mono">
                      {row.event_type}
                    </Badge>
                  </div>
                  {row.description && <p className="text-sm text-foreground">{row.description}</p>}
                  {row.metadata && Object.keys(row.metadata).length > 0 && (
                    <p className="text-[11px] text-muted-foreground mt-1 font-mono truncate">
                      {JSON.stringify(row.metadata)}
                    </p>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
