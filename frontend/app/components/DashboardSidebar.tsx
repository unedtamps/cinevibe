import { useState, useMemo } from "react";
import { Home, TrendingUp, User, LogOut, Plus } from "lucide-react";
import { BrandMark } from "./BrandMark";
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

  const genreCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const room of rooms) {
      for (const g of room.genres || []) {
        const key = g.toLowerCase();
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    return counts;
  }, [rooms]);

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="rounded-md">
              <a href="/dashboard">
                <BrandMark className="size-6 shrink-0 text-foreground" />
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="text-[15px] font-semibold tracking-tight text-foreground">
                    Cinevibe
                  </span>
                  <span className="font-mono text-[10px] tracking-wider text-muted-foreground tabular-nums">
                    {String(liveCount).padStart(2, "0")} LIVE
                  </span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="overflow-x-hidden px-1 py-2">
        <SidebarGroup>
          <SidebarGroupLabel className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            Discover
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={activeCategory === null}
                  onClick={() => onCategorySelect(null)}
                  tooltip="All Rooms"
                  className="rounded-md"
                >
                  <Home className="size-4" />
                  <span>All Rooms</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                    {rooms.length}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={activeCategory === "trending"}
                  onClick={() => onCategorySelect("trending")}
                  tooltip="Most Active"
                  className="rounded-md"
                >
                  <TrendingUp className="size-4" />
                  <span>Most Active</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupLabel className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            Genres
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {FILM_GENRES.map((genre) => {
                const count = genreCounts[genre.toLowerCase()] || 0;
                const isActive = activeCategory === genre;
                return (
                  <SidebarMenuItem key={genre}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => onCategorySelect(genre)}
                      tooltip={genre}
                      className="rounded-md h-8 text-[13px]"
                    >
                      <span
                        className={`truncate ${
                          isActive
                            ? "font-medium text-foreground"
                            : count > 0
                              ? "text-foreground"
                              : "text-muted-foreground"
                        }`}
                      >
                        {genre}
                      </span>
                      {count > 0 && (
                        <span className="ml-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                          {count}
                        </span>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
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
                  tooltip="Open Room"
                  className="rounded-md bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                >
                  <Plus className="size-4" />
                  <span>Open Room</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={user?.display_name || "You"}
              className="rounded-md"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-sm bg-muted overflow-hidden border border-border">
                {user?.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt=""
                    className="size-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User className="size-4 text-muted-foreground" />
                )}
              </div>
              <div className="flex flex-col gap-0.5 leading-none min-w-0">
                <span className="text-sm font-medium text-foreground truncate">
                  {user?.display_name || "You"}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  MEMBER
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => setShowLogoutConfirm(true)}
              tooltip="Sign out"
              className="rounded-md text-muted-foreground hover:text-foreground"
            >
              <LogOut className="size-4" />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out of Cinevibe?</AlertDialogTitle>
            <AlertDialogDescription>
              You will need to sign in with Google again to enter or open live
              rooms.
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
