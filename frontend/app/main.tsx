import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "./globals.css";
import { ClientProviders } from "./components/ClientProviders";
import { LandingScreen } from "./components/LandingScreen";
import { LoginScreen } from "./components/LoginScreen";
import { DashboardScreen } from "./components/DashboardScreen";
import { RoomScreen } from "./components/RoomScreen";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ClientProviders>
        <Routes>
          <Route path="/" element={<LandingScreen />} />
          <Route
            path="/login"
            element={
              <div className="relative w-full h-screen overflow-hidden bg-background">
                <LoginScreen />
              </div>
            }
          />
          <Route path="/dashboard" element={<DashboardScreen />} />
          <Route
            path="/room"
            element={
              <div className="relative w-full h-screen overflow-hidden bg-background">
                <RoomScreen />
              </div>
            }
          />
        </Routes>
      </ClientProviders>
    </BrowserRouter>
  </StrictMode>
);
