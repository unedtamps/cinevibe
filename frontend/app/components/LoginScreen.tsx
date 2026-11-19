import { motion } from "motion/react";
import { ArrowLeft, Chrome } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useEffect } from "react";
import { BrandMark } from "./BrandMark";
import { useAuth } from "../lib/auth-context";
import { Button } from "./ui/button";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8999";

export function LoginScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard");
      return;
    }

    const token = searchParams.get("token");
    if (token) {
      fetch(`${API_BASE}/api/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((data) => {
          login(token, data.user);
          navigate("/dashboard");
        })
        .catch(() => {
          navigate("/login");
        });
    }
  }, [searchParams, navigate, login, isAuthenticated]);

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE}/api/auth/google`;
  };

  if (isAuthenticated) return null;

  return (
    <div className="relative w-full h-full bg-background">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="absolute top-6 left-6 z-20"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/80 px-3 py-1.5 text-sm text-muted-foreground shadow-sm backdrop-blur transition-colors hover:bg-card hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back
        </Link>
      </motion.div>

      <div className="relative z-10 flex flex-col items-center justify-center h-full px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.5 }}
          className="w-full max-w-sm rounded-2xl border bg-card p-8 text-center shadow-[0_12px_48px_-16px_rgba(0,0,0,0.12)]"
        >
          <h1 className="flex items-center justify-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <BrandMark className="size-6 shrink-0 text-primary" />
            <span>Sign in to Cinevibe</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pick tonight&apos;s film and listen in.
          </p>

          <Button
            size="lg"
            onClick={handleGoogleLogin}
            className="mt-8 w-full gap-2 cursor-pointer"
          >
            <Chrome className="w-4 h-4" />
            <span>Continue with Google</span>
          </Button>

          <p className="mt-6 text-xs text-muted-foreground">
            By continuing, you agree to our Terms &amp; Privacy
          </p>
        </motion.div>
      </div>
    </div>
  );
}
