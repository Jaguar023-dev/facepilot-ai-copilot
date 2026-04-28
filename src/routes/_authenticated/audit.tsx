import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Scroll } from "lucide-react";

export const Route = createFileRoute("/_authenticated/audit")({
  head: () => ({ meta: [{ title: "Audit Logs — FACEPILOT AI" }] }),
  component: Audit,
});

function Audit() {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100).then(({ data }) => setLogs(data ?? []));
  }, []);
  return (
    <PageContainer>
      <PageHeader title="Audit Logs" description="Every action — AI or human — recorded immutably. Compliance teams will love you." />
      {logs.length === 0 ? (
        <EmptyState icon={Scroll} title="No audit events yet" description="Every AI decision and user action is logged here automatically." />
      ) : (
        <div className="glass rounded-2xl divide-y divide-border">
          {logs.map((l) => (
            <div key={l.id} className="p-4 flex items-start gap-4">
              <div className="text-xs text-muted-foreground w-32 shrink-0">{new Date(l.created_at).toLocaleString()}</div>
              <div className="flex-1">
                <div className="text-sm font-medium">{l.event_type}</div>
                {l.description && <div className="text-xs text-muted-foreground mt-0.5">{l.description}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
