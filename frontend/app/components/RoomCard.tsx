"use client";

import { motion } from "motion/react";
import { Users } from "lucide-react";
import { AudioWaveform } from "./AudioWaveform";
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
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 + index * 0.05, duration: 0.3 }}
      onClick={onJoin}
      className="relative group cursor-pointer"
    >
      <div className="relative h-40 sm:h-44 md:h-48 lg:h-52 rounded-xl overflow-hidden border border-border hover:border-accent/40 transition-all">
        {hasPoster && (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${room.image_url})` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-secondary/50 via-background/70 to-primary/50" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/30" />

        <div className="relative z-10 h-full flex flex-col justify-between p-3 md:p-4">
          <div className="flex items-start justify-between">
            {room.is_live && (
              <Badge
                variant="destructive"
                className="text-[10px] md:text-xs gap-1"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-white" />
                LIVE
              </Badge>
            )}
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-background/60 border border-border">
              <Users className="w-3 h-3 text-muted-foreground" />
              <span className="text-[10px] md:text-xs text-foreground">
                {room.participant_count}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 md:mb-2">
              <AudioWaveform isActive={room.is_live} />
            </div>
            <h3 className="text-xs md:text-sm text-foreground mb-1.5 group-hover:text-accent transition-colors line-clamp-1">
              {room.title}
            </h3>
            <div className="flex flex-wrap gap-1">
              {room.genres && room.genres.length > 0
                ? room.genres.slice(0, 3).map((genre, i) => (
                    <Badge
                      key={i}
                      variant="secondary"
                      className="text-[10px] md:text-xs"
                    >
                      {genre}
                    </Badge>
                  ))
                : room.tags.slice(0, 3).map((tag, i) => (
                    <Badge
                      key={i}
                      variant="secondary"
                      className="text-[10px] md:text-xs"
                    >
                      {tag}
                    </Badge>
                  ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
