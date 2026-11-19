"use client";

import { motion } from "motion/react";
import { Chrome } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../lib/auth-context";
import { Button } from "./ui/button";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8999";

export function LoginScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      router.push("/dashboard");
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
          router.push("/dashboard");
        })
        .catch(() => {
          router.push("/login");
        });
    }
  }, [searchParams, router, login, isAuthenticated]);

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
        className="absolute top-6 left-6 z-10"
      >
        <Link
          href="/"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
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
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Sign in to Cinevibe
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
