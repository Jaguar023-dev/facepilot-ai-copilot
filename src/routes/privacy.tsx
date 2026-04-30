import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | FacePilot" },
      {
        name: "description",
        content:
          "How FacePilot collects, uses, stores, and protects your data when you connect Facebook Pages and use our AI copilot.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const updated = "April 30, 2026";
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-foreground">
      <h1 className="text-4xl font-bold tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {updated}</p>

      <section className="prose prose-neutral dark:prose-invert mt-10 space-y-6">
        <p>
          FacePilot ("we", "us", "our") provides an AI copilot that helps users
          manage their Facebook Pages. This Privacy Policy explains what data we
          collect, how we use it, and the choices you have.
        </p>

        <h2 className="text-2xl font-semibold">1. Information we collect</h2>
        <ul className="list-disc pl-6">
          <li>
            <strong>Account data:</strong> name and email address you provide
            when signing up.
          </li>
          <li>
            <strong>Meta / Facebook data:</strong> when you connect a Facebook
            account, we receive your public profile, the list of Pages you
            manage, Page metadata (name, category, follower count, picture),
            Page access tokens, posts, and Page insights — only for Pages you
            explicitly connect.
          </li>
          <li>
            <strong>Usage data:</strong> logs of actions you perform inside
            FacePilot (publishing, scheduling, AI prompts) for security and
            audit purposes.
          </li>
        </ul>

        <h2 className="text-2xl font-semibold">2. How we use information</h2>
        <ul className="list-disc pl-6">
          <li>To authenticate you and operate your workspace.</li>
          <li>
            To publish, schedule, and analyze content on the Facebook Pages you
            connect, on your behalf.
          </li>
          <li>To generate AI suggestions, captions, and insights.</li>
          <li>To secure the service and comply with legal obligations.</li>
        </ul>

        <h2 className="text-2xl font-semibold">3. Sharing</h2>
        <p>
          We do not sell your personal data. We share data only with
          sub-processors required to run the service (cloud hosting, database,
          AI model providers) and with Meta when you take an action that
          requires it (e.g., publishing a post).
        </p>

        <h2 className="text-2xl font-semibold">4. Data retention</h2>
        <p>
          We retain your data while your account is active. You can disconnect
          a Facebook Page or delete your account at any time, after which we
          delete associated tokens and Page data within 30 days.
        </p>

        <h2 className="text-2xl font-semibold">5. Your rights</h2>
        <p>
          You may access, correct, export, or delete your data. Contact us at{" "}
          <a className="underline" href="mailto:privacy@facepilot.app">
            privacy@facepilot.app
          </a>{" "}
          or use the{" "}
          <a className="underline" href="/data-deletion">
            Data Deletion
          </a>{" "}
          page.
        </p>

        <h2 className="text-2xl font-semibold">6. Security</h2>
        <p>
          Access tokens are stored encrypted at rest. Access to production data
          is restricted and audited.
        </p>

        <h2 className="text-2xl font-semibold">7. Changes</h2>
        <p>
          We may update this policy. Material changes will be announced in-app
          or by email.
        </p>

        <h2 className="text-2xl font-semibold">8. Contact</h2>
        <p>
          Questions? Email{" "}
          <a className="underline" href="mailto:privacy@facepilot.app">
            privacy@facepilot.app
          </a>
          .
        </p>
      </section>
    </main>
  );
}
