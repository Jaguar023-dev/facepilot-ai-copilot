import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Rocket, Trash2, Plane } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { listAutopilot, upsertAutopilot, deleteAutopilot } from "@/server/autopilot.functions";
import { toast } from "sonner";

function AutopilotErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <PageContainer>
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <Plane className="h-12 w-12 text-muted-foreground" />
        <h2 className="font-display text-xl font-semibold">Failed to load Auto-Pilot</h2>
        <p className="text-sm text-muted-foreground max-w-md text-center">
          {error?.message || "An unexpected error occurred. Please try again."}
        </p>
        <Button onClick={() => { router.invalidate(); reset(); }} className="bg-gradient-primary text-primary-foreground">
          Try again
        </Button>
      </div>
    </PageContainer>
  );
}

export const Route = createFileRoute("/_authenticated/autopilot")({
  head: () => ({ meta: [{ title: "Auto-Pilot — FACEPILOT AI" }] }),
  component: AutopilotPage,
  errorComponent: AutopilotErrorComponent,
});

interface PageOpt { id: string; name: string }
interface Config {
  id: string; page_id: string; topic: string; tone: string; language: string;
  interval_minutes: number; enabled: boolean; last_run_at: string | null;
  next_run_at: string; last_error: string | null;
}

function AutopilotPage() {
  const [pages, setPages] = useState<PageOpt[]>([]);
  const [configs, setConfigs] = useState<Config[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [pageId, setPageId] = useState("");
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("friendly, on-brand, with a clear CTA");
  const [language, setLanguage] = useState("English");
  const [interval, setInterval] = useState(60);
  const [enabled, setEnabled] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const { data: pageData } = await supabase.from("pages").select("id, name");
      const safePages = Array.isArray(pageData) ? (pageData as PageOpt[]) : [];
      setPages(safePages);
      if (safePages.length > 0 && !pageId) setPageId(safePages[0].id);
      try {
        const r = await listAutopilot();
        setConfigs(Array.isArray(r?.configs) ? (r.configs as Config[]) : []);
      } catch (serverErr) {
        console.error("listAutopilot failed:", serverErr);
        setConfigs([]);
        const msg = serverErr instanceof Error ? serverErr.message : String(serverErr);
        if (!msg.includes("Unauthorized") && !msg.includes("401")) {
          toast.error(msg || "Failed to load autopilot configs");
        }
      }
    } catch (e) {
      console.error("refresh failed:", e);
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function save() {
    if (!pageId) { toast.error("Choose a Page"); return; }
    if (topic.trim().length < 3) { toast.error("Add a topic / brief"); return; }
    if (interval < 5) { toast.error("Interval must be at least 5 minutes"); return; }
    setSaving(true);
    try {
      await upsertAutopilot({
        data: { pageId, topic, tone, language, intervalMinutes: interval, enabled },
      });
      toast.success("Auto-pilot saved");
      setTopic("");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(cfg: Config) {
    try {
      await upsertAutopilot({
        data: {
          pageId: cfg.page_id,
          topic: cfg.topic,
          tone: cfg.tone,
          language: cfg.language,
          intervalMinutes: cfg.interval_minutes,
          enabled: !cfg.enabled,
        },
      });
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function remove(id: string) {
    try {
      await deleteAutopilot({ data: { id } });
      toast.success("Removed");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  function pageName(id: string) {
    return pages.find((p) => p.id === id)?.name ?? "Unknown Page";
  }

  return (
    <PageContainer>
      <PageHeader
        title="Auto-Pilot"
        description="Hands-off posting. Set an interval, and AI will draft and publish on your Page automatically."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Plane className="h-4 w-4 text-primary" />
            <h3 className="font-display font-semibold">New auto-pilot rule</h3>
          </div>

          <div>
            <Label>Target Page</Label>
            <Select value={pageId} onValueChange={setPageId}>
              <SelectTrigger>
                <SelectValue placeholder={pages.length ? "Choose a Page" : "Connect a Page first"} />
              </SelectTrigger>
              <SelectContent>
                {pages.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="topic">Topic / brief</Label>
            <Textarea
              id="topic"
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Daily motivational quotes for entrepreneurs, with a question at the end"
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

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <Label htmlFor="interval">Interval (minutes)</Label>
              <Input
                id="interval"
                type="number"
                min={5}
                max={10080}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Min 5 min · 60 = hourly · 1440 = daily
              </p>
            </div>
            <div className="flex items-center gap-3 pb-2">
              <Switch checked={enabled} onCheckedChange={setEnabled} id="enabled" />
              <Label htmlFor="enabled">Enabled</Label>
            </div>
          </div>

          <Button
            onClick={save}
            disabled={saving || !pageId}
            className="w-full bg-gradient-primary text-primary-foreground shadow-glow-sm"
          >
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Rocket className="h-4 w-4 mr-2" />}
            Save auto-pilot
          </Button>
        </div>

        <div className="glass rounded-2xl p-6">
          <h3 className="font-display font-semibold mb-4">Active rules</h3>
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          )}
          {!loading && configs.length === 0 && (
            <p className="text-sm text-muted-foreground">No auto-pilot rules yet.</p>
          )}
          <div className="space-y-3">
            {configs.map((cfg) => (
              <div key={cfg.id} className="p-4 rounded-xl border border-border bg-surface/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm">{pageName(cfg.page_id)}</div>
                  <div className="flex items-center gap-2">
                    <Badge variant={cfg.enabled ? "default" : "secondary"}>
                      {cfg.enabled ? "Active" : "Paused"}
                    </Badge>
                    <Switch checked={cfg.enabled} onCheckedChange={() => toggle(cfg)} />
                    <Button size="icon" variant="ghost" onClick={() => remove(cfg.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground line-clamp-2">{cfg.topic}</div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Every {cfg.interval_minutes} min</span>
                  <span>·</span>
                  <span>Lang: {cfg.language}</span>
                  <span>·</span>
                  <span>Next: {new Date(cfg.next_run_at).toLocaleString()}</span>
                </div>
                {cfg.last_error && (
                  <div className="text-xs text-destructive">Last error: {cfg.last_error}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
