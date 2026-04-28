import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import {
  Brain, Shield, Globe2, MessageSquare, TrendingUp, Users,
  Sparkles, CheckCircle2, ArrowRight, Zap, BarChart3, Languages,
  Bot, Eye, Workflow, AlertTriangle
} from "lucide-react";
import heroBg from "@/assets/hero-bg.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FACEPILOT AI — The AI Copilot for Facebook Pages" },
      { name: "description", content: "Production-grade AI Operations Platform for Facebook. Draft content, moderate comments, reply in any language, detect trends — all with human approval and full Meta compliance." },
      { property: "og:title", content: "FACEPILOT AI — The AI Copilot for Facebook Pages" },
      { property: "og:description", content: "Buffer + Hootsuite + AI Agent — purpose-built for Facebook. Safe, scalable, multilingual." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="fixed top-0 inset-x-0 z-50 glass">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Logo />
          <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#how" className="hover:text-foreground transition-colors">How it works</a>
            <a href="#safety" className="hover:text-foreground transition-colors">Safety</a>
            <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link to="/auth"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <Link to="/auth">
              <Button size="sm" className="bg-gradient-primary text-primary-foreground shadow-glow-sm hover:shadow-glow">
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative pt-32 pb-24 overflow-hidden bg-hero">
        <div className="absolute inset-0 grid-bg opacity-30" />
        <img
          src={heroBg}
          alt=""
          className="absolute right-0 top-20 w-1/2 opacity-40 pointer-events-none"
          width={1920}
          height={1080}
        />
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-gradient-glow opacity-50" />

        <div className="relative max-w-7xl mx-auto px-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass text-xs font-medium text-primary mb-6">
              <Sparkles className="h-3 w-3" />
              Built on official Meta APIs · Compliant by design
            </div>
            <h1 className="text-5xl md:text-7xl font-display font-bold tracking-tighter leading-[1.05]">
              The AI copilot for{" "}
              <span className="text-gradient">every Facebook Page</span> you run.
            </h1>
            <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-2xl leading-relaxed">
              FACEPILOT AI learns your brand voice, drafts your content, replies in 40+ languages,
              moderates your comments, and surfaces what's about to go viral — without a single
              policy-violating click.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link to="/auth">
                <Button size="lg" className="bg-gradient-primary text-primary-foreground shadow-glow hover:shadow-glow text-base h-12 px-6">
                  Start free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Button size="lg" variant="outline" className="h-12 px-6 border-border">
                Watch demo
              </Button>
            </div>
            <div className="mt-8 flex items-center gap-6 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-success" /> No credit card</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-success" /> Meta App approved</div>
              <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-success" /> SOC2 ready</div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="mt-24 grid grid-cols-2 md:grid-cols-4 gap-px bg-border rounded-2xl overflow-hidden glass">
            {[
              ["40+", "Languages"],
              ["99.9%", "Uptime"],
              ["<200ms", "AI response"],
              ["100%", "Meta compliant"],
            ].map(([v, l]) => (
              <div key={l} className="p-6 bg-surface/40">
                <div className="text-3xl font-display font-bold text-gradient">{v}</div>
                <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 relative">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-16">
            <div className="text-sm font-semibold text-primary uppercase tracking-wider mb-3">Capabilities</div>
            <h2 className="text-4xl md:text-5xl font-display font-bold tracking-tight">
              An entire social ops team — in one intelligent layer.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <div key={f.title} className="group relative p-6 rounded-2xl glass hover:border-primary/40 transition-all">
                <div className="absolute inset-0 bg-gradient-glow opacity-0 group-hover:opacity-30 transition-opacity rounded-2xl" />
                <div className="relative">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center mb-4">
                    <f.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-display font-semibold text-lg mb-2">{f.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-24 bg-surface/30">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="text-sm font-semibold text-primary uppercase tracking-wider mb-3">Workflow</div>
            <h2 className="text-4xl md:text-5xl font-display font-bold tracking-tight">From signup to social copilot in 4 steps.</h2>
          </div>
          <div className="grid md:grid-cols-4 gap-6">
            {steps.map((s, i) => (
              <div key={s.title} className="relative">
                <div className="text-6xl font-display font-bold text-primary/20 leading-none">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-4 font-display font-semibold text-lg">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Safety */}
      <section id="safety" className="py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <div className="text-sm font-semibold text-primary uppercase tracking-wider mb-3">Safety first</div>
              <h2 className="text-4xl md:text-5xl font-display font-bold tracking-tight mb-6">
                The only AI Page assistant that won't get you banned.
              </h2>
              <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
                We use only official Meta Graph and Messenger APIs. No browser automation. No scraping.
                No fake clicks. Every high-risk action routes through a human approval queue with
                full audit trails.
              </p>
              <ul className="space-y-3">
                {safety.map((s) => (
                  <li key={s} className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-success mt-0.5 shrink-0" />
                    <span className="text-foreground/90">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-glow opacity-50 blur-3xl" />
              <div className="relative glass rounded-2xl p-6 shadow-elevated">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-9 w-9 rounded-lg bg-warning/20 border border-warning/40 flex items-center justify-center">
                    <AlertTriangle className="h-4 w-4 text-warning" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Approval needed</div>
                    <div className="text-xs text-muted-foreground">High risk · Sensitive topic</div>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground mb-4 p-3 rounded-lg bg-surface/60 border border-border">
                  "Drafted reply: <span className="text-foreground">Thanks for raising this concern. We hear you and our team is investigating...</span>"
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" className="bg-success text-success-foreground hover:bg-success/90">Approve</Button>
                  <Button size="sm" variant="outline">Edit</Button>
                  <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive">Reject</Button>
                </div>
                <div className="mt-4 pt-4 border-t border-border text-xs text-muted-foreground">
                  Confidence <span className="text-foreground font-medium">87%</span> · Source <span className="text-foreground font-medium">Sentiment classifier</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-24 bg-surface/30">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <div className="text-sm font-semibold text-primary uppercase tracking-wider mb-3">Pricing</div>
            <h2 className="text-4xl md:text-5xl font-display font-bold tracking-tight">Simple plans. Real outcomes.</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {plans.map((p) => (
              <div key={p.name} className={`relative p-8 rounded-2xl ${p.featured ? "glass border-primary/50 shadow-glow" : "glass"}`}>
                {p.featured && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-primary text-xs font-semibold text-primary-foreground">
                    Most popular
                  </div>
                )}
                <h3 className="font-display font-semibold text-xl">{p.name}</h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-display font-bold">{p.price}</span>
                  <span className="text-muted-foreground text-sm">/mo</span>
                </div>
                <p className="text-sm text-muted-foreground mt-2">{p.desc}</p>
                <ul className="mt-6 space-y-3 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/auth" className="block mt-6">
                  <Button className={`w-full ${p.featured ? "bg-gradient-primary text-primary-foreground" : ""}`} variant={p.featured ? "default" : "outline"}>
                    {p.cta}
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <div className="relative p-12 rounded-3xl glass overflow-hidden">
            <div className="absolute inset-0 bg-gradient-glow opacity-40" />
            <div className="relative">
              <h2 className="text-4xl md:text-5xl font-display font-bold tracking-tight">
                Ready to put your Page on autopilot?
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Connect your Facebook account in 30 seconds. Cancel anytime.
              </p>
              <Link to="/auth">
                <Button size="lg" className="mt-8 bg-gradient-primary text-primary-foreground shadow-glow h-12 px-8">
                  Get started free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <Logo size="sm" />
          <div className="text-sm text-muted-foreground">© 2026 FACEPILOT AI · Built on official Meta APIs</div>
        </div>
      </footer>
    </div>
  );
}

const features = [
  { icon: Brain, title: "Brand Voice Engine", desc: "Learns how your Page actually speaks — tone, slang, emoji, CTA style — and writes like you do." },
  { icon: Bot, title: "AI Content Studio", desc: "Drafts posts with reasoning, predicted engagement, risk score, and best posting time." },
  { icon: MessageSquare, title: "Messenger Copilot", desc: "Auto-greets, qualifies leads, summarizes chats, escalates urgency — within Meta reply windows." },
  { icon: Shield, title: "Comment Moderator", desc: "Detects spam, hate, escalation. Hides, replies, or escalates with confidence thresholds." },
  { icon: TrendingUp, title: "Trend Discovery", desc: "Local, regional, and global trend signals ranked by relevance to your Page." },
  { icon: Languages, title: "40+ Languages", desc: "Detects, translates, replies in the audience's language while preserving your brand tone." },
  { icon: Workflow, title: "Approval Workflows", desc: "Sensitive content always routes through a human queue with full reasoning visible." },
  { icon: BarChart3, title: "Executive Analytics", desc: "Sentiment trends, audience growth, AI activity, response time, conversion metrics." },
  { icon: Eye, title: "Full Audit Logs", desc: "Every AI action logged: what, why, confidence, source, approval state, override." },
];

const steps = [
  { title: "Connect Facebook", desc: "Sign in with Meta OAuth. Grant the Pages you want FACEPILOT to manage." },
  { title: "AI scans your Page", desc: "We learn your voice, audience, peak hours, and content themes." },
  { title: "Configure policies", desc: "Set risk thresholds, language preferences, approval rules per Page." },
  { title: "Ship & supervise", desc: "AI drafts, replies, moderates. You approve what matters in one queue." },
];

const safety = [
  "Only official Meta Graph & Messenger APIs",
  "Zero browser automation or scraping",
  "Human-in-the-loop for all high-risk content",
  "Rate-limit aware queue with backoff",
  "Per-Page risk score & moderation policies",
  "Immutable audit logs for compliance teams",
];

const plans = [
  { name: "Starter", price: "$0", desc: "1 Page, basic AI", features: ["1 connected Page", "AI post drafts", "Comment classification", "Basic analytics"], cta: "Start free" },
  { name: "Growth", price: "$49", desc: "For brands & creators", featured: true, features: ["5 Pages", "Full AI suite", "Multilingual replies", "Approval workflows", "Trend discovery", "Audit logs"], cta: "Start trial" },
  { name: "Agency", price: "$199", desc: "For teams & agencies", features: ["Unlimited Pages", "Workspaces & roles", "Custom approval policies", "Priority Meta support", "API access", "SSO + SOC2"], cta: "Talk to sales" },
];
