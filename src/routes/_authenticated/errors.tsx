import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { listErrorLogs, clearMyErrorLogs } from "@/server/errors.functions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loader2, RefreshCw, Trash2, Download, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/errors")({
  component: ErrorsPage,
});

function ErrorsPage() {
  const list = useServerFn(listErrorLogs);
  const clear = useServerFn(clearMyErrorLogs);
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["error-logs"],
    queryFn: () => list({ data: { limit: 200 } }),
  });

  const clearMut = useMutation({
    mutationFn: () => clear({}),
    onSuccess: () => {
      toast.success("Cleared your error logs");
      qc.invalidateQueries({ queryKey: ["error-logs"] });
    },
  });

  const logs = (data?.logs ?? []).filter((l: any) => {
    if (!filter) return true;
    const hay = `${l.source} ${l.message} ${JSON.stringify(l.context)}`.toLowerCase();
    return hay.includes(filter.toLowerCase());
  });

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `error-logs-${new Date().toISOString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Error Logs"
        description="All errors captured across the platform — pages, posting, integrations, client crashes."
        icon={AlertTriangle}
      />

      <div className="flex flex-wrap gap-2 items-center">
        <Input
          placeholder="Filter by source, message, context…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="max-w-md"
        />
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
        <Button variant="outline" size="sm" onClick={downloadJson} disabled={!logs.length}>
          <Download className="h-4 w-4 mr-2" /> Download JSON
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => clearMut.mutate()}
          disabled={clearMut.isPending || !logs.length}
        >
          <Trash2 className="h-4 w-4 mr-2" /> Clear mine
        </Button>
        <Badge variant="secondary" className="ml-auto">
          {logs.length} entries
        </Badge>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : logs.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          No errors logged. 🎉
        </Card>
      ) : (
        <div className="space-y-3">
          {logs.map((log: any) => (
            <Card key={log.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={log.level === "error" ? "destructive" : "secondary"}>
                  {log.level}
                </Badge>
                <Badge variant="outline">{log.source}</Badge>
                <span className="text-muted-foreground">
                  {new Date(log.created_at).toLocaleString()}
                </span>
                {log.url && (
                  <span className="text-muted-foreground truncate max-w-xs">{log.url}</span>
                )}
              </div>
              <div className="font-medium text-sm">{log.message}</div>
              <pre className="text-xs bg-muted/40 rounded p-3 overflow-x-auto max-h-72">
{JSON.stringify(
  {
    id: log.id,
    source: log.source,
    level: log.level,
    message: log.message,
    url: log.url,
    context: log.context,
    stack: log.stack,
    created_at: log.created_at,
  },
  null,
  2,
)}
              </pre>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
