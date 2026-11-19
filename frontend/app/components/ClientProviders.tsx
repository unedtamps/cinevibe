import { MotionConfig } from "motion/react";
import { AuthProvider } from "../lib/auth-context";
import { RoomPresenceProvider } from "../lib/room-presence";
import { Toaster } from "./ui/sonner";

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <RoomPresenceProvider>{children}</RoomPresenceProvider>
        <Toaster />
      </AuthProvider>
    </MotionConfig>
  );
}
