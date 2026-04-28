import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Trash2, UserPlus, Copy } from "lucide-react";
import { toast } from "sonner";
import { inviteMember, revokeInvite } from "@/server/team.functions";
import { formatDistanceToNow } from "date-fns";

interface InviteRow {
  id: string;
  email: string;
  role: string;
  status: string;
  token: string;
  expires_at: string;
  created_at: string;
}
interface MemberRow {
  user_id: string;
  role: string;
}

export function TeamMembersCard() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id ?? null;
    const { data: ws } = await supabase
      .from("workspaces")
      .select("id, owner_id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!ws) return;
    setWorkspaceId(ws.id);
    setIsOwner(ws.owner_id === uid);

    const [inv, mem] = await Promise.all([
      supabase.from("workspace_invites").select("*").eq("workspace_id", ws.id).order("created_at", { ascending: false }),
      supabase.from("workspace_members").select("user_id, role").eq("workspace_id", ws.id),
    ]);
    setInvites((inv.data ?? []) as InviteRow[]);
    setMembers((mem.data ?? []) as MemberRow[]);
  }

  async function send() {
    if (!workspaceId) return;
    if (!email.trim()) {
      toast.error("Enter an email");
      return;
    }
    setSending(true);
    try {
      const r = await inviteMember({ data: { workspaceId, email: email.trim(), role } });
      const link = `${window.location.origin}/invite/${r.invite.token}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success("Invite created — link copied to clipboard");
      setEmail("");
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSending(false);
    }
  }

  async function revoke(id: string) {
    try {
      await revokeInvite({ data: { inviteId: id } });
      toast.success("Invite revoked");
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  function copyLink(token: string) {
    const link = `${window.location.origin}/invite/${token}`;
    void navigator.clipboard.writeText(link);
    toast.success("Link copied");
  }

  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-display font-semibold">Team</h3>
          <p className="text-xs text-muted-foreground mt-1">
            {members.length} member{members.length === 1 ? "" : "s"} ·{" "}
            {invites.filter((i) => i.status === "pending").length} pending invite
            {invites.filter((i) => i.status === "pending").length === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {isOwner && (
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto] items-end mb-6 pb-6 border-b border-border">
          <div>
            <Label htmlFor="invite-email">Invite by email</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
            />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as "member" | "admin")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={send} disabled={sending} className="bg-gradient-primary text-primary-foreground">
            {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserPlus className="h-4 w-4 mr-2" />}
            Invite
          </Button>
        </div>
      )}

      <div className="space-y-2">
        {invites.length === 0 && <p className="text-xs text-muted-foreground">No invites yet.</p>}
        {invites.map((i) => (
          <div key={i.id} className="flex items-center gap-3 p-3 rounded-lg bg-surface/40 border border-border">
            <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{i.email}</div>
              <div className="text-[11px] text-muted-foreground">
                {i.role} · expires {formatDistanceToNow(new Date(i.expires_at), { addSuffix: true })}
              </div>
            </div>
            <Badge variant={i.status === "pending" ? "outline" : "secondary"} className="text-[10px]">
              {i.status}
            </Badge>
            {i.status === "pending" && isOwner && (
              <>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => copyLink(i.token)}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive" onClick={() => revoke(i.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
