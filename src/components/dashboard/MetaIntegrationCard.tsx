import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Facebook, KeyRound, ExternalLink, ShieldCheck, Save, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  checkMetaConfig,
  getMetaCredentials,
  saveMetaCredentials,
  clearMetaCredentials,
} from "@/server/meta.functions";

type Status = {
  configured: boolean;
  hasVerifyToken: boolean;
  source: "workspace" | "env" | "none";
};

export function MetaIntegrationCard() {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [graphVersion, setGraphVersion] = useState("v21.0");
  const [hasSecret, setHasSecret] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const s = await checkMetaConfig();
      setStatus(s);
      try {
        const creds = await getMetaCredentials();
        setCanEdit(true);
        setAppId(creds.meta_app_id);
        setAppSecret("");
        setVerifyToken(creds.meta_webhook_verify_token);
        setRedirectUri(creds.meta_redirect_uri);
        setGraphVersion(creds.meta_graph_version);
        setHasSecret(creds.has_secret);
        setUpdatedAt(creds.updated_at);
      } catch {
        setCanEdit(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const onSave = async () => {
    const safeAppId = (appId ?? "").trim();
    const safeSecret = (appSecret ?? "").trim();
    const safeVerify = (verifyToken ?? "").trim();
    const safeRedirect = (redirectUri ?? "").trim();
    const safeGraph = (graphVersion ?? "").trim() || "v21.0";
    if (!safeAppId) {
      toast.error("App ID is required");
      return;
    }
    if (!hasSecret && !safeSecret) {
      toast.error("App Secret is required");
      return;
    }
    setSaving(true);
    try {
      await saveMetaCredentials({
        data: {
          meta_app_id: safeAppId,
          meta_app_secret: safeSecret,
          meta_webhook_verify_token: safeVerify,
          meta_redirect_uri: safeRedirect,
          meta_graph_version: safeGraph,
        },
      });
      toast.success("Meta credentials updated");
      setAppSecret("");
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const onClear = async () => {
    if (!confirm("Remove this workspace's Meta credentials? The platform default (env) will be used instead.")) return;
    setClearing(true);
    try {
      await clearMetaCredentials();
      toast.success("Workspace credentials removed");
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to clear");
    } finally {
      setClearing(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const callbackUri = `${origin}/api/public/meta/oauth/callback`;
  const webhookUrl = `${origin}/api/public/meta/webhook`;

  const sourceLabel =
    status?.source === "workspace"
      ? "Workspace override"
      : status?.source === "env"
        ? "Platform default"
        : "Not configured";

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
        <Badge
          variant={status?.configured ? "default" : "secondary"}
          className={status?.configured ? "bg-primary/20 text-primary border-primary/30" : ""}
        >
          {loading ? "Checking…" : sourceLabel}
        </Badge>
      </div>

      {canEdit ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-primary mt-0.5" />
            <p className="text-muted-foreground leading-relaxed">
              Credentials are stored encrypted and scoped to this workspace. Only the workspace owner or an
              admin can edit them. Update them anytime — changes take effect immediately for new OAuth flows
              and webhook calls.
              {updatedAt && (
                <span className="block mt-1 text-foreground">
                  Last updated: {new Date(updatedAt).toLocaleString()}
                </span>
              )}
            </p>
          </div>

          <div className="grid gap-3">
            <div>
              <Label htmlFor="meta-app-id">App ID</Label>
              <Input
                id="meta-app-id"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="e.g. 1234567890123456"
                autoComplete="off"
              />
            </div>
            <div>
              <Label htmlFor="meta-app-secret">
                App Secret {hasSecret && <span className="text-muted-foreground font-normal">(leave blank to keep current)</span>}
              </Label>
              <Input
                id="meta-app-secret"
                type="password"
                value={appSecret}
                onChange={(e) => setAppSecret(e.target.value)}
                placeholder={hasSecret ? "••••••••••••" : "Paste from Meta App Dashboard"}
                autoComplete="new-password"
              />
            </div>
            <div>
              <Label htmlFor="meta-verify-token">Webhook Verify Token <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input
                id="meta-verify-token"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Any random string you set in Meta webhook config"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="meta-redirect">Redirect URI <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input
                  id="meta-redirect"
                  value={redirectUri}
                  onChange={(e) => setRedirectUri(e.target.value)}
                  placeholder={callbackUri}
                />
              </div>
              <div>
                <Label htmlFor="meta-graph">Graph API version</Label>
                <Input
                  id="meta-graph"
                  value={graphVersion}
                  onChange={(e) => setGraphVersion(e.target.value)}
                  placeholder="v21.0"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={onSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save credentials
            </Button>
            {status?.source === "workspace" && (
              <Button variant="outline" onClick={onClear} disabled={clearing}>
                {clearing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                Remove workspace override
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4 text-sm space-y-2">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" /> Managed by your workspace owner
          </div>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Only the workspace owner or an admin can edit Meta credentials. Ask them to update the App ID,
            App Secret, or Webhook Verify Token from the Settings page.
          </p>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <KeyRound className="h-3.5 w-3.5" /> Configure these URLs in your Meta App
        </div>
        <div className="font-mono text-muted-foreground break-all">
          <span className="text-foreground">OAuth Redirect URI:</span> {callbackUri}
        </div>
        <div className="font-mono text-muted-foreground break-all">
          <span className="text-foreground">Webhook Callback URL:</span> {webhookUrl}
        </div>
        <a
          href="https://developers.facebook.com/apps"
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline inline-flex items-center gap-1 pt-1"
        >
          Open Meta for Developers <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
