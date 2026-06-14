import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Mail, Sparkles, Loader2, Send, RefreshCw, Bot } from "lucide-react";
import { toast } from "sonner";
import { ActivePageSelector } from "@/components/dashboard/ActivePageSelector";
import { useActivePage } from "@/hooks/useActivePage";
import {
  fetchLivePageComments,
  fetchLiveConversations,
  replyToCommentSdk,
  sendMessengerReply,
  sendTypingOn,
  jitter,
  type LivePageComment,
  type LiveConversation,
} from "@/lib/fb-inbox";
import { generateAutoReply, appendConversationTurn } from "@/lib/inbox.functions";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [{ title: "Inbox — FACEPILOT AI" }] }),
  component: InboxPage,
});

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - +new Date(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function InboxPage() {
  const { activePage } = useActivePage();
  const [tab, setTab] = useState<"comments" | "messages">("comments");

  const enabled = !!activePage?.fb_page_id && !!activePage?.page_access_token;

  const commentsQuery = useQuery<LivePageComment[]>({
    queryKey: ["inbox-comments", activePage?.fb_page_id],
    enabled,
    refetchInterval: 15_000,
    queryFn: () =>
      fetchLivePageComments(activePage!.fb_page_id, activePage!.page_access_token as string, 50),
  });

  const conversationsQuery = useQuery<LiveConversation[]>({
    queryKey: ["inbox-convs", activePage?.fb_page_id],
    enabled,
    refetchInterval: 15_000,
    queryFn: () =>
      fetchLiveConversations(activePage!.fb_page_id, activePage!.page_access_token as string, 25),
  });

  const refresh = () => {
    commentsQuery.refetch();
    conversationsQuery.refetch();
  };

  return (
    <PageContainer>
      <PageHeader
        title="Unified Inbox"
        description="Live comments and Messenger conversations for the selected Page."
        actions={
          <div className="flex items-center gap-2">
            <ActivePageSelector />
            <Button size="sm" variant="outline" onClick={refresh} disabled={!enabled}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
          </div>
        }
      />

      <div className="flex gap-2 mb-4">
        <Button
          size="sm"
          variant={tab === "comments" ? "default" : "outline"}
          onClick={() => setTab("comments")}
          className={tab === "comments" ? "bg-gradient-primary text-primary-foreground" : ""}
        >
          <MessageSquare className="h-4 w-4 mr-2" />
          Comments ({commentsQuery.data?.length ?? 0})
        </Button>
        <Button
          size="sm"
          variant={tab === "messages" ? "default" : "outline"}
          onClick={() => setTab("messages")}
          className={tab === "messages" ? "bg-gradient-primary text-primary-foreground" : ""}
        >
          <Mail className="h-4 w-4 mr-2" />
          Messages ({conversationsQuery.data?.length ?? 0})
        </Button>
      </div>

      {!activePage ? (
        <EmptyState
          icon={MessageSquare}
          title="No Page selected"
          description="Connect a Facebook Page in Settings, then choose it from the selector above."
        />
      ) : tab === "comments" ? (
        <CommentsList query={commentsQuery} />
      ) : (
        <ConversationsList query={conversationsQuery} />
      )}
    </PageContainer>
  );
}

function CommentsList({ query }: { query: ReturnType<typeof useQuery<LivePageComment[]>> }) {
  if (query.isLoading) return <div className="text-sm text-muted-foreground">Loading comments…</div>;
  if (query.error)
    return (
      <div className="text-sm text-destructive">
        {(query.error as Error).message || "Failed to load comments"}
      </div>
    );
  const items = query.data ?? [];
  if (!items.length)
    return (
      <EmptyState
        icon={MessageSquare}
        title="No comments yet"
        description="New comments on Page posts will appear here within 15 seconds."
      />
    );
  return (
    <div className="space-y-3">
      {items.map((c) => (
        <CommentCard key={c.id} comment={c} onReplied={() => query.refetch()} />
      ))}
    </div>
  );
}

function CommentCard({ comment, onReplied }: { comment: LivePageComment; onReplied: () => void }) {
  const { activePage } = useActivePage();
  const draft = useServerFn(generateAutoReply);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "drafting" | "scheduled" | "sending" | "sent">("idle");
  const [meta, setMeta] = useState<{ sentiment?: string | null; intent?: string | null }>({});

  async function autoDraft() {
    if (!activePage) return;
    setBusy("drafting");
    try {
      const r = await draft({
        data: {
          pageId: activePage.id,
          kind: "comment",
          text: comment.message,
          authorName: comment.from?.name,
        },
      });
      setMeta({ sentiment: r.sentiment, intent: r.intent });
      if (r.skip) {
        toast.message("AI skipped this comment", { description: r.reason ?? "Not safe to auto-reply" });
        setBusy("idle");
        return;
      }
      setDraftText(r.reply ?? "");
      setBusy("idle");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Draft failed");
      setBusy("idle");
    }
  }

  async function sendReply() {
    if (!activePage?.page_access_token || !draftText) return;
    setBusy("scheduled");
    toast.message("Reply queued", { description: "Sending in 5s…" });
    await new Promise((r) => setTimeout(r, 5000));
    setBusy("sending");
    try {
      await replyToCommentSdk(comment.id, activePage.page_access_token, draftText);
      setBusy("sent");
      toast.success("Reply sent");
      onReplied();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reply failed");
      setBusy("idle");
    }
  }

  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-display font-semibold text-sm">{comment.from?.name ?? "Unknown"}</span>
            <span className="text-xs text-muted-foreground">{timeAgo(comment.created_time)}</span>
            {meta.sentiment && (
              <Badge variant="outline" className="text-[10px] h-5">{meta.sentiment}</Badge>
            )}
            {meta.intent && <Badge variant="outline" className="text-[10px] h-5">{meta.intent}</Badge>}
            {busy === "scheduled" && (
              <Badge className="text-[10px] h-5 bg-yellow-500/20 text-yellow-700 border-yellow-500/30">
                queued · 5s
              </Badge>
            )}
            {busy === "sending" && (
              <Badge className="text-[10px] h-5 bg-blue-500/20 text-blue-700 border-blue-500/30">
                sending…
              </Badge>
            )}
            {busy === "sent" && (
              <Badge className="text-[10px] h-5 bg-emerald-500/20 text-emerald-700 border-emerald-500/30">
                sent
              </Badge>
            )}
          </div>
          <p className="text-sm">{comment.message}</p>
          {draftText !== null && (
            <textarea
              className="mt-3 w-full text-xs p-3 rounded-lg bg-surface/40 border border-border min-h-[64px]"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
            />
          )}
        </div>
        <div className="flex flex-col gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={autoDraft} disabled={busy !== "idle"}>
            {busy === "drafting" ? (
              <Loader2 className="h-3 w-3 animate-spin mr-1" />
            ) : (
              <Sparkles className="h-3 w-3 mr-1" />
            )}
            AI draft
          </Button>
          {draftText !== null && (
            <Button
              size="sm"
              onClick={sendReply}
              disabled={busy !== "idle" || !draftText.trim()}
              className="bg-gradient-primary text-primary-foreground"
            >
              <Send className="h-3 w-3 mr-1" /> Reply
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ConversationsList({ query }: { query: ReturnType<typeof useQuery<LiveConversation[]>> }) {
  if (query.isLoading) return <div className="text-sm text-muted-foreground">Loading conversations…</div>;
  if (query.error)
    return (
      <div className="text-sm text-destructive">
        {(query.error as Error).message || "Failed to load conversations"}
      </div>
    );
  const items = query.data ?? [];
  if (!items.length)
    return (
      <EmptyState
        icon={Mail}
        title="No conversations"
        description="When users message your Page, threads will appear here."
      />
    );
  return (
    <div className="space-y-3">
      {items.map((c) => (
        <ConversationCard key={c.id} conv={c} onReplied={() => query.refetch()} />
      ))}
    </div>
  );
}

function ConversationCard({ conv, onReplied }: { conv: LiveConversation; onReplied: () => void }) {
  const { activePage } = useActivePage();
  const draft = useServerFn(generateAutoReply);
  const append = useServerFn(appendConversationTurn);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "drafting" | "typing" | "sending" | "sent">("idle");

  const pageFbId = activePage?.fb_page_id;
  const lastInbound = useMemo(
    () => [...conv.messages].reverse().find((m) => m.from?.id !== pageFbId),
    [conv.messages, pageFbId],
  );
  const userPsid = lastInbound?.from?.id ?? conv.participants.find((p) => p.id !== pageFbId)?.id ?? null;

  async function autoDraft() {
    if (!activePage || !lastInbound) return;
    setBusy("drafting");
    try {
      const r = await draft({
        data: {
          pageId: activePage.id,
          kind: "message",
          text: lastInbound.message,
          authorName: lastInbound.from?.name,
          conversationId: conv.id,
        },
      });
      if (r.skip) {
        toast.message("AI skipped this thread", { description: r.reason ?? "" });
        setBusy("idle");
        return;
      }
      setDraftText(r.reply ?? "");
      setBusy("idle");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Draft failed");
      setBusy("idle");
    }
  }

  async function sendReply() {
    if (!activePage?.page_access_token || !draftText || !userPsid || !lastInbound) return;
    setBusy("typing");
    try {
      await sendTypingOn(userPsid, activePage.page_access_token);
      await new Promise((r) => setTimeout(r, jitter(3000, 5000)));
      setBusy("sending");
      await sendMessengerReply(userPsid, activePage.page_access_token, draftText);
      // Persist to conversation memory
      await append({
        data: {
          pageId: activePage.id,
          conversationId: conv.id,
          role: "user",
          content: lastInbound.message,
        },
      });
      await append({
        data: {
          pageId: activePage.id,
          conversationId: conv.id,
          role: "assistant",
          content: draftText,
        },
      });
      setBusy("sent");
      toast.success("Reply sent");
      onReplied();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed");
      setBusy("idle");
    }
  }

  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-sm">
              {conv.participants.find((p) => p.id !== pageFbId)?.name ?? "Unknown"}
            </span>
            <span className="text-xs text-muted-foreground">{timeAgo(conv.updated_time)}</span>
            {!!conv.unread_count && (
              <Badge className="text-[10px] h-5 bg-primary/20 text-primary border-primary/30">
                {conv.unread_count} unread
              </Badge>
            )}
            {busy === "typing" && (
              <Badge className="text-[10px] h-5 bg-yellow-500/20 text-yellow-700 border-yellow-500/30">
                typing…
              </Badge>
            )}
            {busy === "sending" && (
              <Badge className="text-[10px] h-5 bg-blue-500/20 text-blue-700 border-blue-500/30">
                sending…
              </Badge>
            )}
            {busy === "sent" && (
              <Badge className="text-[10px] h-5 bg-emerald-500/20 text-emerald-700 border-emerald-500/30">
                sent
              </Badge>
            )}
          </div>
        </div>
      </div>
      <div className="space-y-1.5 mb-3 max-h-56 overflow-y-auto">
        {conv.messages.map((m) => (
          <div
            key={m.id}
            className={`text-xs p-2 rounded-lg ${
              m.from?.id === pageFbId
                ? "bg-primary/10 ml-8"
                : "bg-surface/40 border border-border mr-8"
            }`}
          >
            <div className="opacity-60 mb-0.5">
              {m.from?.name ?? "Unknown"} · {timeAgo(m.created_time)}
            </div>
            {m.message}
          </div>
        ))}
      </div>
      {draftText !== null && (
        <textarea
          className="w-full text-xs p-3 rounded-lg bg-surface/40 border border-border min-h-[64px] mb-2"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
        />
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={autoDraft} disabled={busy !== "idle" || !lastInbound}>
          {busy === "drafting" ? (
            <Loader2 className="h-3 w-3 animate-spin mr-1" />
          ) : (
            <Bot className="h-3 w-3 mr-1" />
          )}
          AI draft
        </Button>
        {draftText !== null && (
          <Button
            size="sm"
            onClick={sendReply}
            disabled={busy !== "idle" || !draftText.trim()}
            className="bg-gradient-primary text-primary-foreground"
          >
            <Send className="h-3 w-3 mr-1" /> Reply
          </Button>
        )}
      </div>
    </div>
  );
}
