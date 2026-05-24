import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard, EmptyState } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Facebook, FileText, MessageSquare, ShieldCheck, TrendingUp, Sparkles, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — FACEPILOT AI" }] }),
  component: Dashboard,
});

function Dashboard() {
  const [pageCount, setPageCount] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);

  useEffect(() => {
    (async () => {
      const { count: pc } = await supabase.from("pages").select("*", { count: "exact", head: true });
      const { count: ap } = await supabase.from("approvals").select("*", { count: "exact", head: true }).eq("status", "pending");
      setPageCount(pc ?? 0);
      setPendingApprovals(ap ?? 0);
    })();
  }, []);

  async function connectFacebook() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    window.location.href = `/api/public/meta/oauth/start?user_id=${session.user.id}&scope=pages`;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Mission Control"
        description="Your AI is monitoring everything. Here's what's happening across your connected Pages."
        action={
          <div className="flex gap-2">
            <Button onClick={connectFacebook} className="bg-[#1877F2] hover:bg-[#1565d8] text-white shadow-glow-sm">
              <Facebook className="h-4 w-4 mr-2" /> Continue with Facebook
            </Button>
            <Link to="/pages">
              <Button variant="outline">Manage Pages</Button>
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard label="Connected Pages" value={pageCount} icon={Facebook} />
        <StatCard label="Pending Approvals" value={pendingApprovals} icon={ShieldCheck} change="Human review needed" trend="flat" />
        <StatCard label="AI Drafts Today" value="0" icon={Sparkles} change="—" trend="flat" />
        <StatCard label="Trends Spotted" value="0" icon={TrendingUp} change="—" trend="flat" />
      </div>

      {pageCount === 0 && (
        <EmptyState
          icon={Facebook}
          title="No Facebook Pages connected yet"
          description="Connect your Facebook account to start letting FACEPILOT AI learn your brand voice and assist with your Pages."
          action={
            <Link to="/pages">
              <Button className="bg-gradient-primary text-primary-foreground">
                Connect Facebook <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          }
        />
      )}

      {pageCount > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold">Recent AI Activity</h3>
              <Link to="/audit" className="text-xs text-primary hover:underline">View all</Link>
            </div>
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          </div>
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold">Approval Queue</h3>
              <Link to="/approvals" className="text-xs text-primary hover:underline">Open queue</Link>
            </div>
            <p className="text-sm text-muted-foreground">Nothing waiting.</p>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
