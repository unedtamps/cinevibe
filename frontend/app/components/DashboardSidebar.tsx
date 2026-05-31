"use client";

import { useState } from "react";
import {
  Film,
  Home,
  TrendingUp,
  User,
  LogOut,
  Plus,
  Clapperboard,
} from "lucide-react";
import { Badge } from "./ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "./ui/sidebar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Room } from "../lib/api";

const FILM_GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Science Fiction",
  "Thriller",
  "War",
  "Western",
];

interface DashboardSidebarProps {
  rooms: Room[];
  activeCategory: string | null;
  onCategorySelect: (category: string | null) => void;
  onCreateRoom: () => void;
  onLogout: () => void;
  user: { display_name: string; avatar_url: string } | null;
}

export function DashboardSidebar({
  rooms,
  activeCategory,
  onCategorySelect,
  onCreateRoom,
  onLogout,
  user,
}: DashboardSidebarProps) {
  const liveCount = rooms.filter((r) => r.is_live).length;
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <a href="/dashboard">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Film className="size-4" />
                </div>
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="font-semibold tracking-[0.12em] font-[family-name:var(--font-playfair)]">
                    CINEVIBE
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {liveCount} rooms live
                  </span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Discover</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={activeCategory === null}
                  onClick={() => onCategorySelect(null)}
                  tooltip="All Rooms"
                >
                  <Home className="size-4" />
                  <span>All Rooms</span>
                  <Badge variant="secondary" className="ml-auto text-[10px]">
                    {rooms.length}
                  </Badge>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={activeCategory === "trending"}
                  onClick={() => onCategorySelect("trending")}
                  tooltip="Trending"
                >
                  <TrendingUp className="size-4" />
                  <span>Trending</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupLabel>Genres</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {FILM_GENRES.map((genre) => (
                <SidebarMenuItem key={genre}>
                  <SidebarMenuButton
                    isActive={activeCategory === genre}
                    onClick={() => onCategorySelect(genre)}
                    tooltip={genre}
                  >
                    <Clapperboard className="size-4" />
                    <span>{genre}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={onCreateRoom}
                  tooltip="Create Room"
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  <Plus className="size-4" />
                  <span>Create Room</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip={user?.display_name || "You"}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-gradient-to-br from-secondary to-primary">
                {user?.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt=""
                    className="size-full rounded-lg object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="size-4 text-white" />
                )}
              </div>
              <div className="flex flex-col gap-0.5 leading-none">
                <span className="text-sm">
                  {user?.display_name || "You"}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setShowLogoutConfirm(true)} tooltip="Sign out">
              <LogOut className="size-4" />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to sign out? You will need to log in again to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onLogout}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Sign out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sidebar>
  );
}
