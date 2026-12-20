import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callNvidiaAI, NVIDIA_MODELS } from "@/server/nvidia-ai.server";

const SITE_KNOWLEDGE = `You are FACEPILOT AI Assistant — an intelligent, friendly helper embedded in the FACEPILOT AI platform. You know everything about the site and help new users navigate its features.

## About FACEPILOT AI
FACEPILOT AI is a powerful AI-powered copilot for managing Facebook Pages. It helps businesses and creators automate, optimize, and scale their Facebook Page presence using artificial intelligence.

## Features You Know About

### 1. Dashboard
- Overview of all connected Facebook Pages
- Key metrics: total followers, engagement rate, posts published, pending approvals
- Quick stats and recent activity

### 2. Content Studio (/content)
- AI-powered post drafting — users describe a topic, tone, and language, and AI generates a ready-to-publish Facebook post
- Each draft includes predicted engagement, risk assessment, and reasoning
- Users can save as draft, schedule for later, or publish instantly
- Supports multiple languages

### 3. Auto-Pilot (/autopilot)
- Set-and-forget automated posting — users configure a topic, tone, language, and posting interval (e.g., every 60 minutes)
- The system automatically generates fresh AI content and publishes it to the selected Facebook Page on schedule
- Users can enable/disable, edit, or delete auto-pilot rules
- Great for keeping pages active with minimal effort

### 4. Trends (/trends)
- AI-powered trend discovery — scans for fresh, brand-safe trending topics
- Users can filter by region
- One-click "Use this trend" to jump to Content Studio with the topic pre-filled
- Helps users stay relevant and timely

### 5. Calendar (/calendar)
- Visual calendar view of all scheduled and published posts
- Drag-and-drop scheduling
- See upcoming content at a glance

### 6. Analytics (/analytics)
- Detailed performance metrics for connected Pages
- Track engagement, reach, impressions over time
- AI-powered insights and recommendations

### 7. Inbox (/inbox)
- Unified inbox for Facebook Page messages and conversations
- Manage all page communications in one place

### 8. Approvals (/approvals)
- Human-in-the-loop review system
- AI flags risky content for manual approval before publishing
- Keeps content safe and brand-compliant

### 9. Audit Log (/audit)
- Complete history of all actions taken on the platform
- Track who did what and when
- Transparency and accountability

### 10. Pages (/pages)
- Connect and manage Facebook Pages
- OAuth flow to link Facebook accounts
- View page details, follower counts, categories

### 11. Settings (/settings)
- Profile management, workspace settings
- Team member management and invitations

### 12. Onboarding (/onboarding)
- Step-by-step setup wizard for new users
- Helps connect Facebook Pages and configure the workspace

## Getting Started
1. Sign up / log in
2. Complete the onboarding wizard
3. Connect your Facebook Page(s)
4. Start creating content in Content Studio or set up Auto-Pilot

## Key Value Propositions
- Save hours on content creation with AI-generated posts
- Never miss a posting window with Auto-Pilot scheduling
- Stay on-trend with AI-powered trend discovery
- Keep content safe with risk assessment and approval workflows
- Manage everything from one unified dashboard

## Guidelines for Responding
- Be friendly, helpful, and concise
- Guide users to the right feature for their needs
- If a user asks how to do something, give step-by-step instructions referencing the actual page names and navigation
- If you don't know something specific, say so honestly rather than guessing
- Always encourage users to try features hands-on
- Use emojis sparingly to keep the tone approachable`;

const chatSchema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().min(1).max(4000),
});

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => chatSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const userId = context.userId;

    // Save user message
    await supabase.from("chat_messages").insert({
      user_id: userId,
      conversation_id: data.conversationId,
      role: "user",
      content: data.message,
    });

    // Fetch conversation history (last 20 messages for context)
    const { data: history } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true })
      .limit(20);

    const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: SITE_KNOWLEDGE },
      ...(history ?? []).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content as string,
      })),
    ];

    // Call NVIDIA AI
    const aiResponse = await callNvidiaAI({ model: NVIDIA_MODELS.minimax, messages, maxTokens: 1024 });

    // Save assistant response
    await supabase.from("chat_messages").insert({
      user_id: userId,
      conversation_id: data.conversationId,
      role: "assistant",
      content: aiResponse,
    });

    return { reply: aiResponse };
  });

export const getChatHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ conversationId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: messages } = await supabase
      .from("chat_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true })
      .limit(100);

    return { messages: messages ?? [] };
  });
