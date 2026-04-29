import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Facebook, KeyRound, Eye, EyeOff, Save, ExternalLink } from "lucide-react";

interface CredentialRow {
  id: string;
  workspace_id: string;
  meta_app_id: string | null;
  meta_app_secret: string | null;
  meta_webhook_verify_token: string | null;
  meta_redirect_uri: string | null;
  meta_graph_version: string | null;
  updated_at: string;
}

export function MetaIntegrationCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [existing, setExisting] = useState<CredentialRow | null>(null);
  const [form, setForm] = useState({
    meta_app_id: "",
    meta_app_secret: "",
    meta_webhook_verify_token: "",
    meta_redirect_uri: typeof window !== "undefined" ? `${window.location.origin}/api/public/meta/oauth/callback` : "",
    meta_graph_version: "v21.0",
  });

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setLoading(false);
      return;
    }
    let { data: ws } = await supabase
      .from("workspaces")
      .select("id")
      .eq("owner_id", auth.user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    // Auto-create a workspace if the user somehow doesn't have one yet.
    if (!ws) {
      const { data: created, error: createErr } = await supabase
        .from("workspaces")
        .insert({
          name: `${auth.user.email?.split("@")[0] ?? "My"}'s Workspace`,
          owner_id: auth.user.id,
        })
        .select("id")
        .single();
      if (createErr) {
        toast.error(`Could not create workspace: ${createErr.message}`);
        setLoading(false);
        return;
      }
      ws = created;
    }
    setWorkspaceId(ws.id);

    const { data: cred } = await supabase
      .from("integration_credentials")
      .select("*")
      .eq("workspace_id", ws.id)
      .eq("provider", "meta")
      .maybeSingle();

    if (cred) {
      setExisting(cred as CredentialRow);
      setForm({
        meta_app_id: cred.meta_app_id ?? "",
        meta_app_secret: cred.meta_app_secret ?? "",
        meta_webhook_verify_token: cred.meta_webhook_verify_token ?? "",
        meta_redirect_uri: cred.meta_redirect_uri ?? form.meta_redirect_uri,
        meta_graph_version: cred.meta_graph_version ?? "v21.0",
      });
    }
    setLoading(false);
  }

  async function save() {
    if (!workspaceId) {
      toast.error("No workspace found");
      return;
    }
    setSaving(true);
    const payload = {
      workspace_id: workspaceId,
      provider: "meta",
      ...form,
    };

    const { error } = existing
      ? await supabase.from("integration_credentials").update(payload).eq("id", existing.id)
      : await supabase.from("integration_credentials").insert(payload);

    setSaving(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Meta credentials saved");
      void load();
    }
  }

  const isConfigured = !!(existing?.meta_app_id && existing?.meta_app_secret);
  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/meta/webhook`
      : "/api/public/meta/webhook";

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start justify-between mb-1">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-primary grid place-items-center shadow-glow-sm">
            <Facebook className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h3 className="font-display font-semibold">Meta Integration</h3>
            <p className="text-xs text-muted-foreground">Facebook Pages, Messenger & Graph API</p>
          </div>
        </div>
        <Badge variant={isConfigured ? "default" : "secondary"} className={isConfigured ? "bg-primary/20 text-primary border-primary/30" : ""}>
          {isConfigured ? "Configured" : "Not configured"}
        </Badge>
      </div>

      <p className="text-sm text-muted-foreground mt-4 mb-6">
        Paste your Meta App credentials below. These are stored encrypted in your workspace database — not in environment variables —
        so you can manage them entirely from the dashboard. Get them from{" "}
        <a
          href="https://developers.facebook.com/apps"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline inline-flex items-center gap-1"
        >
          developers.facebook.com <ExternalLink className="h-3 w-3" />
        </a>
        .
      </p>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (
        <div className="space-y-4">
          <div>
            <Label htmlFor="app_id">Meta App ID</Label>
            <Input
              id="app_id"
              placeholder="e.g. 1234567890123456"
              value={form.meta_app_id}
              onChange={(e) => setForm({ ...form, meta_app_id: e.target.value })}
            />
          </div>

          <div>
            <Label htmlFor="app_secret">Meta App Secret</Label>
            <div className="relative">
              <Input
                id="app_secret"
                type={showSecret ? "text" : "password"}
                placeholder="••••••••••••••••••••••••••••••••"
                value={form.meta_app_secret}
                onChange={(e) => setForm({ ...form, meta_app_secret: e.target.value })}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowSecret((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showSecret ? "Hide secret" : "Show secret"}
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor="verify_token">Webhook Verify Token</Label>
            <Input
              id="verify_token"
              placeholder="Any random string you choose"
              value={form.meta_webhook_verify_token}
              onChange={(e) => setForm({ ...form, meta_webhook_verify_token: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">
              You'll paste the same value into Meta's Webhook configuration.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="redirect_uri">OAuth Redirect URI</Label>
              <Input
                id="redirect_uri"
                value={form.meta_redirect_uri}
                onChange={(e) => setForm({ ...form, meta_redirect_uri: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="graph_version">Graph API Version</Label>
              <Input
                id="graph_version"
                value={form.meta_graph_version}
                onChange={(e) => setForm({ ...form, meta_graph_version: e.target.value })}
              />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs space-y-2">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <KeyRound className="h-3.5 w-3.5" /> Configure these URLs in your Meta App
            </div>
            <div className="font-mono text-muted-foreground break-all">
              <span className="text-foreground">Redirect URI:</span> {form.meta_redirect_uri}
            </div>
            <div className="font-mono text-muted-foreground break-all">
              <span className="text-foreground">Webhook Callback URL:</span> {webhookUrl}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              onClick={save}
              disabled={saving || !form.meta_app_id || !form.meta_app_secret}
              className="bg-gradient-primary text-primary-foreground shadow-glow-sm"
            >
              <Save className="h-4 w-4 mr-2" />
              {saving ? "Saving…" : existing ? "Update credentials" : "Save credentials"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
