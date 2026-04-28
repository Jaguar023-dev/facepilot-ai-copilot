import { createFileRoute } from "@tanstack/react-router";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { TrendingUp } from "lucide-react";

export const Route = createFileRoute("/_authenticated/trends")({
  head: () => ({ meta: [{ title: "Trends — FACEPILOT AI" }] }),
  component: () => (
    <PageContainer>
      <PageHeader title="Trend Discovery" description="Local, regional, and global trends ranked by relevance to your Pages." />
      <EmptyState icon={TrendingUp} title="Scanning for trends" description="Trend signals appear here once your Pages are connected and the AI has analyzed your audience." />
    </PageContainer>
  ),
});
