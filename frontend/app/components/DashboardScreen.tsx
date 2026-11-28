import { useState, useCallback, useEffect, useMemo } from "react";
import {
  Search,
  Plus,
  Film,
  Lock,
  DoorOpen,
  ArrowRight,
  X,
} from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { RoomCard } from "./RoomCard";
import { RoomPosterSlideshow } from "./RoomPosterSlideshow";
import { CreateRoomModal } from "./CreateRoomModal";
import { DashboardSidebar } from "./DashboardSidebar";
import { api, Room } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useRoomPresence } from "../lib/room-presence";
import { leavePersistentRoom } from "../lib/livekit";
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
    <div className="rounded-md border border-border bg-card overflow-hidden">
      <Skeleton className="h-44 w-full rounded-none" />
      <div className="p-4 space-y-2.5">
        <div className="flex justify-between">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-16" />
        </div>
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-3 w-1/2 mt-3" />
      </div>
    </div>
  );
}

export function DashboardScreen() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { isInRoom, activeRoom, leaveRoom } = useRoomPresence();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchPreview, setShowSearchPreview] = useState(false);
  const [searchResults, setSearchResults] = useState<Room[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showJoinConfirm, setShowJoinConfirm] = useState(false);
  const [selectedRoomToJoin, setSelectedRoomToJoin] = useState<Room | null>(
    null
  );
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
        return [...rooms].sort(
          (a, b) => b.participant_count - a.participant_count
        );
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

  const handleClearSearch = () => {
    setSearchQuery("");
    setSearchResults([]);
    setShowSearchPreview(false);
    loadRooms("");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSearchPreview(false);
    loadRooms(searchQuery);
  };

  const handlePreviewRoomClick = (room: Room) => {
    setShowSearchPreview(false);
    if (isInRoom && activeRoom && activeRoom.roomId === room.id) {
      navigate(`/room?id=${room.id}`);
      return;
    }
    setSelectedRoomToJoin(room);
    setShowJoinConfirm(true);
  };

  const confirmJoinRoom = async () => {
    if (!selectedRoomToJoin || selectedRoomToJoin.is_locked) return;

    if (
      isInRoom &&
      activeRoom &&
      activeRoom.roomId !== selectedRoomToJoin.id
    ) {
      const previousTitle = activeRoom.title;
      try {
        await api.leaveRoom(activeRoom.roomId);
      } catch {
        // Ignore leave errors when switching rooms
      }
      leavePersistentRoom();
      leaveRoom();
      toast("You left the room", {
        description: previousTitle,
        duration: 3500,
      });
    }

    navigate(`/room?id=${selectedRoomToJoin.id}`);
  };

  const handleCreateRoom = (room: Room) => {
    navigate(`/room?id=${room.id}&is_master=true`);
  };

  const handleRoomClick = (room: Room) => {
    if (isInRoom && activeRoom && activeRoom.roomId === room.id) {
      navigate(`/room?id=${room.id}`);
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

  const showFeatured =
    !loading &&
    !activeCategory &&
    !searchQuery.trim() &&
    displayRooms.length > 0;

  const { featuredRoom, gridRooms } = useMemo(() => {
    if (!showFeatured) {
      return { featuredRoom: null as Room | null, gridRooms: displayRooms };
    }
    const sorted = [...displayRooms].sort(
      (a, b) => b.participant_count - a.participant_count
    );
    const featured = sorted[0];
    const rest = displayRooms.filter((r) => r.id !== featured.id);
    return { featuredRoom: featured, gridRooms: rest };
  }, [showFeatured, displayRooms]);

  const switchingRooms =
    !!isInRoom &&
    !!activeRoom &&
    !!selectedRoomToJoin &&
    activeRoom.roomId !== selectedRoomToJoin.id;

  const isLastInCurrentRoom =
    switchingRooms &&
    (rooms.find((r) => r.id === activeRoom?.roomId)?.participant_count ?? 0) <=
      1;

  const liveCount = rooms.filter((r) => r.is_live).length;

  const headingLabel =
    activeCategory === "trending"
      ? "Most Active"
      : activeCategory || "Live Rooms";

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
        <div className="flex flex-col h-screen w-full bg-background overflow-hidden">
          {/* Single-row calm editorial programme header */}
          <header className="relative z-20 shrink-0 border-b border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 lg:px-8 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <SidebarTrigger />
                <div className="h-4 w-px bg-border hidden sm:block" />
                <div className="flex items-baseline gap-3 min-w-0">
                  <h1 className="text-base md:text-lg font-semibold tracking-[-0.02em] text-foreground truncate">
                    {headingLabel}
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wider text-muted-foreground tabular-nums shrink-0">
                    <span
                      className="size-1.5 rounded-full bg-destructive"
                      aria-hidden="true"
                    />
                    {String(liveCount).padStart(2, "0")} LIVE
                  </span>
                </div>
                {activeCategory && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory(null)}
                    className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted px-2 py-0.5 text-[11px] font-mono text-foreground hover:border-border-strong cursor-pointer"
                  >
                    <span>Clear</span>
                    <X className="size-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <form
                  onSubmit={handleSearchSubmit}
                  className="relative flex-1 sm:w-64 md:w-72"
                >
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search films or tags..."
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onFocus={() =>
                      searchQuery.trim() && setShowSearchPreview(true)
                    }
                    className="w-full h-9 pl-8 pr-8 text-sm bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}

                  {showSearchPreview && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setShowSearchPreview(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-1.5 bg-card border border-border-strong rounded-md shadow-[0_14px_36px_-12px_rgba(17,18,20,0.18)] overflow-hidden z-30 max-h-[300px] overflow-y-auto">
                        {searchResults.length > 0 ? (
                          <>
                            <div className="px-3.5 py-2 border-b border-border bg-muted/60 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                              <span>Matches</span>
                              <span>{searchResults.length}</span>
                            </div>
                            <div className="divide-y divide-border">
                              {searchResults.map((room) => (
                                <button
                                  key={room.id}
                                  type="button"
                                  onClick={() => handlePreviewRoomClick(room)}
                                  className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-muted/60 transition-colors text-left cursor-pointer"
                                >
                                  <div className="relative w-10 h-7 rounded-sm overflow-hidden shrink-0 bg-muted flex items-center justify-center border border-border">
                                    {room.image_url ? (
                                      <img
                                        src={room.image_url}
                                        alt=""
                                        className="size-full object-cover"
                                      />
                                    ) : (
                                      <Film className="size-3.5 text-muted-foreground" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate">
                                      {room.title}
                                    </p>
                                    <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                      {room.participant_count} IN ROOM
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </>
                        ) : (
                          <div className="px-4 py-5 text-center text-sm text-muted-foreground">
                            No rooms matching &ldquo;{searchQuery}&rdquo;
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </form>

                <Button
                  size="default"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="shrink-0 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">Open Room</span>
                  <span className="sm:hidden">Open</span>
                </Button>
              </div>
            </div>
          </header>

          {/* Main scrollable programme area */}
          <div
            className={`flex-1 overflow-y-auto px-4 md:px-6 lg:px-8 py-6 ${
              isInRoom ? "pb-24" : "pb-10"
            }`}
          >
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <RoomCardSkeleton key={i} />
                ))}
              </div>
            ) : displayRooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center border border-border bg-card rounded-md py-16 px-6 text-center max-w-lg mx-auto mt-8">
                <Film className="size-7 text-muted-foreground/60 mb-3" />
                <p className="text-base font-semibold text-foreground">
                  {activeCategory
                    ? `No live rooms in ${activeCategory}`
                    : "No live rooms right now"}
                </p>
                <p className="text-sm text-muted-foreground mt-1.5 max-w-sm">
                  {activeCategory
                    ? "Try clearing the filter or open a room for this genre."
                    : "Pick a film and open the first discussion."}
                </p>
                <div className="mt-5 flex items-center gap-2.5">
                  {activeCategory && (
                    <Button
                      variant="outline"
                      onClick={() => setActiveCategory(null)}
                      className="cursor-pointer"
                    >
                      Show all rooms
                    </Button>
                  )}
                  <Button
                    onClick={() => setIsCreateModalOpen(true)}
                    className="cursor-pointer"
                  >
                    <Plus className="size-4" />
                    <span>Open a room</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-8 max-w-[1440px]">
                {/* Featured most-active screening strip */}
                {featuredRoom && (
                  <section aria-label="Featured live room">
                    <button
                      type="button"
                      onClick={() => handleRoomClick(featuredRoom)}
                      className="group w-full flex flex-col sm:flex-row text-left rounded-md border border-border bg-card overflow-hidden transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                    >
                      <div className="relative w-full h-52 sm:h-[264px] md:h-[280px] sm:w-[176px] md:w-[188px] shrink-0 bg-muted overflow-hidden border-b sm:border-b-0 sm:border-r border-border">
                        <RoomPosterSlideshow
                          room={featuredRoom}
                          imgClassName="object-top"
                          iconClassName="size-8"
                        />
                      </div>

                      <div className="flex flex-1 min-w-0 flex-col justify-between p-5 md:p-6">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-wider tabular-nums">
                            {featuredRoom.is_live && (
                              <span className="inline-flex items-center gap-1.5 text-destructive font-medium">
                                <span
                                  className="size-1.5 rounded-full bg-destructive"
                                  aria-hidden="true"
                                />
                                ON AIR NOW
                              </span>
                            )}
                            <span className="text-muted-foreground">
                              {featuredRoom.participant_count}{" "}
                              {featuredRoom.participant_count === 1
                                ? "PERSON"
                                : "PEOPLE"}{" "}
                              IN ROOM
                            </span>
                            {featuredRoom.is_locked && (
                              <span className="inline-flex items-center gap-1 text-hand font-medium">
                                <Lock className="size-3" />
                                LOCKED
                              </span>
                            )}
                          </div>

                          <h2 className="mt-3 text-xl md:text-2xl font-semibold tracking-[-0.025em] text-foreground leading-tight">
                            {featuredRoom.title}
                          </h2>

                          {featuredRoom.creator_name && (
                            <p className="mt-2 text-sm text-muted-foreground">
                              Hosted by{" "}
                              <span className="text-foreground font-medium">
                                {featuredRoom.creator_name}
                              </span>
                            </p>
                          )}

                          {((featuredRoom.genres &&
                            featuredRoom.genres.length > 0) ||
                            featuredRoom.tags.length > 0) && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {(featuredRoom.genres &&
                              featuredRoom.genres.length > 0
                                ? featuredRoom.genres
                                : featuredRoom.tags
                              )
                                .slice(0, 5)
                                .map((label, i) => (
                                  <span
                                    key={i}
                                    className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-sm border border-border bg-background text-muted-foreground"
                                  >
                                    {label}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">
                            Listen first · raise a hand to speak
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground group-hover:translate-x-0.5 transition-transform">
                            <span>Enter room</span>
                            <ArrowRight className="size-4" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </section>
                )}

                {/* Contact-sheet grid */}
                {gridRooms.length > 0 && (
                  <section aria-label="Live rooms">
                    {featuredRoom && (
                      <div className="flex items-baseline justify-between mb-4 pb-2 border-b border-border">
                        <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                          More live rooms
                        </h2>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {gridRooms.length}{" "}
                          {gridRooms.length === 1 ? "ROOM" : "ROOMS"}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                      {gridRooms.map((room, index) => (
                        <RoomCard
                          key={room.id}
                          room={room}
                          index={index}
                          onJoin={() => handleRoomClick(room)}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>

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
                <div className="flex items-center gap-3.5 mb-1">
                  <div className="flex aspect-[16/10] w-16 items-center justify-center rounded-sm bg-muted overflow-hidden border border-border shrink-0">
                    {selectedRoomToJoin?.image_url ? (
                      <img
                        src={selectedRoomToJoin.image_url}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <Film className="size-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-1 text-destructive font-medium">
                        <span className="size-1.5 rounded-full bg-destructive" />
                        LIVE
                      </span>
                      <span>·</span>
                      <span>
                        {selectedRoomToJoin?.participant_count} IN ROOM
                      </span>
                    </div>
                    <AlertDialogTitle className="mt-1 truncate">
                      {selectedRoomToJoin?.title}
                    </AlertDialogTitle>
                  </div>
                </div>
                <AlertDialogDescription>
                  {selectedRoomToJoin?.is_locked
                    ? "This room is locked. The host has to unlock it before anyone can join."
                    : switchingRooms
                      ? `Leave “${activeRoom?.title ?? "your current room"}” and join this room instead?`
                      : "You will enter as a listener with your microphone muted. Raise a hand whenever you want to speak."}
                </AlertDialogDescription>
              </AlertDialogHeader>

              {selectedRoomToJoin && selectedRoomToJoin.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRoomToJoin.tags.map((tag, i) => (
                    <Badge key={i} variant="secondary" className="text-[11px] font-mono">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              {selectedRoomToJoin?.is_locked && (
                <div className="flex items-center gap-2 rounded-sm border border-hand/30 bg-hand/10 px-3 py-2 text-xs text-hand">
                  <Lock className="size-3.5 shrink-0" />
                  <span>
                    The host locked this room. Try again after they unlock it.
                  </span>
                </div>
              )}

              {switchingRooms && !selectedRoomToJoin?.is_locked && (
                <div
                  className={`flex items-center gap-2 rounded-sm border px-3 py-2 text-xs ${
                    isLastInCurrentRoom
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-border bg-muted text-muted-foreground"
                  }`}
                >
                  <DoorOpen className="size-3.5 shrink-0" />
                  <span>
                    {isLastInCurrentRoom
                      ? `You're the last person in “${activeRoom?.title}”. Switching rooms will close it and clear its chat history.`
                      : `You'll leave “${activeRoom?.title}” first.`}
                  </span>
                </div>
              )}

              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmJoinRoom}
                  disabled={!!selectedRoomToJoin?.is_locked}
                  className={
                    selectedRoomToJoin?.is_locked
                      ? "pointer-events-none opacity-50"
                      : isLastInCurrentRoom
                        ? "bg-destructive hover:bg-destructive/90"
                        : undefined
                  }
                >
                  {selectedRoomToJoin?.is_locked
                    ? "Room Locked"
                    : isLastInCurrentRoom
                      ? "Close & Switch"
                      : switchingRooms
                        ? "Leave & Join"
                        : "Enter Room"}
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
