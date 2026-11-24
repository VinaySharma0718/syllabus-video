// app/login/page.js — "/login"
import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Log in — LUMA" };

export default function LoginPage() {
  return (
    <div className="container app-main auth-page">
      <AuthForm mode="login" />
    </div>
  );
}
