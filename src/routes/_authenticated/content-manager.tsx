import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActivePage } from "@/hooks/useActivePage";
import { ActivePageSelector } from "@/components/dashboard/ActivePageSelector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Trash2,
  Download,
  Archive,
  RefreshCw,
  Sparkles,
  Copy,
  Pencil,
  LayoutGrid,
  List,
  Clock,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  syncPagePosts,
  startBulkOperation,
  controlBulkOperation,
  tickBulkWorker,
  editPagePost,
  duplicatePagePost,
  analyzePosts,
} from "@/lib/content-manager.functions";

export const Route = createFileRoute("/_authenticated/content-manager")({
  component: ContentManagerPage,
});

type DateRange =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "ytd"
  | "all";
type TypeFilter =
  | "all"
  | "image"
  | "video"
  | "reel"
  | "text"
  | "scheduled"
  | "draft"
  | "published"
  | "archived";
type ViewMode = "table" | "grid" | "timeline";

interface PostRow {
  id: string;
  fb_post_id: string;
  caption: string | null;
  post_type: string;
  thumbnail_url: string | null;
  media_url: string | null;
  permalink: string | null;
  status: string;
  published_at: string | null;
  scheduled_at: string | null;
  reactions: number;
  comments_count: number;
  shares_count: number;
  reach: number;
  impressions: number;
  hashtags: string[];
}

function rangeStart(r: DateRange): Date | null {
  const now = new Date();
  const d = new Date(now);
  switch (r) {
    case "today":
      d.setHours(0, 0, 0, 0);
      return d;
    case "yesterday":
      d.setDate(d.getDate() - 1);
      d.setHours(0, 0, 0, 0);
      return d;
    case "7d":
      d.setDate(d.getDate() - 7);
      return d;
    case "30d":
      d.setDate(d.getDate() - 30);
      return d;
    case "90d":
      d.setDate(d.getDate() - 90);
      return d;
    case "ytd":
      return new Date(now.getFullYear(), 0, 1);
    case "all":
      return null;
  }
}

