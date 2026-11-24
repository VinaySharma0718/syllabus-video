// app/signup/page.js — "/signup"
import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Create your account — LUMA" };

export default function SignupPage() {
  return (
    <div className="container app-main auth-page">
      <AuthForm mode="signup" />
    </div>
  );
}
