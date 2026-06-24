import { createFileRoute, Outlet, useNavigate, Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth, signOut } from "@/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  LayoutDashboard, FileText, MessageSquare, ShieldCheck, TrendingUp,
  BarChart3, Scroll, Settings, LogOut, Sparkles, Facebook, CalendarClock, Rocket, Plane, Users, AlertTriangle, LayoutGrid,
} from "lucide-react";
import { Loader2 } from "lucide-react";
import { NotificationsBell } from "@/components/dashboard/NotificationsBell";
import { WorkspaceSwitcher } from "@/components/dashboard/WorkspaceSwitcher";
import { AIChatBubble } from "@/components/AIChatBubble";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/onboarding", label: "Get started", icon: Rocket },
  { to: "/pages", label: "Pages", icon: Facebook },
  { to: "/groups", label: "Groups", icon: Users },
  { to: "/content", label: "Content Studio", icon: FileText },
  { to: "/content-manager", label: "Content Manager", icon: LayoutGrid },
  { to: "/calendar", label: "Calendar", icon: CalendarClock },
  { to: "/autopilot", label: "Auto-Pilot", icon: Plane },
  { to: "/inbox", label: "Inbox", icon: MessageSquare },
  { to: "/approvals", label: "Approvals", icon: ShieldCheck },
  { to: "/trends", label: "Trends", icon: TrendingUp },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/audit", label: "Audit Logs", icon: Scroll },
  { to: "/errors", label: "Error Logs", icon: AlertTriangle },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const { user, loading, isAuthenticated } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate({ to: "/auth" });
    }
  }, [loading, isAuthenticated, navigate]);

  if (loading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const initial = (user?.email ?? "?").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="h-16 flex items-center px-5 border-b border-sidebar-border">
          <Logo />
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const isActive = pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-glow-sm"
                    : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
                }`}
              >
                <item.icon className="h-4 w-4" />
                <span>{item.label}</span>
                {isActive && <div className="ml-auto h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          <div className="glass rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
              <Sparkles className="h-3 w-3" /> AI Status
            </div>
            <div className="text-xs text-sidebar-foreground/70">All systems operational</div>
            <div className="mt-3 flex items-center gap-1.5">
              <div className="h-1 flex-1 rounded-full bg-success/30 overflow-hidden">
                <div className="h-full w-3/4 bg-success" />
              </div>
              <div className="text-[10px] text-sidebar-foreground/60">75%</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border flex items-center justify-between px-6 glass sticky top-0 z-40">
          <div className="md:hidden"><Logo size="sm" /></div>
          <div className="hidden md:block"><WorkspaceSwitcher /></div>
          <div className="flex items-center gap-3 ml-auto">
            <NotificationsBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 px-2">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-gradient-primary text-primary-foreground text-xs font-semibold">
                      {initial}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm hidden sm:inline">{user?.email}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild>
                  <Link to="/settings"><Settings className="h-4 w-4 mr-2" /> Settings</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await signOut(); navigate({ to: "/" }); }}>
                  <LogOut className="h-4 w-4 mr-2" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {/* AI Assistant */}
      <AIChatBubble />
    </div>
  );
}
