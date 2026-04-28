import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Mail, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { triageItem } from "@/server/meta.functions";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [{ title: "Inbox — FACEPILOT AI" }] }),
  component: InboxPage,
});

interface CommentRow {
  id: string;
  content: string;
  author_name: string | null;
  sentiment: string | null;
  intent: string | null;
  ai_draft_reply: string | null;
  created_at: string;
}
interface MessageRow {
  id: string;
  content: string;
  user_name: string | null;
  sentiment: string | null;
  intent: string | null;
  urgency: string | null;
  needs_human: boolean | null;
  created_at: string;
}

function InboxPage() {
  const [tab, setTab] = useState<"comments" | "messages">("comments");
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data: c }, { data: m }] = await Promise.all([
      supabase
        .from("comments")
        .select("id, content, author_name, sentiment, intent, ai_draft_reply, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("messages")
        .select("id, content, user_name, sentiment, intent, urgency, needs_human, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    setComments(c ?? []);
    setMessages(m ?? []);
    setLoading(false);
  }

  async function triage(kind: "comment" | "message", id: string) {
    setBusyId(id);
    try {
      const r = await triageItem({ data: { kind, id } });
      toast.success("AI triage complete");
      if (r.draft) toast.message("Draft reply", { description: r.draft });
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Triage failed");
    } finally {
      setBusyId(null);
    }
  }

  const items = tab === "comments" ? comments : messages;

  return (
    <PageContainer>
      <PageHeader
        title="Unified Inbox"
        description="Messenger conversations and Page comments with AI replies drafted for you."
      />

      <div className="flex gap-2 mb-4">
        <Button
          size="sm"
          variant={tab === "comments" ? "default" : "outline"}
          onClick={() => setTab("comments")}
          className={tab === "comments" ? "bg-gradient-primary text-primary-foreground" : ""}
        >
          <MessageSquare className="h-4 w-4 mr-2" /> Comments ({comments.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "messages" ? "default" : "outline"}
          onClick={() => setTab("messages")}
          className={tab === "messages" ? "bg-gradient-primary text-primary-foreground" : ""}
        >
          <Mail className="h-4 w-4 mr-2" /> Messages ({messages.length})
        </Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Inbox is quiet"
          description="When messages and comments arrive on your connected Pages via webhook, they'll appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isComment = tab === "comments";
            const author =
              (isComment ? (item as CommentRow).author_name : (item as MessageRow).user_name) ?? "Unknown";
            const draft = isComment ? (item as CommentRow).ai_draft_reply : null;
            return (
              <div key={item.id} className="glass rounded-2xl p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-display font-semibold text-sm">{author}</span>
                      {item.sentiment && (
                        <Badge variant="outline" className="text-[10px] h-5">
                          {item.sentiment}
                        </Badge>
                      )}
                      {item.intent && (
                        <Badge variant="outline" className="text-[10px] h-5">
                          {item.intent}
                        </Badge>
                      )}
                      {!isComment && (item as MessageRow).needs_human && (
                        <Badge className="text-[10px] h-5 bg-destructive/20 text-destructive border-destructive/30">
                          needs human
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm">{item.content}</p>
                    {draft && (
                      <div className="mt-3 p-3 rounded-lg bg-surface/40 border border-border text-xs">
                        <div className="text-primary font-semibold mb-1 flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> AI draft reply
                        </div>
                        <div>{draft}</div>
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => triage(isComment ? "comment" : "message", item.id)}
                    disabled={busyId === item.id}
                  >
                    {busyId === item.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3 mr-1" />
                    )}
                    Triage
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
