"use client";

import { Suspense } from "react";
import { RoomScreen } from "../components/RoomScreen";

export default function RoomPage() {
  return (
    <div className="relative w-full h-screen overflow-hidden bg-background">
      <Suspense
        fallback={
          <div className="flex items-center justify-center h-full">
            <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <RoomScreen />
      </Suspense>
    </div>
  );
}
