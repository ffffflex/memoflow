import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FlexFlow",
    short_name: "FlexFlow",
    description: "A simple cross-platform planner for tasks, projects and daily life.",
    start_url: "/",
    id: "/",
    display: "standalone",
    background_color: "#f6f7fb",
    theme_color: "#0f172a",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon-192.png?v=flexflow-1",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png?v=flexflow-1",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icon-512-maskable.png?v=flexflow-1",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
