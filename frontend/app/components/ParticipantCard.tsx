"use client";

import { motion } from "motion/react";
import { Mic, MicOff, Hand, Crown, Megaphone } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Participant } from "../lib/api";

interface ParticipantCardProps {
  participant: Participant;
  index: number;
  isMaster: boolean;
  isCurrentUser: boolean;
  currentUserMuted: boolean;
  remoteMuted: Set<string>;
  onToggleSpeaking: () => void;
  onMakeMaster?: () => void;
}

export function ParticipantCard({
  participant,
  index,
  isMaster,
  isCurrentUser,
  currentUserMuted,
  remoteMuted,
  onToggleSpeaking,
  onMakeMaster,
}: ParticipantCardProps) {
  const isMasterParticipant = participant.role === "master";
  const isTalking = isCurrentUser
    ? !currentUserMuted
    : remoteMuted.has(participant.user_id);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.05 }}
      className="relative group"
    >
      <div
        className={`relative p-2 md:p-3 rounded-lg border transition-all ${
          isTalking
            ? "bg-accent/10 border-accent/40"
            : "bg-card border-border"
        }`}
      >
        {isTalking && (
          <div className="absolute -inset-[1px] rounded-lg border-2 border-accent animate-pulse" />
        )}

        {isMaster && !isMasterParticipant && (
          <div className="absolute top-1 right-1 z-30">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 [&_svg]:size-3.5"
                >
                  <Megaphone className="text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={onToggleSpeaking}>
                  {participant.is_speaking ? (
                    <MicOff className="size-4" />
                  ) : (
                    <Mic className="size-4" />
                  )}
                  <span>
                    {participant.is_speaking
                      ? "Revoke Mic"
                      : "Allow to Speak"}
                  </span>
                </DropdownMenuItem>
                {onMakeMaster && (
                  <DropdownMenuItem onClick={onMakeMaster}>
                    <Crown className="size-4" />
                    <span>Make Master</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        <div className="flex flex-col items-center gap-1.5 md:gap-2">
          <div className="relative">
            <div
              className={`w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center overflow-hidden transition-all ${
                isTalking
                  ? "ring-2 ring-accent ring-offset-2 ring-offset-background"
                  : ""
              }`}
            >
              {participant.avatar_url ? (
                <img
                  src={participant.avatar_url}
                  alt=""
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-accent-foreground text-xs md:text-sm">
                  {participant.display_name?.charAt(0)?.toUpperCase() || "?"}
                </span>
              )}
            </div>

            {isMasterParticipant && (
              <div className="absolute -top-0.5 -right-0.5 w-4 h-4 md:w-5 md:h-5 bg-accent rounded-full flex items-center justify-center border-2 border-background">
                <Crown className="w-2 h-2 md:w-2.5 md:h-2.5 text-accent-foreground" />
              </div>
            )}

            {participant.hand_raised && !participant.is_speaking && (
              <div className="absolute -top-0.5 -right-0.5 w-5 h-5 md:w-6 md:h-6 bg-yellow-500 rounded-full flex items-center justify-center border-2 border-background">
                <Hand className="w-2.5 h-2.5 md:w-3 md:h-3 text-zinc-900" />
              </div>
            )}
          </div>

          <div className="text-center w-full">
            <p className="text-foreground text-[10px] md:text-xs truncate">
              {participant.display_name}
            </p>
            <p className="text-muted-foreground text-[10px] mt-0.5">
              {isMasterParticipant
                ? "Master"
                : participant.is_speaking
                  ? "Speaking"
                  : participant.hand_raised
                    ? "Wants to speak"
                    : "Waiting"}
            </p>
          </div>

          <div className="flex items-center justify-center">
            {isMasterParticipant ? (
              <Mic className="w-3 h-3 text-accent" />
            ) : participant.is_muted ? (
              <MicOff className="w-3 h-3 text-muted-foreground" />
            ) : participant.is_speaking ? (
              <Mic className="w-3 h-3 text-accent" />
            ) : (
              <Mic className="w-3 h-3 text-muted-foreground" />
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
