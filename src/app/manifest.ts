import type { MetadataRoute } from "next";
import icon192 from "./icons/192.png";
import icon512 from "./icons/512.png";

/** What a phone needs to install Onyva. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Onyva",
    short_name: "Onyva",
    // Leads to the person's language, so the manifest has none.
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffc933",
    theme_color: "#ffc933",
    icons: [icon192, icon512].flatMap(({ src, width, height }) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src,
        sizes: `${width}x${height}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
