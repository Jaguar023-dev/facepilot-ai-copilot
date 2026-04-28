import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { acceptInvite } from "@/server/team.functions";
import { Button } from "@/components/ui/button";
import { Loader2, Mail, ArrowRight } from "lucide-react";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [{ title: "Accept invite — FACEPILOT AI" }] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = useParams({ from: "/invite/$token" });
  const { isAuthenticated, loading, user } = useAuth();
  const navigate = useNavigate();
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      try {
        sessionStorage.setItem("facepilot.pendingInvite", token);
      } catch {
        /* ignore */
      }
      void navigate({ to: "/auth" });
    }
  }, [loading, isAuthenticated, navigate, token]);

  async function accept() {
    setAccepting(true);
    try {
      const r = await acceptInvite({ data: { token } });
      try {
        localStorage.setItem("facepilot.activeWorkspaceId", r.workspaceId);
      } catch {
        /* ignore */
      }
      toast.success("Invite accepted — welcome!");
      void navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to accept");
    } finally {
      setAccepting(false);
    }
  }

  if (loading || !isAuthenticated) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen grid place-items-center px-6">
      <div className="glass rounded-3xl p-8 max-w-md w-full text-center">
        <Logo />
        <div className="mt-6 mx-auto h-14 w-14 rounded-full bg-gradient-primary grid place-items-center">
          <Mail className="h-6 w-6 text-primary-foreground" />
        </div>
        <h1 className="font-display text-xl font-semibold mt-4">Workspace invite</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Signed in as <span className="text-foreground font-medium">{user?.email}</span>. Accept the invite to join the
          workspace.
        </p>
        <Button
          onClick={accept}
          disabled={accepting}
          className="w-full mt-6 bg-gradient-primary text-primary-foreground"
        >
          {accepting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ArrowRight className="h-4 w-4 mr-2" />}
          Accept invite
        </Button>
      </div>
    </div>
  );
}
