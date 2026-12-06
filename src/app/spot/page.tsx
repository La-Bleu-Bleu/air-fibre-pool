import { SpotFinder, type Flow } from "./spot-finder";

export const metadata = { title: "Find the best spot · Air Fibre Household" };

const FLOWS: Flow[] = ["upgrade", "new", "fix"];

/**
 * SpotFinder: guided router placement (public: works before sign-in, e.g. from the box's QR code).
 * ?flow=upgrade (4G broadband customers, from the MyDialog home), new (from the coverage check) or fix (slow speeds,
 * from the Air Fibre home). Without one, it asks.
 */
export default async function SpotPage({ searchParams }: PageProps<"/spot">) {
  const { flow } = await searchParams;
  return <SpotFinder flow={FLOWS.find((f) => f === flow)} />;
}
