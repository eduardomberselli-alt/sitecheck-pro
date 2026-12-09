import { createFileRoute, redirect } from "@tanstack/react-router";

// Atalho: /r/demo leva para /demo.
export const Route = createFileRoute("/r/demo")({
  ssr: false,
  beforeLoad: () => {
    throw redirect({ to: "/demo" });
  },
  component: () => null,
});
