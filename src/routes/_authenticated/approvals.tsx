import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ShieldCheck, Check, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [{ title: "Approvals — FACEPILOT AI" }] }),
  component: ApprovalsPage,
});

interface Approval {
  id: string;
  action_type: string;
  status: string;
  risk_level: string;
  ai_reasoning: string | null;
  reviewer_notes: string | null;
  payload: Record<string, unknown>;
  created_at: string;
  page_id: string | null;
}

function ApprovalsPage() {
  const [items, setItems] = useState<Approval[]>([]);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    void load();
    const channel = supabase
      .channel("approvals-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "approvals" }, () => load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [filter]);

  async function load() {
    setLoading(true);
    let q = supabase.from("approvals").select("*").order("created_at", { ascending: false }).limit(100);
    if (filter === "pending") q = q.eq("status", "pending");
    const { data } = await q;
    setItems((data ?? []) as Approval[]);
    setLoading(false);
  }

  async function decide(id: string, status: "approved" | "rejected") {
    setBusy(id);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("approvals")
      .update({
        status,
        reviewed_at: new Date().toISOString(),
        reviewed_by: u.user?.id,
        reviewer_notes: notes[id] ?? null,
      })
      .eq("id", id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      toast.success(`Approval ${status}`);
      void load();
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Approval Queue"
        description="Human review for risky AI actions before they go live."
        action={
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={filter === "pending" ? "default" : "outline"}
              onClick={() => setFilter("pending")}
              className={filter === "pending" ? "bg-gradient-primary text-primary-foreground" : ""}
            >
              Pending
            </Button>
            <Button
              size="sm"
              variant={filter === "all" ? "default" : "outline"}
              onClick={() => setFilter("all")}
              className={filter === "all" ? "bg-gradient-primary text-primary-foreground" : ""}
            >
              All
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No approvals waiting"
          description="When the AI flags an action as risky, it'll show up here for human review."
        />
      ) : (
        <div className="space-y-3">
          {items.map((a) => {
            const riskColor =
              a.risk_level === "high"
                ? "bg-destructive/20 text-destructive border-destructive/30"
                : a.risk_level === "medium"
                  ? "bg-warning/20 text-warning border-warning/30"
                  : "bg-success/20 text-success border-success/30";
            const statusColor =
              a.status === "approved"
                ? "bg-success/20 text-success border-success/30"
                : a.status === "rejected"
                  ? "bg-destructive/20 text-destructive border-destructive/30"
                  : "bg-primary/20 text-primary border-primary/30";
            return (
              <div key={a.id} className="glass rounded-2xl p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-display font-semibold text-sm">{a.action_type}</span>
                      <Badge className={`text-[10px] h-5 ${riskColor}`}>{a.risk_level} risk</Badge>
                      <Badge className={`text-[10px] h-5 ${statusColor}`}>{a.status}</Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                    </div>
                  </div>
                </div>

                {a.ai_reasoning && (
                  <div className="text-xs p-3 rounded-lg bg-surface/40 border border-border mb-3">
                    <span className="text-primary font-semibold">AI reasoning: </span>
                    {a.ai_reasoning}
                  </div>
                )}

                <pre className="text-xs p-3 rounded-lg bg-surface/40 border border-border mb-3 overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(a.payload, null, 2)}
                </pre>

                {a.status === "pending" && (
                  <>
                    <Textarea
                      placeholder="Reviewer notes (optional)"
                      value={notes[a.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                      rows={2}
                      className="mb-3"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => decide(a.id, "rejected")}
                        disabled={busy === a.id}
                      >
                        {busy === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3 mr-1" />}
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        className="bg-gradient-primary text-primary-foreground"
                        onClick={() => decide(a.id, "approved")}
                        disabled={busy === a.id}
                      >
                        {busy === a.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3 mr-1" />
                        )}
                        Approve
                      </Button>
                    </div>
                  </>
                )}
                {a.reviewer_notes && (
                  <div className="text-xs text-muted-foreground italic mt-2">Notes: {a.reviewer_notes}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
