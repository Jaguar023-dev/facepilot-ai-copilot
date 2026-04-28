import { createFileRoute } from "@tanstack/react-router";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { MessageSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [{ title: "Inbox — FACEPILOT AI" }] }),
  component: () => (
    <PageContainer>
      <PageHeader title="Unified Inbox" description="Messenger conversations and comments across all your Pages, with AI replies drafted for you." />
      <EmptyState icon={MessageSquare} title="Inbox is quiet" description="When messages and comments arrive on your connected Pages, they'll appear here with AI-suggested replies." />
    </PageContainer>
  ),
});
