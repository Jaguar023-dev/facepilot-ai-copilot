import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageContainer, PageHeader } from "@/components/dashboard/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Users, Search, ExternalLink, Plus, Calendar, Copy, Trash2, ShieldAlert,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/groups")({
  head: () => ({ meta: [{ title: "Groups — FACEPILOT AI" }] }),
  component: GroupsPage,
});

type Group = {
  id: string;
  name: string;
  country: string | null;
  category: string | null;
  fb_url: string;
  notes: string | null;
  joined: boolean;
  is_admin: boolean;
  member_count: number | null;
};

type Draft = {
  id: string;
  group_id: string;
  content: string;
  scheduled_for: string | null;
  status: string;
  posted_at: string | null;
};

const COUNTRIES = [
  "United States", "United Kingdom", "Canada", "Australia", "India", "Nigeria",
  "South Africa", "Germany", "France", "Brazil", "Mexico", "Philippines",
  "Indonesia", "Pakistan", "UAE", "Singapore", "Other",
];

// Curated seed directory — Facebook removed public group search, so this is a
// hand-built starting list users can save into their workspace. They can also
// add any group URL manually.
const DIRECTORY: { name: string; country: string; category: string; fb_url: string; members?: string }[] = [
  { name: "Digital Marketing", country: "United States", category: "Marketing", fb_url: "https://www.facebook.com/search/groups/?q=digital%20marketing", members: "varies" },
  { name: "Small Business Owners", country: "United States", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=small%20business%20owners" },
  { name: "Entrepreneurs UK", country: "United Kingdom", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=entrepreneurs%20uk" },
  { name: "Indian Startup Founders", country: "India", category: "Startups", fb_url: "https://www.facebook.com/search/groups/?q=indian%20startup%20founders" },
  { name: "Nigerian Entrepreneurs", country: "Nigeria", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=nigerian%20entrepreneurs" },
  { name: "Aussie Small Business", country: "Australia", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=australian%20small%20business" },
  { name: "Canadian Freelancers", country: "Canada", category: "Freelance", fb_url: "https://www.facebook.com/search/groups/?q=canadian%20freelancers" },
  { name: "Dubai Business Network", country: "UAE", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=dubai%20business" },
  { name: "Philippines Online Sellers", country: "Philippines", category: "E-commerce", fb_url: "https://www.facebook.com/search/groups/?q=philippines%20online%20sellers" },
  { name: "Berlin Startups", country: "Germany", category: "Startups", fb_url: "https://www.facebook.com/search/groups/?q=berlin%20startups" },
  { name: "South Africa Marketing Pros", country: "South Africa", category: "Marketing", fb_url: "https://www.facebook.com/search/groups/?q=south%20africa%20marketing" },
  { name: "Brazil Empreendedores", country: "Brazil", category: "Business", fb_url: "https://www.facebook.com/search/groups/?q=brasil%20empreendedores" },
];

function GroupsPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [country, setCountry] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [g, d] = await Promise.all([
      supabase.from("fb_groups").select("*").order("created_at", { ascending: false }),
      supabase.from("group_post_drafts").select("*").order("scheduled_for", { ascending: true, nullsFirst: false }),
    ]);
    setGroups((g.data as Group[]) ?? []);
    setDrafts((d.data as Draft[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const filteredDirectory = DIRECTORY.filter((g) => {
    if (country !== "all" && g.country !== country) return false;
    if (search && !`${g.name} ${g.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const saveFromDirectory = async (g: typeof DIRECTORY[number]) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("fb_groups").insert({
      user_id: user.id,
      name: g.name,
      country: g.country,
      category: g.category,
      fb_url: g.fb_url,
      joined: false,
    });
    if (error) toast.error(error.message);
    else { toast.success(`Saved ${g.name}`); void load(); }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Facebook Groups"
        description="Discover groups by country, save the ones that fit, and schedule posts to them."
      />

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 mb-6 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
        <p className="text-sm text-muted-foreground leading-relaxed">
          Facebook removed public Group search from their API, and auto-posting requires the group admin to install your
          Meta app into each group. FACEPILOT helps you discover groups by country, save them, schedule drafts, and
          open the group in one click to paste your post. Groups where you are admin can be posted to directly.
        </p>
      </div>

      <Tabs defaultValue="discover">
        <TabsList>
          <TabsTrigger value="discover">Discover</TabsTrigger>
          <TabsTrigger value="saved">My Groups ({groups.length})</TabsTrigger>
          <TabsTrigger value="scheduled">Scheduled Posts ({drafts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="discover" className="mt-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search groups…"
                className="pl-9"
              />
            </div>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger className="sm:w-56"><SelectValue placeholder="Country" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All countries</SelectItem>
                {COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <AddGroupDialog onAdded={load} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDirectory.map((g) => (
              <div key={g.name} className="glass rounded-xl p-4 flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-semibold">{g.name}</h4>
                  <Badge variant="secondary" className="shrink-0">{g.country}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{g.category}</p>
                <div className="mt-auto flex gap-2">
                  <a href={g.fb_url} target="_blank" rel="noreferrer" className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open on FB
                    </Button>
                  </a>
                  <Button size="sm" onClick={() => saveFromDirectory(g)}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Save
                  </Button>
                </div>
              </div>
            ))}
            {filteredDirectory.length === 0 && (
              <p className="text-sm text-muted-foreground col-span-full">No groups match these filters.</p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="saved" className="mt-6 space-y-3">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && groups.length === 0 && (
            <p className="text-sm text-muted-foreground">No saved groups yet. Discover or add one above.</p>
          )}
          {groups.map((g) => (
            <SavedGroupRow key={g.id} group={g} onChange={load} />
          ))}
        </TabsContent>

        <TabsContent value="scheduled" className="mt-6 space-y-3">
          {drafts.length === 0 && (
            <p className="text-sm text-muted-foreground">No scheduled posts. Schedule one from a saved group.</p>
          )}
          {drafts.map((d) => {
            const g = groups.find((x) => x.id === d.group_id);
            return (
              <div key={d.id} className="glass rounded-xl p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="font-semibold text-sm">{g?.name ?? "Unknown group"}</div>
                    <div className="text-xs text-muted-foreground">
                      {d.scheduled_for ? `Scheduled for ${new Date(d.scheduled_for).toLocaleString()}` : "Draft"}
                    </div>
                  </div>
                  <Badge variant={d.status === "posted" ? "default" : "secondary"}>{d.status}</Badge>
                </div>
                <p className="text-sm whitespace-pre-wrap mb-3">{d.content}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(d.content); toast.success("Copied"); }}>
                    <Copy className="h-3.5 w-3.5 mr-1" /> Copy
                  </Button>
                  {g && (
                    <a href={g.fb_url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline">
                        <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open group
                      </Button>
                    </a>
                  )}
                  <Button size="sm" variant="ghost" onClick={async () => {
                    await supabase.from("group_post_drafts").delete().eq("id", d.id);
                    void load();
                  }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}

function SavedGroupRow({ group, onChange }: { group: Group; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState("");
  const [when, setWhen] = useState("");

  const schedule = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    if (!content.trim()) { toast.error("Write something"); return; }
    const { error } = await supabase.from("group_post_drafts").insert({
      user_id: user.id,
      group_id: group.id,
      content: content.trim(),
      scheduled_for: when ? new Date(when).toISOString() : null,
      status: "draft",
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Post scheduled");
      setContent(""); setWhen(""); setOpen(false);
      onChange();
    }
  };

  return (
    <div className="glass rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h4 className="font-semibold truncate">{group.name}</h4>
          {group.is_admin && <Badge className="bg-primary/20 text-primary border-primary/30">Admin</Badge>}
        </div>
        <div className="text-xs text-muted-foreground">{group.country ?? "—"} · {group.category ?? "—"}</div>
      </div>
      <div className="flex gap-2">
        <a href={group.fb_url} target="_blank" rel="noreferrer">
          <Button size="sm" variant="outline"><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</Button>
        </a>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Calendar className="h-3.5 w-3.5 mr-1" /> Schedule post</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Schedule post for {group.name}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Post content</Label>
                <Textarea rows={6} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your group post…" />
              </div>
              <div>
                <Label>Scheduled time <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </div>
              <p className="text-xs text-muted-foreground">
                At post time you'll get a notification — copy the content and paste into the group (Meta requires manual
                publishing for non-admin groups).
              </p>
            </div>
            <DialogFooter><Button onClick={schedule}>Save schedule</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <Button size="sm" variant="ghost" onClick={async () => {
          if (!confirm(`Remove ${group.name}?`)) return;
          await supabase.from("fb_groups").delete().eq("id", group.id);
          onChange();
        }}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function AddGroupDialog({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [country, setCountry] = useState("United States");
  const [category, setCategory] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  const add = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    if (!name.trim() || !url.trim()) { toast.error("Name and URL required"); return; }
    const { error } = await supabase.from("fb_groups").insert({
      user_id: user.id,
      name: name.trim(),
      fb_url: url.trim(),
      country,
      category: category.trim() || null,
      is_admin: isAdmin,
      joined: true,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Group added");
      setName(""); setUrl(""); setCategory(""); setIsAdmin(false);
      setOpen(false);
      onAdded();
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="h-4 w-4 mr-1" /> Add group</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a Facebook group</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Group name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Facebook URL</Label><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.facebook.com/groups/…" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Country</Label>
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Category</Label><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Marketing, Tech…" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
            I'm an admin of this group
          </label>
        </div>
        <DialogFooter><Button onClick={add}>Add group</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
