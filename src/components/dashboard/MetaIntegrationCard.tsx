import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Facebook, KeyRound, ExternalLink, ShieldCheck } from "lucide-react";
import { checkMetaConfig } from "@/server/meta.functions";

export function MetaIntegrationCard() {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [hasVerifyToken, setHasVerifyToken] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const r = await checkMetaConfig();
        setConfigured(r.configured);
        setHasVerifyToken(r.hasVerifyToken);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const redirectUri = `${origin}/api/public/meta/oauth/callback`;
  const webhookUrl = `${origin}/api/public/meta/webhook`;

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
          variant={configured ? "default" : "secondary"}
          className={configured ? "bg-primary/20 text-primary border-primary/30" : ""}
        >
          {loading ? "Checking…" : configured ? "Configured" : "Not configured"}
        </Badge>
      </div>

      <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4 text-sm space-y-3">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Credentials managed via secure environment variables
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Your Meta App ID, App Secret and Webhook Verify Token are stored as encrypted server secrets —
          not in the database — and shared across your workspace. Update them in your project settings if needed.
        </p>
        <div className="grid gap-1 text-xs font-mono">
          <div>
            <span className="text-foreground">META_APP_ID:</span>{" "}
            <span className={configured ? "text-primary" : "text-destructive"}>
              {configured ? "set" : "missing"}
            </span>
          </div>
          <div>
            <span className="text-foreground">META_APP_SECRET:</span>{" "}
            <span className={configured ? "text-primary" : "text-destructive"}>
              {configured ? "set" : "missing"}
            </span>
          </div>
          <div>
            <span className="text-foreground">META_WEBHOOK_VERIFY_TOKEN:</span>{" "}
            <span className={hasVerifyToken ? "text-primary" : "text-muted-foreground"}>
              {hasVerifyToken ? "set" : "optional"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <KeyRound className="h-3.5 w-3.5" /> Configure these URLs in your Meta App
        </div>
        <div className="font-mono text-muted-foreground break-all">
          <span className="text-foreground">Redirect URI:</span> {redirectUri}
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
