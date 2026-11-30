import { createFileRoute } from "@tanstack/react-router";
import { ThemeProvider } from "@/optimile/components/ThemeProvider";
import { ResetPasswordScreen } from "@/optimile/components/ResetPasswordScreen";

// Landing page for Supabase password-recovery and invitation emails.
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "Reset password — OptiMile" }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (search: Record<string, unknown>) => ({
    invite: search["invite"] === "1" || search["invite"] === 1 ? 1 : undefined,
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { invite } = Route.useSearch();
  return (
    <ThemeProvider>
      <ResetPasswordScreen
        mode={invite ? "invite" : "reset"}
        onDone={() => window.location.assign("/")}
      />
    </ThemeProvider>
  );
}
