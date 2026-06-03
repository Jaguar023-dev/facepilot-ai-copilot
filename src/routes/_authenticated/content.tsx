import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2, Wand2, Send, CalendarClock } from "lucide-react";
import { draftPost } from "@/lib/ai.functions";
import { confirmPublishedPost, getMetaClientConfig, publishPost } from "@/lib/meta.functions";
import { getFacebookPageAccessTokenForPublish, publishFacebookPagePostWithSdk } from "@/lib/facebook-sdk";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/content")({
  head: () => ({ meta: [{ title: "Content Studio — FACEPILOT AI" }] }),
  validateSearch: (s: Record<string, unknown>): { topic?: string; lang?: string } => ({
    topic: typeof s.topic === "string" ? s.topic : undefined,
    lang: typeof s.lang === "string" ? s.lang : undefined,
  }),
  component: ContentStudio,
});

interface PageOpt {
  id: string;
  name: string;
  fbPageId: string;
}

function ContentStudio() {
  const search = Route.useSearch();
  const [topic, setTopic] = useState(search.topic ?? "");
  const [tone, setTone] = useState("friendly, on-brand, with a clear CTA");
  const [language, setLanguage] = useState(!search.lang || search.lang === "en" ? "English" : search.lang);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<{ content: string; reasoning: string; risk: string; predictedEngagement: string } | null>(
    null,
  );
  const [pages, setPages] = useState<PageOpt[]>([]);
  const [selectedPage, setSelectedPage] = useState<string>("");
  const [scheduleAt, setScheduleAt] = useState<string>("");
  const [metaAppId, setMetaAppId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("pages").select("id, name, fb_page_id");
      setPages((data ?? []).map((p) => ({ id: p.id, name: p.name, fbPageId: p.fb_page_id })));
      if (data && data.length > 0) setSelectedPage(data[0].id);
      getMetaClientConfig().then((config) => setMetaAppId(config.appId)).catch(() => setMetaAppId(""));
    })();
  }, []);

  async function generate() {
    if (!topic.trim()) {
      toast.error("Add a topic first");
      return;
    }
    setLoading(true);
    setDraft(null);
    try {
      const result = await draftPost({ data: { topic, tone, language } });
      setDraft(result);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setLoading(false);
    }
  }

  async function saveDraft(status: "draft" | "scheduled" | "publish") {
    if (!draft) return;
    if (!selectedPage) {
      toast.error("Select a Page first");
      return;
    }
    if (status === "scheduled" && !scheduleAt) {
      toast.error("Pick a schedule time");
      return;
    }
    setSaving(true);
    let pageAccessToken: string | undefined;
    try {
      if (status === "publish") {
        setPublishing(true);
        const selectedFbPageId = pages.find((p) => p.id === selectedPage)?.fbPageId;
        if (!selectedFbPageId) throw new Error("Facebook Page ID is missing. Sync your Page and try again.");
        pageAccessToken = await getFacebookPageAccessTokenForPublish(selectedFbPageId, metaAppId || undefined);
      }

      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id;
      if (!userId) throw new Error("Not signed in");

      const insertStatus = status === "publish" ? "draft" : status;
      const { data: row, error } = await supabase
        .from("posts")
        .insert({
          user_id: userId,
          page_id: selectedPage,
          content: draft.content,
          ai_generated: true,
          ai_reasoning: draft.reasoning,
          risk_level: (draft.risk ?? "low") as never,
          status: insertStatus as never,
          language: language.slice(0, 8).toLowerCase(),
          scheduled_for: status === "scheduled" ? new Date(scheduleAt).toISOString() : null,
        })
        .select()
        .single();
      if (error) throw error;

      if (status === "publish") {
        const r = await publishPost({ data: { postId: row.id } });
        const fbPostId = await publishFacebookPagePostWithSdk({
          fbPageId: r.fbPageId,
          message: r.message,
          imageDataUrl: r.imageDataUrl,
          pageAccessToken: pageAccessToken!,
        });
        await confirmPublishedPost({ data: { postId: row.id, fbPostId } });
        toast.success(`Published to Facebook (${fbPostId})`);
      } else if (status === "scheduled") {
        toast.success("Scheduled — the cron worker will publish it.");
      } else {
        toast.success("Draft saved");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
      setPublishing(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Content Studio"
        description="Describe a topic. The AI drafts a post you can save, schedule, or publish instantly."
        action={
          <Link to="/calendar">
            <Button variant="outline">
              <CalendarClock className="h-4 w-4 mr-2" /> Calendar
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-2xl p-6 space-y-4">
          <div>
            <Label htmlFor="topic">Topic / brief</Label>
            <Textarea
              id="topic"
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Announce our new feature for small business owners"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tone">Tone</Label>
              <Input id="tone" value={tone} onChange={(e) => setTone(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="lang">Language</Label>
              <Input id="lang" value={language} onChange={(e) => setLanguage(e.target.value)} />
            </div>
          </div>
          <Button
            onClick={generate}
            disabled={loading}
            className="w-full bg-gradient-primary text-primary-foreground shadow-glow-sm"
          >
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Wand2 className="h-4 w-4 mr-2" />}
            Draft with AI
          </Button>
        </div>

        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-display font-semibold">AI Draft</h3>
          </div>
          {!draft && !loading && <p className="text-sm text-muted-foreground">Your AI-generated post will appear here.</p>}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Thinking…
            </div>
          )}
          {draft && (
            <div className="space-y-4">
              <Textarea
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                rows={6}
                className="text-sm"
              />
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg glass">
                  <div className="text-muted-foreground">Predicted engagement</div>
                  <div className="font-display font-semibold mt-1">{draft.predictedEngagement}</div>
                </div>
                <div className="p-3 rounded-lg glass">
                  <div className="text-muted-foreground">Risk</div>
                  <div className="font-display font-semibold mt-1">{draft.risk}</div>
                </div>
              </div>
              <div className="text-xs text-muted-foreground p-3 rounded-lg bg-surface/40 border border-border">
                <span className="text-foreground font-semibold">Why: </span>
                {draft.reasoning}
              </div>

              <div className="space-y-3 pt-2 border-t border-border">
                <div>
                  <Label>Target Page</Label>
                  <Select value={selectedPage} onValueChange={setSelectedPage}>
                    <SelectTrigger>
                      <SelectValue placeholder={pages.length ? "Choose a Page" : "Connect a Page first"} />
                    </SelectTrigger>
                    <SelectContent>
                      {pages.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sched">Schedule for (optional)</Label>
                  <Input
                    id="sched"
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(e) => setScheduleAt(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => saveDraft("draft")} disabled={saving}>
                    Save draft
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => saveDraft("scheduled")} disabled={saving || !scheduleAt}>
                    <CalendarClock className="h-3 w-3 mr-1" /> Schedule
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => saveDraft("publish")}
                    disabled={saving || publishing}
                    className="bg-gradient-primary text-primary-foreground"
                  >
                    {publishing ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Send className="h-3 w-3 mr-1" />}
                    Publish now
                  </Button>
                  <Button size="sm" variant="ghost" onClick={generate}>
                    Regenerate
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
