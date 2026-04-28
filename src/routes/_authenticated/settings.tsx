import { createFileRoute } from "@tanstack/react-router";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — FACEPILOT AI" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user } = useAuth();
  return (
    <PageContainer>
      <PageHeader title="Settings" description="Manage your account, integrations, and AI preferences." />
      <div className="grid gap-6 max-w-2xl">
        <div className="glass rounded-2xl p-6">
          <h3 className="font-display font-semibold mb-4">Account</h3>
          <div className="space-y-4">
            <div>
              <Label>Email</Label>
              <Input value={user?.email ?? ""} disabled />
            </div>
          </div>
        </div>
        <div className="glass rounded-2xl p-6">
          <h3 className="font-display font-semibold mb-1">Meta Integration</h3>
          <p className="text-sm text-muted-foreground mb-4">
            To connect real Facebook Pages, your Meta App needs to be created at developers.facebook.com and approved for the required permissions (pages_show_list, pages_manage_posts, pages_messaging, pages_read_engagement, pages_manage_engagement). Add your Facebook App ID and Secret as project secrets to enable OAuth.
          </p>
          <Button variant="outline" disabled>Configure Meta App (coming next)</Button>
        </div>
      </div>
    </PageContainer>
  );
}
