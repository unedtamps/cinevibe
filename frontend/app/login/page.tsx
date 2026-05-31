"use client";

import { Suspense } from "react";
import { LoginScreen } from "../components/LoginScreen";

export default function LoginPage() {
  return (
    <div className="relative w-full h-screen overflow-hidden bg-background">
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-full">
            <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <LoginScreen />
      </Suspense>
    </div>
  );
}
