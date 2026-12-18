import { createFileRoute } from "@tanstack/react-router";

import { HouseMount } from "@/components/HouseMount";

const title = "House of Sounds — Music discovery and listening culture";
const description =
  "Discover records, keep a listening diary, and trace the artists and sounds that shape your taste.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <HouseMount />;
}
