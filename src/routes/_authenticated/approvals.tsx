import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [{ title: "Approvals — FACEPILOT AI" }] }),
  component: Approvals,
});

interface Approval {
  id: string; action_type: string; ai_reasoning: string | null; confidence: number | null;
  risk_level: string; payload: any; created_at: string;
}

function Approvals() {
  const [items, setItems] = useState<Approval[]>([]);

  useEffect(() => { load(); }, []);
  async function load() {
    const { data } = await supabase.from("approvals").select("*").eq("status", "pending").order("created_at", { ascending: false });
    setItems((data as Approval[]) ?? []);
  }
  async function decide(id: string, status: "approved" | "rejected") {
    const { error } = await supabase.from("approvals").update({ status, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success(`Marked as ${status}`); load(); }
  }

  return (
    <PageContainer>
      <PageHeader title="Approval Queue" description="High-risk AI actions waiting for your review. Approve, edit, or reject — every decision is logged." />
      {items.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Nothing waiting" description="When the AI flags an action as high-risk, it will appear here for your approval." />
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div key={a.id} className="glass rounded-2xl p-5">
              <div className="flex items-start gap-3 mb-3">
                <div className="h-9 w-9 rounded-lg bg-warning/20 border border-warning/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-sm">{a.action_type}</div>
                  <div className="text-xs text-muted-foreground">Risk: {a.risk_level} · Confidence: {a.confidence ?? "—"}</div>
                </div>
              </div>
              {a.ai_reasoning && <p className="text-sm text-muted-foreground mb-3">{a.ai_reasoning}</p>}
              <div className="flex gap-2">
                <Button size="sm" className="bg-success text-success-foreground" onClick={() => decide(a.id, "approved")}>Approve</Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => decide(a.id, "rejected")}>Reject</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
