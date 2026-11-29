import { SpotFinder } from "./spot-finder";

export const metadata = { title: "Find the best spot · Air Fibre Household" };

/** SpotFinder: guided router placement (public: works before sign-in, e.g. from the box's QR code). */
export default function SpotPage() {
  return <SpotFinder />;
}
