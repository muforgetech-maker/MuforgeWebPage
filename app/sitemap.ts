import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://muforge.in";

  return [
    "",
    "/about",
    "/our-story",
    "/services",
    "/portfolio",
    "/sap-training",
    "/sap-training/register",
    "/contact",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: path === "" ? 1 : 0.8,
  }));
}
