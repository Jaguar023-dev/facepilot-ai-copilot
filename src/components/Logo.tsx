import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

export function Logo({ size = "default" }: { size?: "sm" | "default" | "lg" }) {
  const sizes = {
    sm: { icon: "h-5 w-5", text: "text-base" },
    default: { icon: "h-6 w-6", text: "text-lg" },
    lg: { icon: "h-8 w-8", text: "text-2xl" },
  };
  const s = sizes[size];

  return (
    <Link to="/" className="flex items-center gap-2 group">
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-primary blur-md opacity-60 group-hover:opacity-100 transition-opacity rounded-lg" />
        <div className="relative bg-gradient-primary p-1.5 rounded-lg">
          <Sparkles className={`${s.icon} text-primary-foreground`} strokeWidth={2.5} />
        </div>
      </div>
      <span className={`${s.text} font-display font-bold tracking-tight`}>
        FACEPILOT<span className="text-primary"> AI</span>
      </span>
    </Link>
  );
}
