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
    <div className="relative w-full h-full bg-background overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-secondary/20 via-background to-primary/20" />

      <motion.div
        className="absolute top-1/4 left-1/4 w-64 h-64 bg-accent/5 rounded-full blur-[100px]"
        animate={{ x: [0, 30, 0], y: [0, -30, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />

      <div className="relative z-10 flex flex-col items-center justify-center h-full px-6 md:px-8">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute top-8 md:top-12 left-4 md:left-6"
        >
          <Link
            href="/"
            className="text-muted-foreground hover:text-accent transition-colors text-sm md:text-base cursor-pointer"
          >
            Back
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="relative w-full max-w-sm md:max-w-md lg:max-w-lg"
        >
          <div className="relative backdrop-blur-xl bg-card border border-border rounded-2xl p-8 md:p-12 lg:p-14 shadow-2xl">
            <div className="absolute inset-0 rounded-2xl overflow-hidden">
              <motion.div
                className="absolute inset-0 bg-gradient-to-r from-transparent via-accent/5 to-transparent"
                animate={{ x: ["-100%", "100%"] }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
              />
            </div>

            <div className="relative z-10">
              <motion.h2
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="text-center text-2xl md:text-3xl lg:text-4xl text-foreground mb-3 md:mb-4 tracking-wide font-[family-name:var(--font-playfair)]"
              >
                Ticket to Entry
              </motion.h2>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-center text-muted-foreground text-sm md:text-base mb-8 md:mb-12"
              >
                Choose your preferred sign-in method
              </motion.p>

              <div className="flex flex-col gap-3 md:gap-4">
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={handleGoogleLogin}
                    className="w-full gap-3 md:gap-4 py-3 md:py-4 border-border hover:border-accent/30 hover:bg-accent/5 cursor-pointer"
                  >
                    <Chrome className="w-5 h-5 md:w-6 md:h-6" />
                    <span>Continue with Google</span>
                  </Button>
                </motion.div>
              </div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.8 }}
                className="mt-6 md:mt-8 pt-6 border-t border-border"
              >
                <p className="text-center text-xs md:text-sm text-muted-foreground">
                  By continuing, you agree to our Terms & Privacy
                </p>
              </motion.div>
            </div>
          </div>

          <div className="absolute -inset-1 bg-gradient-to-r from-accent/20 via-secondary/20 to-accent/20 rounded-2xl blur-xl -z-10" />
        </motion.div>
      </div>
    </div>
  );
}
