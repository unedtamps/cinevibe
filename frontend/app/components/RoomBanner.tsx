import { useState } from "react";
import { ArrowRight, DoorOpen, X } from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useRoomPresence } from "../lib/room-presence";
import { api } from "../lib/api";
import { leavePersistentRoom } from "../lib/livekit";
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

export function RoomBanner() {
  const { activeRoom, leaveRoom } = useRoomPresence();
  const [confirmLastLeave, setConfirmLastLeave] = useState(false);
  const [checking, setChecking] = useState(false);

  if (!activeRoom) return null;

  const performLeave = async () => {
    const leftTitle = activeRoom.title;
    setConfirmLastLeave(false);
    try {
      await api.leaveRoom(activeRoom.roomId);
    } catch {
      // Ignore leave errors when dismissing banner
    }
    leavePersistentRoom();
    leaveRoom();
    toast("You left the room", {
      description: leftTitle,
      duration: 3500,
    });
  };

  const handleLeaveClick = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const { room } = await api.getRoom(activeRoom.roomId);
      if (room.is_live && room.participant_count <= 1) {
        setConfirmLastLeave(true);
        return;
      }
    } catch {
      // If room lookup fails, proceed to leave cleanly
    } finally {
      setChecking(false);
    }
    await performLeave();
  };

  return (
    <>
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/15 bg-slate-surface text-slate-foreground">
        <div className="flex items-center justify-between gap-4 px-4 md:px-6 py-2.5 max-w-screen-2xl mx-auto">
          <div className="flex items-center gap-3 min-w-0">
            {activeRoom.imageUrl && (
              <div className="w-8 h-11 rounded-[2px] overflow-hidden shrink-0 bg-white/10 border border-white/15">
                <img
                  src={activeRoom.imageUrl}
                  alt=""
                  className="size-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#b8bec6]">
                <span className="inline-flex items-center gap-1.5 text-[#e05252]">
                  <span className="size-1.5 rounded-full bg-[#e05252]" />
                  ON AIR
                </span>
                <span className="hidden sm:inline">· CONNECTED</span>
              </div>
              <p className="text-sm font-medium text-slate-foreground truncate mt-0.5">
                {activeRoom.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/room?id=${activeRoom.roomId}`}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-white text-[#111214] text-xs font-medium hover:bg-white/90 transition-colors"
            >
              <span>Return to room</span>
              <ArrowRight className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLeaveClick}
              disabled={checking}
              title="Leave room"
              aria-label="Leave room"
              className="inline-flex items-center justify-center size-8 rounded-md border border-white/20 text-[#b8bec6] hover:text-white hover:border-white/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <AlertDialog open={confirmLastLeave} onOpenChange={setConfirmLastLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="flex size-9 items-center justify-center rounded-sm bg-destructive/10 border border-destructive/20">
                <DoorOpen className="size-4 text-destructive" />
              </div>
              <AlertDialogTitle>Leave and Close Room?</AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              You&apos;re the last person in &ldquo;{activeRoom.title}&rdquo;.
              Leaving will close the room permanently and clear its chat
              history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={performLeave}
              className="bg-destructive hover:bg-destructive/90"
            >
              Leave &amp; Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
