import { Lock } from "lucide-react";
import { Room } from "../lib/api";
import { RoomPosterSlideshow } from "./RoomPosterSlideshow";

interface RoomCardProps {
  room: Room;
  index: number;
  onJoin: () => void;
}

export function RoomCard({ room, onJoin }: RoomCardProps) {
  const labels =
    room.genres && room.genres.length > 0 ? room.genres : room.tags;

  return (
    <button
      type="button"
      onClick={onJoin}
      className="group flex flex-col text-left rounded-md border border-border bg-card overflow-hidden transition-colors duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
    >
      {/* Unobstructed poster contact-sheet frame */}
      <div className="relative h-44 w-full bg-muted overflow-hidden border-b border-border">
        <RoomPosterSlideshow room={room} imgClassName="object-[center_20%]" />
      </div>

      {/* Archival metadata ledger */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-wider uppercase tabular-nums">
            <span className="inline-flex items-center gap-2">
              {room.is_live && (
                <span className="inline-flex items-center gap-1.5 text-destructive font-medium">
                  <span
                    className="size-1.5 rounded-full bg-destructive"
                    aria-hidden="true"
                  />
                  LIVE
                </span>
              )}
              {room.is_locked && (
                <span
                  title="Locked room"
                  className="inline-flex items-center gap-1 text-hand font-medium"
                >
                  <Lock className="size-3" />
                  LOCKED
                </span>
              )}
            </span>
            <span className="text-muted-foreground">
              {room.participant_count}{" "}
              {room.participant_count === 1 ? "PERSON" : "PEOPLE"}
            </span>
          </div>

          <h3 className="mt-2 text-[15px] font-semibold tracking-[-0.015em] text-foreground line-clamp-2 leading-snug">
            {room.title}
          </h3>
        </div>

        <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">
            {room.creator_name ? `Host · ${room.creator_name}` : "Film club room"}
          </span>
          {labels.length > 0 && (
            <span className="font-mono text-[10px] uppercase tracking-wide truncate shrink-0 max-w-[48%] text-right">
              {labels.slice(0, 2).join(" · ")}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
