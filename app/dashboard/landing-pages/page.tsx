import { redirect } from "next/navigation";

/** Legacy landing-pages list: pages are managed in the Experiments Hub. */
export default function LandingPagesPage() {
  redirect("/dashboard/experiments?view=pages");
}
