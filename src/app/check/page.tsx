import { EligibilityCheck } from "./eligibility-check";

export const metadata = { title: "Will Air Fibre work here? · Air Fibre Household" };

/** Pre-sale eligibility check (public: used before buying). */
export default function CheckPage() {
  return <EligibilityCheck />;
}
