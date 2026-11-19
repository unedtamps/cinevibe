import { ArrowRight, X } from "lucide-react";
import { Link } from "react-router";
import { Button } from "./ui/button";
import { useRoomPresence } from "../lib/room-presence";
import { api } from "../lib/api";
import { leavePersistentRoom } from "../lib/livekit";

export function RoomBanner() {
  const { activeRoom, leaveRoom } = useRoomPresence();

  if (!activeRoom) return null;

  const handleLeave = async () => {
    try {
      await api.leaveRoom(activeRoom.roomId);
    } catch {}
    leavePersistentRoom();
    leaveRoom();
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/60 bg-card/80 backdrop-blur-2xl">
      <div className="flex items-center justify-between px-4 py-2.5 max-w-screen-2xl mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeRoom.imageUrl && (
              <div className="w-8 h-[45px] rounded overflow-hidden flex-shrink-0 bg-muted">
                <img
                  src={activeRoom.imageUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-destructive/10 border border-destructive/20">
              <div className="w-1.5 h-1.5 rounded-full bg-destructive" />
              <span className="text-xs text-destructive font-medium">LIVE</span>
            </div>
            <div className="min-w-0">
              <p className="text-sm text-foreground truncate">
                {activeRoom.title}
              </p>
              <p className="text-[10px] text-muted-foreground">
                You&apos;re in this room
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Link to={`/room?id=${activeRoom.roomId}`}>
            <Button variant="accent" size="sm" className="gap-1.5">
              <ArrowRight className="size-3.5" />
              <span className="hidden sm:inline">Open</span>
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-destructive"
            onClick={handleLeave}
            title="Leave room"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
