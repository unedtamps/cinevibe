"use client";

import { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, SlidersHorizontal, Plus, Film } from "lucide-react";
import { useRouter } from "next/navigation";
import { RoomCard } from "./RoomCard";
import { CreateRoomModal } from "./CreateRoomModal";
import { DashboardSidebar } from "./DashboardSidebar";
import { api, Room } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useRoomPresence } from "../lib/room-presence";
import { RoomBanner } from "./RoomBanner";
import { Skeleton } from "./ui/skeleton";
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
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
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

function RoomCardSkeleton() {
  return (
    <div className="relative h-40 sm:h-44 md:h-48 lg:h-52 rounded-xl overflow-hidden border border-border">
      <div className="absolute inset-0 bg-background" />
      <div className="relative z-10 h-full flex flex-col justify-between p-3 md:p-4">
        <div className="flex items-start justify-between">
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-10 rounded-full" />
        </div>
        <div>
          <Skeleton className="h-5 w-full mb-2" />
          <Skeleton className="h-4 w-3/4 mb-1.5" />
          <div className="flex gap-1">
            <Skeleton className="h-4 w-12 rounded-full" />
            <Skeleton className="h-4 w-14 rounded-full" />
            <Skeleton className="h-4 w-10 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isInRoom, activeRoom } = useRoomPresence();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchPreview, setShowSearchPreview] = useState(false);
  const [searchResults, setSearchResults] = useState<Room[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showJoinConfirm, setShowJoinConfirm] = useState(false);
  const [selectedRoomToJoin, setSelectedRoomToJoin] = useState<Room | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const loadRooms = useCallback(async (search = "") => {
    try {
      setLoading(true);
      const data = await api.getRooms(search);
      setRooms(data.rooms || []);
    } catch {
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRooms();
  }, [loadRooms]);

  const filteredByCategory = useCallback(
    (category: string | null) => {
      if (!category) return rooms;
      if (category === "trending") {
        return [...rooms].sort((a, b) => b.participant_count - a.participant_count);
      }
      return rooms.filter((r) =>
        (r.genres || []).some(
          (g) => g.toLowerCase() === category.toLowerCase()
        )
      );
    },
    [rooms]
  );

  const filterRooms = useCallback(
    (query: string) => {
      if (!query.trim()) {
        setSearchResults([]);
        return [];
      }
      const base = filteredByCategory(activeCategory);
      const lower = query.toLowerCase();
      return base.filter(
        (r) =>
          r.title.toLowerCase().includes(lower) ||
          r.tags.some((t) => t.toLowerCase().includes(lower))
      );
    },
    [filteredByCategory, activeCategory]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    if (query.trim()) {
      const results = filterRooms(query);
      setSearchResults(results);
      setShowSearchPreview(true);
    } else {
      setSearchResults([]);
      setShowSearchPreview(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSearchPreview(false);
    loadRooms(searchQuery);
  };

  const handlePreviewRoomClick = (room: Room) => {
    setShowSearchPreview(false);
    if (isInRoom && activeRoom) {
      router.push(`/room?id=${activeRoom.roomId}`);
      return;
    }
    setSelectedRoomToJoin(room);
    setShowJoinConfirm(true);
  };

  const confirmJoinRoom = () => {
    if (selectedRoomToJoin) {
      router.push(`/room?id=${selectedRoomToJoin.id}`);
    }
  };

  const handleCreateRoom = (room: Room) => {
    router.push(`/room?id=${room.id}&is_master=true`);
  };

  const handleRoomClick = (room: Room) => {
    if (isInRoom && activeRoom) {
      router.push(`/room?id=${activeRoom.roomId}`);
      return;
    }
    setSelectedRoomToJoin(room);
    setShowJoinConfirm(true);
  };

  const handleCategorySelect = (category: string | null) => {
    setActiveCategory(category);
  };

  const displayRooms =
    searchQuery.trim() && searchResults.length > 0
      ? searchResults
      : filteredByCategory(activeCategory);

  return (
    <SidebarProvider>
      <DashboardSidebar
        rooms={rooms}
        activeCategory={activeCategory}
        onCategorySelect={handleCategorySelect}
        onCreateRoom={() => setIsCreateModalOpen(true)}
        onLogout={logout}
        user={
          user
            ? { display_name: user.display_name, avatar_url: user.avatar_url }
            : null
        }
      />

      <SidebarInset id="main-content">
        <div className="relative w-full h-full bg-background overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-background via-background to-background" />

          <div className="relative z-20 border-b border-border">
            <div className="flex items-center justify-between px-3 md:px-4 lg:px-6 pt-4 md:pt-6 pb-3">
              <div className="flex items-center gap-3">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                  <span className="text-xs text-primary font-medium tracking-wide">
                    LIVE
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border">
                  <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span className="text-muted-foreground text-xs">
                    {rooms.length} Active
                  </span>
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => setIsCreateModalOpen(true)}
                >
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">Create Room</span>
                  <span className="sm:hidden">Create</span>
                </Button>
              </div>
            </div>

            <div className="px-3 md:px-4 lg:px-6 pb-4">
              <form
                onSubmit={handleSearchSubmit}
                className="relative max-w-2xl"
              >
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
                <input
                  type="text"
                  placeholder="Search by Film or Tag..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onFocus={() =>
                    searchQuery.trim() && setShowSearchPreview(true)
                  }
                  className="w-full pl-9 pr-10 py-2 text-sm bg-input-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 focus:bg-card transition-all"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-accent transition-colors z-10"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {showSearchPreview && searchResults.length > 0 && (
                    <>
                      <div
                        className="fixed inset-0 z-20 bg-black/20"
                        onClick={() => setShowSearchPreview(false)}
                      />
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-30 max-h-[300px] overflow-y-auto"
                      >
                        <div className="px-4 py-2 border-b border-border bg-card/50">
                          <div className="flex items-center justify-between">
                            <p className="text-xs text-muted-foreground tracking-wider">
                              SEARCH RESULTS
                            </p>
                            <span className="text-xs text-muted-foreground">
                              {searchResults.length} room
                              {searchResults.length !== 1 ? "s" : ""}
                            </span>
                          </div>
                        </div>
                        <div className="py-1">
                          {searchResults.map((room) => (
                            <button
                              key={room.id}
                              onClick={() => handlePreviewRoomClick(room)}
                              className="w-full px-4 py-2 flex items-center gap-3 hover:bg-muted/50 transition-colors group text-left cursor-pointer"
                            >
                              <div className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-muted flex items-center justify-center">
                                <Film className="w-4 h-4 text-muted-foreground" />
                                {room.is_live && (
                                  <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-destructive" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="text-sm text-foreground group-hover:text-accent transition-colors truncate">
                                  {room.title}
                                </h3>
                                <span className="text-xs text-muted-foreground">
                                  {room.participant_count} people
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    </>
                  )}

                  {showSearchPreview &&
                    searchQuery.trim() &&
                    searchResults.length === 0 && (
                      <>
                        <div
                          className="fixed inset-0 z-20 bg-black/20"
                          onClick={() => setShowSearchPreview(false)}
                        />
                        <motion.div
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-xl shadow-2xl overflow-hidden z-30 px-4 py-4 text-center"
                        >
                          <p className="text-sm text-muted-foreground">
                            No rooms found for &quot;{searchQuery}&quot;
                          </p>
                        </motion.div>
                      </>
                    )}
                </AnimatePresence>
              </form>
            </div>
          </div>

          <div className="relative z-10 h-[calc(100%-120px)] md:h-[calc(100%-130px)] overflow-y-auto px-3 md:px-4 lg:px-6 pt-4 pb-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="h-6 w-1 rounded-full bg-gradient-to-b from-accent to-secondary" />
                <div>
                  <h2 className="text-foreground tracking-[0.1em] text-sm font-medium font-[family-name:var(--font-playfair)]">
                    {activeCategory ? activeCategory : "LIVE DISCUSSIONS"}
                  </h2>
                  <p className="text-[10px] text-muted-foreground">
                    Join the conversation
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {activeCategory && (
                  <Badge
                    variant="secondary"
                    className="cursor-pointer"
                    onClick={() => setActiveCategory(null)}
                  >
                    Clear filter
                  </Badge>
                )}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 md:gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <RoomCardSkeleton key={i} />
                ))}
              </div>
            ) : displayRooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
                <Film className="w-10 h-10 mb-3 opacity-50" />
                <p className="text-sm">No live rooms right now</p>
                <p className="text-xs mt-1">Create one to get started!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 md:gap-5">
                {displayRooms.map((room, index) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    index={index}
                    onJoin={() => handleRoomClick(room)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-background to-transparent pointer-events-none z-10" />

          <CreateRoomModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onCreateRoom={handleCreateRoom}
          />

          <AlertDialog
            open={showJoinConfirm}
            onOpenChange={setShowJoinConfirm}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-secondary">
                    <Film className="size-5 text-accent-foreground" />
                  </div>
                </div>
                <AlertDialogTitle>
                  {selectedRoomToJoin?.title}
                </AlertDialogTitle>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                  <span className="flex items-center gap-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-destructive" />
                    <span className="text-destructive font-medium">LIVE</span>
                  </span>
                  <span>•</span>
                  <span>{selectedRoomToJoin?.participant_count} participants</span>
                </div>
                <AlertDialogDescription>
                  Join this live discussion? You will enter as a listener and
                  can raise your hand to speak.
                </AlertDialogDescription>
              </AlertDialogHeader>

              {selectedRoomToJoin && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRoomToJoin.tags.map((tag, i) => (
                    <Badge key={i} variant="secondary" className="text-[10px]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmJoinRoom}
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  Join Room
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </SidebarInset>
      <RoomBanner />
    </SidebarProvider>
  );
}
