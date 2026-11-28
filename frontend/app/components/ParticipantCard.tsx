import { Mic, MicOff, Hand, Crown, MoreHorizontal } from "lucide-react";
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
  variant?: "stage" | "audience";
  isMaster: boolean;
  isCurrentUser: boolean;
  currentUserMuted: boolean;
  activeSpeakers: Set<string>;
  onToggleSpeaking: () => void;
  onMakeMaster?: () => void;
}

export function ParticipantCard({
  participant,
  variant = "audience",
  isMaster,
  isCurrentUser,
  currentUserMuted,
  activeSpeakers,
  onToggleSpeaking,
  onMakeMaster,
}: ParticipantCardProps) {
  const isMasterParticipant = participant.role === "master";
  const isTalking = isCurrentUser
    ? !currentUserMuted
    : activeSpeakers.has(participant.user_id);
  const handRaised = participant.hand_raised && !participant.is_speaking;

  if (variant === "stage") {
    return (
      <div
        className={`relative flex items-center gap-3.5 p-3.5 rounded-md border transition-colors ${
          isTalking
            ? "bg-speaking/[0.04] border-speaking/50"
            : "bg-card border-border"
        }`}
      >
        <div className="relative shrink-0">
          <div
            className={`size-11 rounded-full bg-muted flex items-center justify-center overflow-hidden border border-border transition-shadow ${
              isTalking
                ? "ring-2 ring-speaking ring-offset-2 ring-offset-card border-speaking/40"
                : ""
            }`}
          >
            {participant.avatar_url ? (
              <img
                src={participant.avatar_url}
                alt=""
                className="size-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-foreground text-sm font-medium">
                {participant.display_name?.charAt(0)?.toUpperCase() || "?"}
              </span>
            )}
          </div>

          {isMasterParticipant && (
            <div
              title="Room Master"
              className="absolute -bottom-0.5 -right-0.5 size-5 bg-primary rounded-full flex items-center justify-center border-2 border-card"
            >
              <Crown className="size-2.5 text-primary-foreground" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-foreground truncate">
              {participant.display_name}
              {isCurrentUser && (
                <span className="text-muted-foreground font-normal"> (You)</span>
              )}
            </p>
          </div>
          <div className="mt-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
            <span
              className={
                isTalking
                  ? "text-speaking font-medium"
                  : isMasterParticipant
                    ? "text-foreground"
                    : "text-muted-foreground"
              }
            >
              {isMasterParticipant
                ? isTalking
                  ? "MASTER · SPEAKING"
                  : "MASTER"
                : isTalking
                  ? "SPEAKING"
                  : "ON MIC"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`inline-flex items-center justify-center size-7 rounded-sm ${
              isTalking
                ? "bg-speaking/12 text-speaking"
                : "text-muted-foreground"
            }`}
            aria-label={isTalking ? "Speaking" : "Microphone ready"}
          >
            <Mic className="size-3.5" />
          </span>

          {isMaster && !isMasterParticipant && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label={`Manage ${participant.display_name}`}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={onToggleSpeaking}>
                  <MicOff className="size-4" />
                  <span>Revoke Mic</span>
                </DropdownMenuItem>
                {onMakeMaster && (
                  <DropdownMenuItem onClick={onMakeMaster}>
                    <Crown className="size-4" />
                    <span>Make Master</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    );
  }

  // Audience (Listeners & Raised Hands)
  return (
    <div
      className={`relative flex flex-col justify-between p-3 rounded-md border transition-colors ${
        handRaised
          ? "bg-hand/[0.04] border-hand/45"
          : "bg-card border-border"
      }`}
    >
      {isMaster && !isMasterParticipant && (
        <div className="absolute top-2 right-2 z-10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label={`Manage ${participant.display_name}`}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={onToggleSpeaking}>
                <Mic className="size-4" />
                <span>Give Mic</span>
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

      <div className="flex items-center gap-2.5 pr-6">
        <div className="relative shrink-0">
          <div className="size-9 rounded-full bg-muted flex items-center justify-center overflow-hidden border border-border">
            {participant.avatar_url ? (
              <img
                src={participant.avatar_url}
                alt=""
                className="size-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-foreground text-xs font-medium">
                {participant.display_name?.charAt(0)?.toUpperCase() || "?"}
              </span>
            )}
          </div>
          {handRaised && (
            <div
              title="Hand raised"
              className="absolute -top-1 -right-1 size-4 bg-hand rounded-full flex items-center justify-center border border-card"
            >
              <Hand className="size-2.5 text-white" />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground truncate">
            {participant.display_name}
            {isCurrentUser && (
              <span className="text-muted-foreground font-normal"> (You)</span>
            )}
          </p>
          <p
            className={`font-mono text-[10px] uppercase tracking-wider mt-0.5 ${
              handRaised ? "text-hand font-medium" : "text-muted-foreground"
            }`}
          >
            {handRaised ? "WANTS MIC" : "LISTENING"}
          </p>
        </div>
      </div>

      {isMaster && handRaised && !isMasterParticipant && (
        <button
          type="button"
          onClick={onToggleSpeaking}
          className="mt-2.5 w-full h-7 rounded-sm border border-hand/40 bg-card text-[11px] font-medium text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors cursor-pointer"
        >
          Pass mic
        </button>
      )}
    </div>
  );
}
