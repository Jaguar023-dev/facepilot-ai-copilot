import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Facebook, RefreshCw, Sparkles, Loader2, Settings } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { syncFacebookPages, scanBrandVoice } from "@/server/meta.functions";

export const Route = createFileRoute("/_authenticated/pages")({
  head: () => ({ meta: [{ title: "Pages — FACEPILOT AI" }] }),
  component: PagesPage,
  validateSearch: (s: Record<string, unknown>): { meta_connected?: string; meta_error?: string; pages?: string } => ({
    meta_connected: typeof s.meta_connected === "string" ? s.meta_connected : undefined,
    meta_error: typeof s.meta_error === "string" ? s.meta_error : undefined,
    pages: typeof s.pages === "string" ? s.pages : undefined,
  }),
});

interface PageRow {
  id: string;
  name: string;
  category: string | null;
  follower_count: number | null;
  assistant_enabled: boolean | null;
  picture_url: string | null;
}

function PagesPage() {
  const router = useRouter();
  const search = Route.useSearch();
  const [pages, setPages] = useState<PageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [hasCreds, setHasCreds] = useState(false);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    if (search.meta_connected) toast.success(`Connected ${search.pages ?? 0} Page(s) from Facebook`);
    if (search.meta_error) toast.error(`Meta error: ${search.meta_error}`);
  }, [search.meta_connected, search.meta_error, search.pages]);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    setUserId(u.user?.id ?? null);

    const { data: ws } = await supabase
      .from("workspaces")
      .select("id")
      .eq("owner_id", u.user?.id ?? "")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    setWorkspaceId(ws?.id ?? null);

    if (ws) {
      const { data: cred } = await supabase
        .from("integration_credentials")
        .select("meta_app_id, meta_app_secret")
        .eq("workspace_id", ws.id)
        .eq("provider", "meta")
        .maybeSingle();
      setHasCreds(!!(cred?.meta_app_id && cred?.meta_app_secret));
    }

    const { data } = await supabase
      .from("pages")
      .select("id, name, category, follower_count, assistant_enabled, picture_url");
    setPages(data ?? []);
    setLoading(false);
  }

  async function toggle(id: string, val: boolean) {
    const { error } = await supabase.from("pages").update({ assistant_enabled: val }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(val ? "Assistant enabled" : "Assistant paused");
      void load();
    }
  }

  function connectFacebook() {
    if (!hasCreds) {
      toast.error("Add your Meta App ID and Secret in Settings first.");
      router.navigate({ to: "/settings" });
      return;
    }
    if (!workspaceId || !userId) {
      toast.error("Workspace not ready");
      return;
    }
    const u = `/api/public/meta/oauth/start?user_id=${userId}&workspace_id=${workspaceId}`;
    window.location.href = u;
  }

  async function sync() {
    setSyncing(true);
    try {
      const r = await syncFacebookPages();
      toast.success(`Synced ${r.synced} Page(s)`);
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function scan(pageId: string) {
    setScanningId(pageId);
    try {
      await scanBrandVoice({ data: { pageId } });
      toast.success("Brand voice analyzed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setScanningId(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Facebook Pages"
        description="Pages you've connected to FACEPILOT AI. Toggle the AI assistant per Page."
        action={
          <div className="flex gap-2">
            {pages.length > 0 && (
              <Button variant="outline" onClick={sync} disabled={syncing}>
                {syncing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                Sync
              </Button>
            )}
            <Button onClick={connectFacebook} className="bg-gradient-primary text-primary-foreground shadow-glow-sm">
              <Facebook className="h-4 w-4 mr-2" /> Connect Facebook
            </Button>
          </div>
        }
      />

      {!hasCreds && (
        <div className="glass rounded-2xl p-5 mb-6 flex items-start justify-between gap-4 border border-primary/20">
          <div className="text-sm">
            <div className="font-display font-semibold mb-1">Meta credentials required</div>
            <div className="text-muted-foreground">
              Add your Meta App ID and Secret in Settings to enable the Connect Facebook flow.
            </div>
          </div>
          <Link to="/settings">
            <Button variant="outline" size="sm">
              <Settings className="h-4 w-4 mr-2" /> Open Settings
            </Button>
          </Link>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : pages.length === 0 ? (
        <EmptyState
          icon={Facebook}
          title="No Pages connected"
          description="Connect Facebook via Meta OAuth to fetch the Pages you manage."
          action={
            <Button onClick={connectFacebook} className="bg-gradient-primary text-primary-foreground">
              <Facebook className="h-4 w-4 mr-2" /> Connect Facebook
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pages.map((p) => (
            <div key={p.id} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  {p.picture_url ? (
                    <img src={p.picture_url} alt="" className="h-10 w-10 rounded-full object-cover" />
                  ) : (
                    <div className="h-10 w-10 rounded-full bg-gradient-primary grid place-items-center">
                      <Facebook className="h-5 w-5 text-primary-foreground" />
                    </div>
                  )}
                  <div>
                    <div className="font-display font-semibold">{p.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {p.category ?? "Page"} · {p.follower_count ?? 0} followers
                    </div>
                  </div>
                </div>
                <Switch checked={!!p.assistant_enabled} onCheckedChange={(v) => toggle(p.id, v)} />
              </div>
              <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{p.assistant_enabled ? "AI active" : "Paused"}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => scan(p.id)}
                  disabled={scanningId === p.id}
                >
                  {scanningId === p.id ? (
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3 mr-1" />
                  )}
                  Analyze brand voice
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
