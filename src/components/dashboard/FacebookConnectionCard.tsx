import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Facebook, ShieldCheck, Loader2, RefreshCcw, LogOut, AlertTriangle } from "lucide-react";
import { useFacebookSession } from "@/hooks/useFacebookSession";

function fmtRelative(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds <= 0) return "expired";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor(seconds / 60);
  return `${hours}h ${mins % 60}m`;
}

const healthClass: Record<string, string> = {
  healthy: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  expiring: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  expired: "bg-destructive/20 text-destructive border-destructive/30",
  disconnected: "bg-muted text-muted-foreground border-border",
};

export function FacebookConnectionCard() {
  const { session, isLoading, connecting, connect, signOut, refetch } = useFacebookSession();

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-primary grid place-items-center shadow-glow-sm">
            <Facebook className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h3 className="font-display font-semibold">Facebook Connection</h3>
            <p className="text-xs text-muted-foreground">Authenticated via Facebook Login SDK</p>
          </div>
        </div>
        {session && (
          <Badge variant="outline" className={healthClass[session.health]}>
            {session.health}
          </Badge>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : !session?.connected ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <p className="text-muted-foreground leading-relaxed">
              Connect with Facebook to enable Pages, Messenger, comments, analytics, and AI publishing.
              Your access token is exchanged for a long-lived (~60 day) token and refreshed automatically
              while you use the app.
            </p>
          </div>
          <Button onClick={connect} disabled={connecting} className="bg-gradient-primary text-primary-foreground">
            {connecting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Facebook className="h-4 w-4 mr-2" />}
            Connect Facebook
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="text-xs text-muted-foreground">FB User ID</div>
              <div className="font-mono text-xs truncate">{session.fb_user_id}</div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="text-xs text-muted-foreground">Expires in</div>
              <div className="font-medium">{fmtRelative(session.seconds_until_expiry)}</div>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="text-xs text-muted-foreground">Last refreshed</div>
              <div className="text-xs">
                {session.last_refreshed_at
                  ? new Date(session.last_refreshed_at).toLocaleString()
                  : "—"}
              </div>
            </div>
          </div>

          {session.health === "expiring" && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Token expires soon — refresh now to keep automations running.
            </div>
          )}
          {session.health === "expired" && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Token expired. Reconnect to resume Page operations.
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={connect} disabled={connecting} size="sm">
              {connecting ? <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5 mr-2" />}
              Refresh token
            </Button>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Check status
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-3.5 w-3.5 mr-2" /> Disconnect
            </Button>
          </div>

          {session.granted_scopes.length > 0 && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Granted permissions ({session.granted_scopes.length})</summary>
              <div className="mt-2 flex flex-wrap gap-1">
                {session.granted_scopes.map((s) => (
                  <Badge key={s} variant="outline" className="text-[10px]">
                    {s}
                  </Badge>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
