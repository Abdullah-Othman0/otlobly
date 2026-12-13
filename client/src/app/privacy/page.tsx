import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Otlobly",
};

// DRAFT. Fill every [BRACKET] and have it read by someone who knows Egyptian
// data-protection law (Law 151 of 2020) before linking it from the store.
const UPDATED = "[DATE]";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
      <p className="text-muted-foreground mt-2 text-sm">Last updated {UPDATED}</p>

      <section className="mt-8 space-y-3">
        <p>
          Otlobly (&quot;we&quot;) is operated by [COMPANY NAME], [ADDRESS], Cairo,
          Egypt. This policy explains what we collect when you use the Otlobly app
          and why.
        </p>
      </section>

      <h2 className="mt-8 text-xl font-semibold">What we collect</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>
          <b>Account:</b> your email address and name, used to sign you in.
        </li>
        <li>
          <b>Delivery details:</b> the delivery pin you place on the map, the
          location your phone reports when you set it, your phone number,
          building, floor, apartment and landmark.
        </li>
        <li>
          <b>Chat and preferences:</b> the messages you send to Otlobly and the
          tastes, dislikes and budget you tell it, so it can suggest food you
          like.
        </li>
        <li>
          <b>Orders:</b> what you ordered, from which restaurant, the total and
          its status.
        </li>
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Why we use it</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>To show only restaurants that deliver to you and are open.</li>
        <li>To deliver your order and let the rider reach you.</li>
        <li>
          To spot likely mistakes or fake orders — for example when the pin is
          far from where your phone is.
        </li>
        <li>To improve recommendations.</li>
      </ul>

      <h2 className="mt-8 text-xl font-semibold">Who we share it with</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>
          <b>The restaurant you order from</b> receives your order, phone
          number, address and delivery pin so it can deliver.
        </li>
        <li>
          <b>Service providers</b> that run Otlobly for us: Supabase (database and
          sign-in), Render (servers), OpenRouter (AI that reads your chat
          messages to understand what you want) and Telegram (order alerts to
          restaurants).
        </li>
      </ul>
      <p className="mt-3">We do not sell your data.</p>

      <h2 className="mt-8 text-xl font-semibold">Location</h2>
      <p className="mt-3">
        We read your location only while you are setting your delivery pin, and
        only if you allow it. You can set the pin by moving the map instead.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Keeping and deleting data</h2>
      <p className="mt-3">
        We keep your data while your account is open and [RETENTION PERIOD]
        after you close it. To see, correct or delete your data, email
        [PRIVACY EMAIL].
      </p>

      <h2 className="mt-8 text-xl font-semibold">Contact</h2>
      <p className="mt-3">[PRIVACY EMAIL] · [PHONE]</p>
    </main>
  );
}
