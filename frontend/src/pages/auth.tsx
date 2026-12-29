import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, BriefcaseBusiness, UserRound } from "lucide-react";
import { useAuth } from "../features/auth";

const loginSchema = z.object({ email: z.email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(100),
  email: z.email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters").max(72).refine((s) => new TextEncoder().encode(s).length <= 72, "Password must be at most 72 bytes"),
  role: z.enum(["applicant", "recruiter"]),
  companyName: z.string().max(150).optional(),
}).refine((v) => v.role !== "recruiter" || (v.companyName?.trim().length ?? 0) >= 2, { path: ["companyName"], message: "Enter your company name" });
type RegisterValues = z.infer<typeof registerSchema>;

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const loginForm = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const registerForm = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { role: "applicant" } });
  const role = registerForm.watch("role");
  const destination = (fallback: string) => {
    const from = (location.state as { from?: string } | null)?.from;
    navigate(from?.startsWith("/") && !from.startsWith("//") ? from : fallback, { replace: true });
  };
  const onLogin = loginForm.handleSubmit(async (values) => {
    setError("");
    try { const user = await login(values.email, values.password); destination(user.role === "applicant" ? "/applications" : "/workspace"); }
    catch (e) { setError(e instanceof Error ? e.message : "Sign in failed."); }
  });
  const onRegister = registerForm.handleSubmit(async (values) => {
    setError("");
    try {
      await register({ ...values, companyName: values.role === "recruiter" ? values.companyName?.trim() : undefined });
      destination(values.role === "recruiter" ? "/workspace" : "/applications");
    } catch (e) { setError(e instanceof Error ? e.message : "Registration failed."); }
  });
  const isRegister = mode === "register";
  return <div className="auth-container">
    <div className="auth-card">
      <div className="section-kicker">YOUR PATHWAY ACCOUNT</div>
      <h1>{isRegister ? "Create your account" : "Welcome back"}</h1>
      <p className="muted">{isRegister ? "Choose how you want to use Pathway." : "Sign in to manage your jobs and applications."}</p>
      {isRegister ? <form className="form-stack" onSubmit={onRegister}>
        <div className="role-options">
          {(["applicant", "recruiter"] as const).map((value) => <button type="button" key={value}
            className={"role-option" + (role === value ? " selected" : "")} onClick={() => registerForm.setValue("role", value)}>
            {value === "applicant" ? <UserRound size={20} /> : <BriefcaseBusiness size={20} />}
            {value === "applicant" ? "Applicant" : "Recruiter"}
          </button>)}
        </div>
        <label className="form-field">Full name<input {...registerForm.register("name")} placeholder="Your name" autoComplete="name" /><FieldError message={registerForm.formState.errors.name?.message} /></label>
        <label className="form-field">Email address<input {...registerForm.register("email")} type="email" placeholder="you@example.com" autoComplete="email" /><FieldError message={registerForm.formState.errors.email?.message} /></label>
        {role === "recruiter" && <label className="form-field">Company name<input {...registerForm.register("companyName")} placeholder="Company name" /><FieldError message={registerForm.formState.errors.companyName?.message} /></label>}
        <label className="form-field">Password<input {...registerForm.register("password")} type="password" placeholder="At least 10 characters" autoComplete="new-password" /><FieldError message={registerForm.formState.errors.password?.message} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={registerForm.formState.isSubmitting}>Create account <ArrowRight size={17} /></button>
      </form> : <form className="form-stack" onSubmit={onLogin}>
        <label className="form-field">Email address<input {...loginForm.register("email")} type="email" placeholder="you@example.com" autoComplete="email" /><FieldError message={loginForm.formState.errors.email?.message} /></label>
        <label className="form-field">Password<input {...loginForm.register("password")} type="password" placeholder="Your password" autoComplete="current-password" /><FieldError message={loginForm.formState.errors.password?.message} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={loginForm.formState.isSubmitting}>Sign in <ArrowRight size={17} /></button>
      </form>}
      <p className="auth-switch">{isRegister ? "Already have an account?" : "New to Pathway?"} <Link to={isRegister ? "/sign-in" : "/register"} state={location.state}>{isRegister ? "Sign in" : "Create an account"}</Link></p>
    </div>
  </div>;
}
export function FieldError({ message }: { message?: string }) {
  return message ? <span className="field-error" role="alert">{message}</span> : null;
}
