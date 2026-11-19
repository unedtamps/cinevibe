import { motion } from "motion/react";
import { Film, Lock, Users } from "lucide-react";
import { Badge } from "./ui/badge";
import { Room } from "../lib/api";

interface RoomCardProps {
  room: Room;
  index: number;
  onJoin: () => void;
}

export function RoomCard({ room, index, onJoin }: RoomCardProps) {
  const hasPoster = !!room.image_url;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: "spring",
        bounce: 0,
        duration: 0.4,
        delay: Math.min(index, 8) * 0.04,
      }}
      whileTap={{ scale: 0.98 }}
      onClick={onJoin}
      className="group cursor-pointer rounded-xl border bg-card overflow-hidden transition-shadow duration-200 hover:shadow-[0_8px_32px_-8px_rgba(0,0,0,0.12)]"
    >
      <div className="relative h-24 sm:h-28 md:h-32 bg-muted">
        {hasPoster ? (
          <div
            className="absolute inset-0 bg-cover bg-center transition-transform duration-300 group-hover:scale-[1.02]"
            style={{ backgroundImage: `url(${room.image_url})` }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Film className="size-6 text-muted-foreground/60" />
          </div>
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <div className="flex items-center gap-1.5">
            {room.is_live && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm">
                <span className="size-1.5 rounded-full bg-destructive" />
                LIVE
              </span>
            )}
            {room.is_locked && (
              <span
                title="Locked room"
                className="inline-flex items-center rounded-full bg-white/85 p-1.5 text-foreground backdrop-blur-sm"
              >
                <Lock className="size-3" />
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm">
            <Users className="size-3 text-muted-foreground" />
            {room.participant_count}
          </span>
        </div>
      </div>

      <div className="p-3.5 md:p-4">
        <h3 className="text-sm font-medium text-foreground line-clamp-1">
          {room.title}
        </h3>
        <div className="mt-2 flex flex-wrap gap-1">
          {(room.genres && room.genres.length > 0
            ? room.genres
            : room.tags
          )
            .slice(0, 3)
            .map((label, i) => (
              <Badge key={i} variant="secondary" className="text-[10px]">
                {label}
              </Badge>
            ))}
        </div>
      </div>
    </motion.div>
  );
}
