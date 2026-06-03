import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Owner invites a member to a workspace.
export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        email: z.string().email().max(254),
        role: z.enum(["member", "admin"]).default("member"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { data: ws } = await supabaseAdmin
      .from("workspaces")
      .select("id, owner_id, name")
      .eq("id", data.workspaceId)
      .maybeSingle();
    if (!ws || ws.owner_id !== userId) throw new Error("Only the workspace owner can invite");

    const { data: row, error } = await supabaseAdmin
      .from("workspace_invites")
      .insert({
        workspace_id: data.workspaceId,
        email: data.email.toLowerCase(),
        role: data.role,
        invited_by: userId,
      })
      .select("id, token, email, expires_at")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, invite: row };
  });

// Invitee (signed in with the matching email) accepts an invite.
export const acceptInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ token: z.string().min(8).max(128) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
    const email = u.user?.email?.toLowerCase();
    if (!email) throw new Error("No email on user");

    const { data: invite } = await supabaseAdmin
      .from("workspace_invites")
      .select("*")
      .eq("token", data.token)
      .maybeSingle();
    if (!invite) throw new Error("Invite not found");
    if (invite.status !== "pending") throw new Error("Invite already used");
    if (invite.email.toLowerCase() !== email) throw new Error("Invite email does not match your account");
    if (new Date(invite.expires_at).getTime() < Date.now()) throw new Error("Invite expired");

    // Add member.
    await supabaseAdmin.from("workspace_members").upsert(
      { workspace_id: invite.workspace_id, user_id: userId, role: invite.role },
      { onConflict: "workspace_id,user_id" } as never,
    );
    await supabaseAdmin
      .from("workspace_invites")
      .update({ status: "accepted", accepted_at: new Date().toISOString(), accepted_by: userId })
      .eq("id", invite.id);

    return { ok: true, workspaceId: invite.workspace_id };
  });

// Owner revokes a pending invite.
export const revokeInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ inviteId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { data: invite } = await supabaseAdmin
      .from("workspace_invites")
      .select("id, workspace_id, workspaces:workspace_id(owner_id)")
      .eq("id", data.inviteId)
      .maybeSingle();
    if (!invite) throw new Error("Not found");
    const ownerId = (invite as unknown as { workspaces?: { owner_id?: string } }).workspaces?.owner_id;
    if (ownerId !== userId) throw new Error("Forbidden");
    await supabaseAdmin.from("workspace_invites").update({ status: "revoked" }).eq("id", data.inviteId);
    return { ok: true };
  });
