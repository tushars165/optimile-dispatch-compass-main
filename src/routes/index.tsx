import { createFileRoute } from "@tanstack/react-router";
import App from "@/optimile/App";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OptiMile — Last-Mile Operations Platform" },
      {
        name: "description",
        content:
          "OptiMile role-based portal for dispatch, operations, fleet, drivers, tenant and super admins.",
      },
      { property: "og:title", content: "OptiMile — Last-Mile Operations Platform" },
      {
        property: "og:description",
        content: "Role-based last-mile delivery operations: routes, drivers, alerts, recovery and SLA oversight.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: App,
});
