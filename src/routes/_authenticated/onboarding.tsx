import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { Check, Facebook, Settings, Sparkles, Loader2, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: "Get started — FACEPILOT AI" }] }),
  component: OnboardingPage,
});

interface Step {
  id: string;
  title: string;
  description: string;
  cta: string;
  to: string;
  icon: typeof Settings;
  done: boolean;
}

function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [hasCreds, setHasCreds] = useState(false);
  const [hasPages, setHasPages] = useState(false);
  const [hasIntel, setHasIntel] = useState(false);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const { data: ws } = await supabase
      .from("workspaces")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (ws) {
      const { data: cred } = await supabase
        .from("integration_credentials")
        .select("meta_app_id, meta_app_secret")
        .eq("workspace_id", ws.id)
        .eq("provider", "meta")
        .maybeSingle();
      setHasCreds(!!(cred?.meta_app_id && cred?.meta_app_secret));
    }
    const { count: pageCount } = await supabase.from("pages").select("*", { count: "exact", head: true });
    setHasPages((pageCount ?? 0) > 0);
    const { count: intelCount } = await supabase
      .from("page_intelligence")
      .select("*", { count: "exact", head: true })
      .eq("scan_status", "complete");
    setHasIntel((intelCount ?? 0) > 0);
    setLoading(false);
  }

  const steps: Step[] = [
    {
      id: "creds",
      title: "Add your Meta App credentials",
      description: "We use these to securely connect FACEPILOT AI to your Facebook Pages.",
      cta: "Open Settings",
      to: "/settings",
      icon: Settings,
      done: hasCreds,
    },
    {
      id: "pages",
      title: "Connect your Facebook Pages",
      description: "Sign in with Facebook and choose the Pages you want FACEPILOT to manage.",
      cta: "Connect a Page",
      to: "/pages",
      icon: Facebook,
      done: hasPages,
    },
    {
      id: "intel",
      title: "Analyze your brand voice",
      description: "Let the AI scan your recent posts to learn tone, audience, and themes.",
      cta: "Open Pages",
      to: "/pages",
      icon: Sparkles,
      done: hasIntel,
    },
  ];

  const allDone = steps.every((s) => s.done);
  const completed = steps.filter((s) => s.done).length;

  return (
    <div className="min-h-full px-6 py-12 max-w-3xl mx-auto">
      <div className="text-center mb-10">
        <Logo />
        <h1 className="font-display text-3xl font-semibold mt-6">Welcome{user?.email ? `, ${user.email.split("@")[0]}` : ""} 👋</h1>
        <p className="text-muted-foreground mt-2">
          Three quick steps and your AI copilot is live across your Pages.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 text-xs text-muted-foreground glass rounded-full px-3 py-1.5">
          <span>{completed} of {steps.length} complete</span>
          <div className="w-24 h-1 rounded-full bg-surface overflow-hidden">
            <div
              className="h-full bg-gradient-primary transition-all"
              style={{ width: `${(completed / steps.length) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center text-sm text-muted-foreground"><Loader2 className="inline h-4 w-4 animate-spin mr-2" /> Checking your setup…</div>
      ) : (
        <div className="space-y-3">
          {steps.map((s, i) => (
            <div
              key={s.id}
              className={`glass rounded-2xl p-5 flex items-center gap-4 transition-all ${
                s.done ? "opacity-60" : ""
              }`}
            >
              <div
                className={`h-10 w-10 rounded-full grid place-items-center shrink-0 ${
                  s.done ? "bg-success/20 text-success" : "bg-gradient-primary text-primary-foreground"
                }`}
              >
                {s.done ? <Check className="h-5 w-5" /> : <s.icon className="h-5 w-5" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs text-muted-foreground">Step {i + 1}</div>
                <div className="font-display font-semibold">{s.title}</div>
                <p className="text-sm text-muted-foreground mt-0.5">{s.description}</p>
              </div>
              {!s.done && (
                <Link to={s.to}>
                  <Button size="sm" variant="outline">
                    {s.cta} <ArrowRight className="h-3 w-3 ml-1" />
                  </Button>
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 flex justify-between items-center">
        <Button variant="ghost" onClick={() => navigate({ to: "/dashboard" })}>
          Skip for now
        </Button>
        {allDone && (
          <Button
            className="bg-gradient-primary text-primary-foreground"
            onClick={() => navigate({ to: "/dashboard" })}
          >
            Go to Mission Control <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        )}
      </div>
    </div>
  );
}