function ContentManagerPage() {
  const { activePage } = useActivePage();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [dateRange, setDateRange] = useState<DateRange>("30d");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<ViewMode>("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeBulkOp, setActiveBulkOp] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [editPost, setEditPost] = useState<PostRow | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [analysis, setAnalysis] = useState<Record<string, unknown> | null>(null);

  const sync = useServerFn(syncPagePosts);
  const startBulk = useServerFn(startBulkOperation);
  const controlBulk = useServerFn(controlBulkOperation);
  const tick = useServerFn(tickBulkWorker);
  const editFn = useServerFn(editPagePost);
  const dupFn = useServerFn(duplicatePagePost);
  const analyzeFn = useServerFn(analyzePosts);

  // Posts query (RLS-scoped via browser supabase client)
  const postsQuery = useQuery({
    queryKey: ["fb_page_posts", activePage?.id, dateRange, typeFilter, search],
    enabled: !!activePage?.id,
    queryFn: async () => {
      const start = rangeStart(dateRange);
      let q = supabase
        .from("fb_page_posts")
        .select(
          "id, fb_post_id, caption, post_type, thumbnail_url, media_url, permalink, status, published_at, scheduled_at, reactions, comments_count, shares_count, reach, impressions, hashtags",
        )
        .eq("page_id", activePage!.id)
        .neq("status", "deleted")
        .order("published_at", { ascending: false })
        .limit(500);
      if (start) q = q.gte("published_at", start.toISOString());
      if (
        typeFilter !== "all" &&
        ["image", "video", "reel", "text"].includes(typeFilter)
      ) {
        q = q.eq("post_type", typeFilter);
      } else if (["scheduled", "draft", "published", "archived"].includes(typeFilter)) {
        q = q.eq("status", typeFilter);
      }
      if (search.trim()) {
        const s = search.trim();
        q = q.or(`caption.ilike.%${s}%,fb_post_id.ilike.%${s}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as PostRow[];
    },
  });

  const posts = postsQuery.data ?? [];

  // Active bulk operation status (polled)
  const opQuery = useQuery({
    queryKey: ["bulk_op", activeBulkOp],
    enabled: !!activeBulkOp,
    refetchInterval: 1500,
    queryFn: async () => {
      const { data } = await supabase
        .from("bulk_operations")
        .select("*")
        .eq("id", activeBulkOp!)
        .maybeSingle();
      return data;
    },
  });

  // Keep worker draining while an op is active
  useEffect(() => {
    if (!activeBulkOp) return;
    const id = window.setInterval(() => {
      tick({}).catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(id);
  }, [activeBulkOp, tick]);

  // When op completes, refresh post list
  useEffect(() => {
    if (opQuery.data?.status === "completed" || opQuery.data?.status === "cancelled") {
      qc.invalidateQueries({ queryKey: ["fb_page_posts"] });
    }
  }, [opQuery.data?.status, qc]);

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!activePage) throw new Error("No active page");
      return sync({ data: { pageId: activePage.id, limit: 200 } });
    },
    onSuccess: (r) => {
      toast({ title: "Synced", description: `Pulled ${r.fetched} posts (${r.upserted} updated)` });
      qc.invalidateQueries({ queryKey: ["fb_page_posts"] });
    },
    onError: (e: Error) => toast({ title: "Sync failed", description: e.message, variant: "destructive" }),
  });

  // Auto sync on page change
  useEffect(() => {
    if (activePage?.id && posts.length === 0 && !postsQuery.isLoading) {
      syncMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage?.id]);

  const allChecked = posts.length > 0 && posts.every((p) => selected.has(p.fb_post_id));
  const someChecked = selected.size > 0 && !allChecked;

  const toggleAll = () => {
    if (allChecked) setSelected(new Set());
    else setSelected(new Set(posts.map((p) => p.fb_post_id)));
  };
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectedIds = useMemo(() => Array.from(selected), [selected]);

  const startDelete = async () => {
    if (!activePage) return;
    const r = await startBulk({
      data: { pageId: activePage.id, opType: "delete", fbPostIds: selectedIds },
    });
    setActiveBulkOp(r.operationId);
    setDeleteOpen(false);
    setDeleteConfirm("");
    setSelected(new Set());
    tick({}).catch(() => undefined);
  };

  const startArchive = async () => {
    if (!activePage) return;
    const r = await startBulk({
      data: { pageId: activePage.id, opType: "archive", fbPostIds: selectedIds },
    });
    setActiveBulkOp(r.operationId);
    setSelected(new Set());
    tick({}).catch(() => undefined);
    toast({ title: "Archive started", description: `${selectedIds.length} posts queued` });
  };

  const exportSelected = () => {
    const rows = posts.filter((p) => selected.has(p.fb_post_id));
    const headers = [
      "fb_post_id",
      "caption",
      "post_type",
      "status",
      "published_at",
      "reactions",
      "comments_count",
      "shares_count",
      "reach",
      "impressions",
      "permalink",
    ];
    const csv = [
      headers.join(","),
      ...rows.map((r) =>
        headers
          .map((h) => {
            const v = (r as unknown as Record<string, unknown>)[h];
            const s = v == null ? "" : String(v).replace(/"/g, '""');
            return `"${s}"`;
          })
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `posts-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Exported", description: `${rows.length} posts exported` });
  };

  const runAnalyze = async () => {
    if (!activePage || !selectedIds.length) return;
    toast({ title: "Analyzing…", description: `${selectedIds.length} posts` });
    try {
      const r = await analyzeFn({
        data: { pageId: activePage.id, fbPostIds: selectedIds.slice(0, 100) },
      });
      setAnalysis(r);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: "Analysis failed", description: msg, variant: "destructive" });
    }
  };

  const submitEdit = async () => {
    if (!editPost || !activePage) return;
    try {
      await editFn({
        data: { pageId: activePage.id, fbPostId: editPost.fb_post_id, caption: editCaption },
      });
      toast({ title: "Post updated" });
      setEditPost(null);
      qc.invalidateQueries({ queryKey: ["fb_page_posts"] });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: "Edit failed", description: msg, variant: "destructive" });
    }
  };

  const duplicateOne = async (fbPostId: string) => {
    if (!activePage) return;
    try {
      await dupFn({ data: { pageId: activePage.id, fbPostId } });
      toast({ title: "Reposted" });
      qc.invalidateQueries({ queryKey: ["fb_page_posts"] });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: "Duplicate failed", description: msg, variant: "destructive" });
    }
  };

  if (!activePage) {
    return (
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Content Manager</h1>
          <ActivePageSelector />
        </div>
        <Card className="p-8 text-center text-muted-foreground">
          Connect a Facebook Page in Settings to manage its content.
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Content Manager</h1>
          <p className="text-sm text-muted-foreground">
            Manage all posts from <span className="font-medium">{activePage.name}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ActivePageSelector />
          <Button
            variant="outline"
            size="sm"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            {syncMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-1" />
            )}
            Sync
          </Button>
        </div>
      </div>

      {/* Filter bar */}
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRange)}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="yesterday">Yesterday</SelectItem>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="90d">Last 90 days</SelectItem>
            <SelectItem value="ytd">This year</SelectItem>
            <SelectItem value="all">All time</SelectItem>
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as TypeFilter)}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="image">Image</SelectItem>
            <SelectItem value="video">Video</SelectItem>
            <SelectItem value="reel">Reel</SelectItem>
            <SelectItem value="text">Text</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Search caption, ID, #hashtag…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="ml-auto flex items-center gap-1 border rounded-md p-1">
          <Button
            size="sm"
            variant={view === "table" ? "default" : "ghost"}
            onClick={() => setView("table")}
          >
            <List className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant={view === "grid" ? "default" : "ghost"}
            onClick={() => setView("grid")}
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant={view === "timeline" ? "default" : "ghost"}
            onClick={() => setView("timeline")}
          >
            <Clock className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <Card className="p-3 flex flex-wrap items-center gap-2 bg-primary/5 border-primary/30">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <div className="flex-1" />
          <Button size="sm" variant="outline" onClick={exportSelected}>
            <Download className="h-4 w-4 mr-1" /> Export CSV
          </Button>
          <Button size="sm" variant="outline" onClick={startArchive}>
            <Archive className="h-4 w-4 mr-1" /> Archive
          </Button>
          <Button size="sm" variant="outline" onClick={runAnalyze}>
            <Sparkles className="h-4 w-4 mr-1" /> AI Analyze
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4 mr-1" /> Delete
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </Card>
      )}

      {/* Active bulk operation */}
      {opQuery.data && opQuery.data.status !== "completed" && opQuery.data.status !== "cancelled" && (
        <Card className="p-3 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="font-medium capitalize">
              {opQuery.data.op_type} — {opQuery.data.status}
            </div>
            <div className="text-muted-foreground">
              {opQuery.data.processed} / {opQuery.data.total} · ✓ {opQuery.data.succeeded} ✗ {opQuery.data.failed}
            </div>
          </div>
          <Progress
            value={
              opQuery.data.total ? (opQuery.data.processed / opQuery.data.total) * 100 : 0
            }
          />
          <div className="flex gap-2">
            {opQuery.data.status === "running" || opQuery.data.status === "queued" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  controlBulk({ data: { operationId: opQuery.data!.id, action: "pause" } })
                }
              >
                Pause
              </Button>
            ) : opQuery.data.status === "paused" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  controlBulk({ data: { operationId: opQuery.data!.id, action: "resume" } })
                }
              >
                Resume
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                controlBulk({ data: { operationId: opQuery.data!.id, action: "cancel" } })
              }
            >
              Cancel
            </Button>
            {opQuery.data.failed > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  controlBulk({
                    data: { operationId: opQuery.data!.id, action: "retry_failed" },
                  })
                }
              >
                Retry failed ({opQuery.data.failed})
              </Button>
            )}
          </div>
        </Card>
      )}

      {opQuery.data?.status === "completed" && (
        <Card className="p-3 flex items-center gap-2 bg-green-500/10 border-green-500/30">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <span className="text-sm">
            Bulk {opQuery.data.op_type} complete — ✓ {opQuery.data.succeeded}, ✗{" "}
            {opQuery.data.failed}
          </span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setActiveBulkOp(null)}>
            Dismiss
          </Button>
        </Card>
      )}

      {/* AI insights */}
      {analysis && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-medium">AI Insights</h3>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setAnalysis(null)}>
              Close
            </Button>
          </div>
          <pre className="text-xs whitespace-pre-wrap bg-muted p-3 rounded-md max-h-72 overflow-auto">
            {JSON.stringify(analysis, null, 2)}
          </pre>
        </Card>
      )}

      {/* Content views */}
      {postsQuery.isLoading ? (
        <Card className="p-8 text-center">
          <Loader2 className="h-6 w-6 animate-spin mx-auto" />
        </Card>
      ) : posts.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          No posts found. Try syncing or widen filters.
        </Card>
      ) : view === "table" ? (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allChecked || (someChecked ? "indeterminate" : false)}
                    onCheckedChange={toggleAll}
                  />
                </TableHead>
                <TableHead>Preview</TableHead>
                <TableHead>Caption</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Reactions</TableHead>
                <TableHead className="text-right">Comments</TableHead>
                <TableHead className="text-right">Shares</TableHead>
                <TableHead className="text-right">Reach</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((p) => (
                <TableRow key={p.fb_post_id} data-state={selected.has(p.fb_post_id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox
                      checked={selected.has(p.fb_post_id)}
                      onCheckedChange={() => toggleOne(p.fb_post_id)}
                    />
                  </TableCell>
                  <TableCell>
                    {p.thumbnail_url ? (
                      <img src={p.thumbnail_url} alt="" className="h-10 w-10 rounded object-cover" />
                    ) : (
                      <div className="h-10 w-10 rounded bg-muted" />
                    )}
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="truncate text-sm">{p.caption ?? <em className="text-muted-foreground">No caption</em>}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="capitalize">{p.post_type}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.status === "published" ? "default" : "outline"} className="capitalize">
                      {p.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {p.published_at ? new Date(p.published_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.reactions}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.comments_count}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.shares_count}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.reach}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Edit"
                        onClick={() => {
                          setEditPost(p);
                          setEditCaption(p.caption ?? "");
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Duplicate / repost"
                        onClick={() => duplicateOne(p.fb_post_id)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {posts.map((p) => (
            <Card key={p.fb_post_id} className="overflow-hidden">
              <div className="relative">
                {p.thumbnail_url ? (
                  <img src={p.thumbnail_url} alt="" className="w-full aspect-square object-cover" />
                ) : (
                  <div className="w-full aspect-square bg-muted flex items-center justify-center text-xs text-muted-foreground p-3 text-center">
                    {p.caption?.slice(0, 80) || "No media"}
                  </div>
                )}
                <Checkbox
                  className="absolute top-2 left-2 bg-background"
                  checked={selected.has(p.fb_post_id)}
                  onCheckedChange={() => toggleOne(p.fb_post_id)}
                />
                <Badge variant="secondary" className="absolute top-2 right-2 capitalize">
                  {p.post_type}
                </Badge>
              </div>
              <div className="p-2 space-y-1 text-xs">
                <div className="truncate">{p.caption ?? "—"}</div>
                <div className="text-muted-foreground">
                  ❤ {p.reactions} · 💬 {p.comments_count} · ↗ {p.shares_count}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-3 border-l-2 border-border pl-4 ml-2">
          {posts.map((p) => (
            <div key={p.fb_post_id} className="relative">
              <div className="absolute -left-[1.4rem] top-2 h-3 w-3 rounded-full bg-primary" />
              <Card className="p-3 flex gap-3">
                <Checkbox
                  checked={selected.has(p.fb_post_id)}
                  onCheckedChange={() => toggleOne(p.fb_post_id)}
                />
                {p.thumbnail_url && (
                  <img src={p.thumbnail_url} alt="" className="h-16 w-16 rounded object-cover" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-muted-foreground">
                    {p.published_at ? new Date(p.published_at).toLocaleString() : "—"} ·{" "}
                    <span className="capitalize">{p.post_type}</span> · {p.status}
                  </div>
                  <div className="text-sm truncate">{p.caption ?? "—"}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    ❤ {p.reactions} · 💬 {p.comments_count} · ↗ {p.shares_count} · 👁 {p.reach}
                  </div>
                </div>
              </Card>
            </div>
          ))}
        </div>
      )}

      {/* Safe-delete dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Delete {selected.size.toLocaleString()} Facebook Page posts?
            </DialogTitle>
            <DialogDescription>
              This permanently removes posts from Facebook. This cannot be undone.
              <br />
              Type <strong>DELETE</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="Type DELETE"
            autoFocus
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteConfirm !== "DELETE"}
              onClick={startDelete}
            >
              <XCircle className="h-4 w-4 mr-1" /> Final Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={!!editPost} onOpenChange={(o) => !o && setEditPost(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit post caption</DialogTitle>
            <DialogDescription>Update the caption and hashtags. Media replacement requires deleting and reposting.</DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full min-h-[140px] rounded-md border bg-background p-2 text-sm"
            value={editCaption}
            onChange={(e) => setEditCaption(e.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditPost(null)}>
              Cancel
            </Button>
            <Button onClick={submitEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
