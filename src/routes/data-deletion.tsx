import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/data-deletion")({
  head: () => ({
    meta: [
      { title: "User Data Deletion | FacePilot" },
      {
        name: "description",
        content:
          "How to request deletion of your FacePilot account and all data associated with your Facebook connection.",
      },
    ],
  }),
  component: DataDeletionPage,
});

function DataDeletionPage() {
  const updated = "April 30, 2026";
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-foreground">
      <h1 className="text-4xl font-bold tracking-tight">User Data Deletion</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {updated}</p>

      <section className="prose prose-neutral dark:prose-invert mt-10 space-y-6">
        <p>
          FacePilot lets you fully delete your account and all data associated
          with it, including data received from Meta / Facebook (profile info,
          Page tokens, Page metadata, posts, and insights cached by us).
        </p>

        <h2 className="text-2xl font-semibold">Option 1 — In-app</h2>
        <ol className="list-decimal pl-6">
          <li>Sign in to FacePilot.</li>
          <li>
            Go to <strong>Settings → Account → Delete account</strong>.
          </li>
          <li>Confirm. Your data is removed within 30 days.</li>
        </ol>

        <h2 className="text-2xl font-semibold">Option 2 — Disconnect Facebook only</h2>
        <ol className="list-decimal pl-6">
          <li>
            Open <strong>Settings → Integrations</strong> and click{" "}
            <em>Disconnect</em> on your Facebook connection, OR
          </li>
          <li>
            Remove FacePilot from{" "}
            <a
              className="underline"
              href="https://www.facebook.com/settings?tab=business_tools"
              target="_blank"
              rel="noreferrer"
            >
              Facebook → Settings → Business Integrations
            </a>
            .
          </li>
        </ol>
        <p>
          When you disconnect, we delete your stored Facebook tokens and
          associated Page data within 30 days.
        </p>

        <h2 className="text-2xl font-semibold">Option 3 — Email request</h2>
        <p>
          Send an email from the address linked to your account to{" "}
          <a className="underline" href="mailto:privacy@facepilot.app">
            privacy@facepilot.app
          </a>{" "}
          with the subject <strong>"Data deletion request"</strong>. Include
          your account email and, if applicable, the Facebook user ID you used
          to connect. We will confirm deletion within 30 days.
        </p>

        <h2 className="text-2xl font-semibold">What gets deleted</h2>
        <ul className="list-disc pl-6">
          <li>Profile information (name, email).</li>
          <li>Facebook user ID, access tokens, and refresh data.</li>
          <li>Connected Pages, Page tokens, cached posts, and insights.</li>
          <li>Workspaces you own and audit logs tied to your account.</li>
        </ul>
        <p>
          Anonymized, aggregated logs required for security and legal
          compliance may be retained.
        </p>

        <h2 className="text-2xl font-semibold">Contact</h2>
        <p>
          Questions about deletion? Email{" "}
          <a className="underline" href="mailto:privacy@facepilot.app">
            privacy@facepilot.app
          </a>
          .
        </p>
      </section>
    </main>
  );
}
