import { createFileRoute } from "@tanstack/react-router";

import { HouseMount } from "@/components/HouseMount";

const title = "Choose a new password — House of Sounds";
const description = "Set a new password for your House of Sounds account.";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  return <HouseMount reset />;
}
