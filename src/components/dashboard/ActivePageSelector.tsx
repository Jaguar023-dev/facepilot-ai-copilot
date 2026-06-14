import { useActivePage } from "@/hooks/useActivePage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Facebook } from "lucide-react";

export function ActivePageSelector({ className }: { className?: string }) {
  const { pages, activeFbPageId, setActive, loading } = useActivePage();

  if (loading) {
    return <div className={className}>Loading pages…</div>;
  }
  if (!pages.length) {
    return (
      <div className={`text-xs text-muted-foreground ${className ?? ""}`}>
        No Facebook Page connected — connect one in Settings.
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 ${className ?? ""}`}>
      <Facebook className="h-4 w-4 text-primary" />
      <Select value={activeFbPageId ?? undefined} onValueChange={setActive}>
        <SelectTrigger className="w-[220px]">
          <SelectValue placeholder="Select Page" />
        </SelectTrigger>
        <SelectContent>
          {pages.map((p) => (
            <SelectItem key={p.fb_page_id} value={p.fb_page_id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
