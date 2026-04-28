import { createFileRoute } from "@tanstack/react-router";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/StatCard";
import { BarChart3 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: "Analytics — FACEPILOT AI" }] }),
  component: () => (
    <PageContainer>
      <PageHeader title="Analytics" description="Sentiment trends, audience growth, AI activity, response times, and conversion metrics." />
      <EmptyState icon={BarChart3} title="No analytics yet" description="Once your Pages are connected and posts go out, performance data will populate here." />
    </PageContainer>
  ),
});
