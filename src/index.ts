import { serve } from "bun";
import index from "./index.html";

const server = serve({
  routes: {
    "/robots.txt": () => new Response(Bun.file("public/robots.txt")),
    "/sitemap.xml": () => new Response(Bun.file("public/sitemap.xml")),

    // Serve the single-page portfolio for all unmatched routes.
    "/*": index,
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
