// Client-side Facebook Graph helpers using FB JS SDK for page-scoped Inbox.
import { fbApi, fbLogin, loadFacebookSdk } from "./facebook-sdk";

const PAGE_INBOX_SCOPE = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_engagement",
  "pages_messaging",
  "pages_manage_metadata",
].join(",");

export interface LivePageComment {
  id: string;
  message: string;
  created_time: string;
  from?: { id: string; name: string };
  permalink_url?: string;
  parent_post_id?: string;
  is_hidden?: boolean;
  can_reply_privately?: boolean;
}

export interface LiveConversation {
  id: string; // conversation id
  updated_time: string;
  snippet?: string;
  unread_count?: number;
  participants: Array<{ id: string; name: string }>;
  messages: Array<{
    id: string;
    message: string;
    created_time: string;
    from: { id: string; name: string };
  }>;
}

async function ensurePageScope(): Promise<void> {
  await loadFacebookSdk();
  const status = await new Promise<{ status: string }>((resolve) => {
    window.FB!.getLoginStatus((r: any) => resolve(r));
  });
  if (status.status !== "connected") {
    await fbLogin(PAGE_INBOX_SCOPE);
  }
}

/** Fetch latest published Page posts and their comments, flattened. */
export async function fetchLivePageComments(
  fbPageId: string,
  pageAccessToken: string,
  limit = 25,
): Promise<LivePageComment[]> {
  await ensurePageScope();
  const res = await fbApi<{
    data?: Array<{
      id: string;
      comments?: { data?: LivePageComment[] };
    }>;
  }>(`/${fbPageId}/feed`, "get", {
    fields: `id,comments.limit(${limit}){id,message,created_time,from{id,name},permalink_url,is_hidden}`,
    limit: 10,
    access_token: pageAccessToken,
  });
  const flat: LivePageComment[] = [];
  for (const post of res.data ?? []) {
    for (const c of post.comments?.data ?? []) {
      flat.push({ ...c, parent_post_id: post.id });
    }
  }
  // newest first
  flat.sort((a, b) => +new Date(b.created_time) - +new Date(a.created_time));
  return flat.slice(0, limit);
}

/** Fetch Messenger conversations with last N messages. */
export async function fetchLiveConversations(
  fbPageId: string,
  pageAccessToken: string,
  limit = 20,
): Promise<LiveConversation[]> {
  await ensurePageScope();
  const res = await fbApi<{
    data?: Array<{
      id: string;
      updated_time: string;
      snippet?: string;
      unread_count?: number;
      participants?: { data?: Array<{ id: string; name: string }> };
      messages?: {
        data?: Array<{
          id: string;
          message: string;
          created_time: string;
          from: { id: string; name: string };
        }>;
      };
    }>;
  }>(`/${fbPageId}/conversations`, "get", {
    fields:
      "id,updated_time,snippet,unread_count,participants,messages.limit(10){id,message,created_time,from}",
    limit,
    access_token: pageAccessToken,
  });
  return (res.data ?? []).map((c) => ({
    id: c.id,
    updated_time: c.updated_time,
    snippet: c.snippet,
    unread_count: c.unread_count,
    participants: c.participants?.data ?? [],
    messages: (c.messages?.data ?? []).slice().reverse(), // oldest first
  }));
}

/** Reply to a Page comment via SDK (uses page access token). */
export async function replyToCommentSdk(
  fbCommentId: string,
  pageAccessToken: string,
  message: string,
): Promise<{ id: string }> {
  return fbApi<{ id: string }>(`/${fbCommentId}/comments`, "post", {
    message,
    access_token: pageAccessToken,
  });
}

/** Send typing_on indicator to a user PSID. */
export async function sendTypingOn(
  psid: string,
  pageAccessToken: string,
): Promise<void> {
  await fbApi(`/me/messages`, "post", {
    recipient: { id: psid },
    sender_action: "typing_on",
    access_token: pageAccessToken,
  });
}

/** Send a Messenger text reply. */
export async function sendMessengerReply(
  psid: string,
  pageAccessToken: string,
  text: string,
): Promise<{ message_id?: string; recipient_id?: string }> {
  return fbApi<{ message_id?: string; recipient_id?: string }>(`/me/messages`, "post", {
    recipient: { id: psid },
    message: { text },
    messaging_type: "RESPONSE",
    access_token: pageAccessToken,
  });
}

/** Jitter delay helper (ms). */
export function jitter(minMs: number, maxMs: number): number {
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}
