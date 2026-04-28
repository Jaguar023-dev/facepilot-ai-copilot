import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Facebook, ExternalLink } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/pages")({
  head: () => ({ meta: [{ title: "Pages — FACEPILOT AI" }] }),
  component: PagesPage,
});

interface PageRow {
  id: string;
  name: string;
  category: string | null;
  follower_count: number | null;
  assistant_enabled: boolean | null;
}

function PagesPage() {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from("pages").select("id, name, category, follower_count, assistant_enabled");
    setPages(data ?? []);
    setLoading(false);
  }

  async function toggle(id: string, val: boolean) {
    const { error } = await supabase.from("pages").update({ assistant_enabled: val }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success(val ? "Assistant enabled" : "Assistant paused"); load(); }
  }

  function connectFacebook() {
    toast.info("Meta App credentials required. See Settings → Integrations to configure your Facebook App ID.");
  }

  return (
    <PageContainer>
      <PageHeader
        title="Facebook Pages"
        description="Pages you've connected to FACEPILOT AI. Toggle the AI assistant per Page."
        action={
          <Button onClick={connectFacebook} className="bg-gradient-primary text-primary-foreground shadow-glow-sm">
            <Facebook className="h-4 w-4 mr-2" /> Connect Facebook
          </Button>
        }
      />

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : pages.length === 0 ? (
        <EmptyState
          icon={Facebook}
          title="No Pages connected"
          description="Connect Facebook via Meta OAuth to fetch the Pages you manage. Your Meta App needs the pages_show_list and pages_manage_metadata permissions approved."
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
                <div>
                  <div className="font-display font-semibold">{p.name}</div>
                  <div className="text-xs text-muted-foreground mt-1">{p.category ?? "Page"} · {p.follower_count ?? 0} followers</div>
                </div>
                <Switch checked={!!p.assistant_enabled} onCheckedChange={(v) => toggle(p.id, v)} />
              </div>
              <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{p.assistant_enabled ? "AI active" : "Paused"}</span>
                <Button size="sm" variant="ghost" className="h-7 text-xs">Configure <ExternalLink className="h-3 w-3 ml-1" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
