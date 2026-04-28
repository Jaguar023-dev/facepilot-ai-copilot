import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Building2, Check, Plus } from "lucide-react";
import { toast } from "sonner";

interface Workspace {
  id: string;
  name: string;
  plan: string;
  owner_id: string;
}

const KEY = "facepilot.activeWorkspaceId";

export function WorkspaceSwitcher() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    const { data } = await supabase.from("workspaces").select("*").order("created_at", { ascending: true });
    const ws = (data ?? []) as Workspace[];
    setWorkspaces(ws);
    const stored = typeof window !== "undefined" ? localStorage.getItem(KEY) : null;
    const found = stored && ws.find((w) => w.id === stored);
    setActive(found ? stored : ws[0]?.id ?? null);
  }

  function pick(id: string) {
    setActive(id);
    if (typeof window !== "undefined") localStorage.setItem(KEY, id);
    toast.success("Workspace switched");
  }

  async function createWs() {
    const name = window.prompt("Workspace name?");
    if (!name) return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from("workspaces").insert({ name, owner_id: u.user.id });
    if (error) toast.error(error.message);
    else {
      toast.success("Workspace created");
      void load();
    }
  }

  const current = workspaces.find((w) => w.id === active);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2 h-8">
          <Building2 className="h-3.5 w-3.5" />
          <span className="text-xs font-medium max-w-[140px] truncate">{current?.name ?? "Workspace"}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onClick={() => pick(w.id)} className="cursor-pointer">
            <span className="flex-1 truncate">{w.name}</span>
            {w.id === active && <Check className="h-3 w-3 text-primary ml-2" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={createWs} className="cursor-pointer">
          <Plus className="h-3 w-3 mr-2" /> New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
