import { createFileRoute } from "@tanstack/react-router";
import { CriativoView } from "@/components/criativo/CriativoView";

export const Route = createFileRoute("/_app/criativo")({
  head: () => ({ meta: [{ title: "BlindAds — Nebula Members" }] }),
  component: CriativoView,
});
