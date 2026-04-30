import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service | FacePilot" },
      {
        name: "description",
        content:
          "The terms governing your use of FacePilot, an AI copilot for Facebook Page management.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  const updated = "April 30, 2026";
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-foreground">
      <h1 className="text-4xl font-bold tracking-tight">Terms of Service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {updated}</p>

      <section className="prose prose-neutral dark:prose-invert mt-10 space-y-6">
        <h2 className="text-2xl font-semibold">1. Acceptance</h2>
        <p>
          By creating an account or using FacePilot ("the Service"), you agree
          to these Terms of Service. If you do not agree, do not use the
          Service.
        </p>

        <h2 className="text-2xl font-semibold">2. The Service</h2>
        <p>
          FacePilot helps you manage Facebook Pages — publishing, scheduling,
          analytics, and AI-assisted content. You are responsible for the
          content you publish through the Service.
        </p>

        <h2 className="text-2xl font-semibold">3. Your account</h2>
        <ul className="list-disc pl-6">
          <li>You must provide accurate information and keep it up to date.</li>
          <li>You are responsible for safeguarding your credentials.</li>
          <li>
            You must have the right to manage any Facebook Page you connect.
          </li>
        </ul>

        <h2 className="text-2xl font-semibold">4. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul className="list-disc pl-6">
          <li>Violate Meta's Platform Terms or Community Standards.</li>
          <li>
            Publish unlawful, hateful, deceptive, or infringing content.
          </li>
          <li>
            Reverse engineer, abuse, or attempt to disrupt the Service.
          </li>
        </ul>

        <h2 className="text-2xl font-semibold">5. AI-generated content</h2>
        <p>
          AI suggestions are provided "as is". You are responsible for
          reviewing and approving anything published to your Pages.
        </p>

        <h2 className="text-2xl font-semibold">6. Termination</h2>
        <p>
          You may stop using the Service and delete your account at any time.
          We may suspend or terminate accounts that violate these Terms or pose
          a risk to the Service or its users.
        </p>

        <h2 className="text-2xl font-semibold">7. Disclaimer & liability</h2>
        <p>
          The Service is provided "as is" without warranties of any kind. To
          the maximum extent permitted by law, FacePilot is not liable for any
          indirect, incidental, or consequential damages.
        </p>

        <h2 className="text-2xl font-semibold">8. Changes</h2>
        <p>
          We may update these Terms. Continued use of the Service after changes
          constitutes acceptance.
        </p>

        <h2 className="text-2xl font-semibold">9. Contact</h2>
        <p>
          Email{" "}
          <a className="underline" href="mailto:support@facepilot.app">
            support@facepilot.app
          </a>
          .
        </p>
      </section>
    </main>
  );
}
