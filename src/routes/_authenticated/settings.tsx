import { createFileRoute } from "@tanstack/react-router";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { FacebookConnectionCard } from "@/components/dashboard/FacebookConnectionCard";
import { TeamMembersCard } from "@/components/dashboard/TeamMembersCard";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — FACEPILOT AI" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useAuth();
  return (
    <PageContainer>
      <PageHeader title="Settings" description="Manage your account, team, and integrations." />
      <div className="grid gap-6 max-w-3xl">
        <div className="glass rounded-2xl p-6">
          <h3 className="font-display font-semibold mb-4">Account</h3>
          <div className="space-y-4">
            <div>
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
            </div>
          </div>
        </div>

        <TeamMembersCard />
        <FacebookConnectionCard />
      </div>
    </PageContainer>
  );
}
