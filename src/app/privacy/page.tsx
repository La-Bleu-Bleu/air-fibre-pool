import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Privacy · MyDialog trial" };

/** Short privacy notice for the staff trial (public: linked from the intro before people finish signing up). */
export default function PrivacyPage() {
  return (
    <div className="pb-10">
      <PageHeader eyebrow="MyDialog trial" title="Privacy notice" />
      <article className="mx-4 space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 text-[15px] leading-relaxed">
        <p>
          This is a prototype that Dialog staff are testing. It isn&apos;t the real MyDialog app, and nothing in it touches
          your real Dialog account, bill or Star Points.
        </p>
        <section>
          <h2 className="font-bold">What we store</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            <li>Your mobile number, and the name you enter.</li>
            <li>
              What you do in the prototype: test Star Points, boosters you get, buy, switch on and gift (with the name and
              number you gift to), your Daily Puzzle results and times, and vouchers you claim.
            </li>
            <li>Your Air Fibre household: the names and numbers of the lines you add, allocations and data requests.</li>
            <li>Feedback you send, with the screen you were on and your phone&apos;s screen size and browser.</li>
            <li>Which parts of the app you open and when, so we can see what people use.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-bold">What other testers see</h2>
          <p className="mt-1 text-muted">
            Your name on the Daily Puzzles leaderboard (or &quot;Tester&quot; and the last 4 digits of your number if you
            didn&apos;t enter one), and your name on boosters you gift. People in your Air Fibre household see the household as
            usual; only its owner sees everyone&apos;s numbers.
          </p>
        </section>
        <section>
          <h2 className="font-bold">Camera, location and motion</h2>
          <p className="mt-1 text-muted">
            SpotFinder uses them on your phone only, when you use it. They aren&apos;t sent to us. Its map loads tiles from
            OpenStreetMap.
          </p>
        </section>
        <section>
          <h2 className="font-bold">Who can see it, and for how long</h2>
          <p className="mt-1 text-muted">
            Only the trial team. We use it to improve the product and delete it when the trial ends. To have your data
            removed sooner, tell the trial team (or use Trial → feedback in the app).
          </p>
        </section>
      </article>
    </div>
  );
}
