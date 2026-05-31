"use client";

import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft, Mic, MicOff, Hand, Users,
  Lock, Unlock, DoorOpen, Crown,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ParticipantCard } from "./ParticipantCard";
import { api, Room, Participant, tmdbPoster } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useRoomPresence } from "../lib/room-presence";
import { useLiveKit, setKeepAlive } from "../lib/livekit";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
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

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8999";
const WS_BASE = API_URL.replace(/^http/, "ws");

type ConfirmType =
  | "take_all_mics"
  | "close_room"
  | "make_master"
  | "give_mic"
  | null;

export function RoomScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, token } = useAuth();
  const { enterRoom, leaveRoom: leavePresence } = useRoomPresence();

  const roomId = searchParams.get("id") || "";
  const isMasterParam = searchParams.get("is_master") === "true";

  const [room, setRoom] = useState<Room | null>(null);
  const [isMaster, setIsMaster] = useState(isMasterParam);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [hasHandRaised, setHasHandRaised] = useState(false);
  const [isRoomLocked, setIsRoomLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [liveKitToken, setLiveKitToken] = useState<string | null>(null);
  const [micGranted, setMicGranted] = useState(false);

  const [confirmType, setConfirmType] = useState<ConfirmType>(null);
  const [confirmTargetId, setConfirmTargetId] = useState<string | null>(null);

  const { isMuted, toggleMute, forceMute, activeSpeakers } = useLiveKit(
    roomId,
    liveKitToken
  );

  const wsRef = useRef<WebSocket | null>(null);
  const initializedRef = useRef(false);

  const handleWSMessage = (msg: Record<string, unknown>) => {
    switch (msg.type) {
      case "room_state":
        if (msg.state) {
          setParticipants(
            (msg.state as { participants?: Participant[] }).participants || []
          );
          const me = (
            msg.state as { participants?: Participant[] }
          ).participants?.find((p: Participant) => p.user_id === user?.id);
          if (me) {
            setMicGranted(me.is_speaking);
          }
        }
        break;
      case "participant_joined":
        setParticipants((prev) => {
          if (
            prev.find(
              (p) =>
                p.user_id ===
                (msg.participant as Participant | undefined)?.user_id
            )
          )
            return prev;
          return [...prev, msg.participant as Participant];
        });
        break;
      case "participant_left":
        setParticipants((prev) =>
          prev.filter((p) => p.user_id !== (msg.user_id as string))
        );
        break;
      case "hand_raised":
        setParticipants((prev) =>
          prev.map((p) =>
            p.user_id === (msg.user_id as string)
              ? { ...p, hand_raised: true }
              : p
          )
        );
        break;
      case "hand_lowered":
        setParticipants((prev) =>
          prev.map((p) =>
            p.user_id === (msg.user_id as string)
              ? { ...p, hand_raised: false }
              : p
          )
        );
        break;
      case "mic_granted":
        setParticipants((prev) =>
          prev.map((p) =>
            p.user_id === (msg.user_id as string)
              ? {
                  ...p,
                  is_muted: false,
                  is_speaking: true,
                  hand_raised: false,
                }
              : p
          )
        );
        if ((msg.user_id as string) === user?.id) {
          setMicGranted(true);
        }
        break;
      case "mic_revoked":
        setParticipants((prev) =>
          prev.map((p) =>
            p.user_id === (msg.user_id as string)
              ? { ...p, is_muted: true, is_speaking: false }
              : p
          )
        );
        if ((msg.user_id as string) === user?.id) {
          setMicGranted(false);
          forceMute();
        }
        break;
      case "role_changed":
        setParticipants((prev) =>
          prev.map((p) =>
            p.user_id === (msg.user_id as string)
              ? { ...p, role: msg.new_role as string }
              : p
          )
        );
        if ((msg.user_id as string) === user?.id) {
          setIsMaster((msg.new_role as string) === "master");
        }
        break;
      case "room_closed":
        router.push("/dashboard");
        break;
      case "pong":
        break;
    }
  };

  const connectWebSocket = () => {
    const ws = new WebSocket(
      `${WS_BASE}/ws/room/${roomId}?token=${encodeURIComponent(token || "")}`
    );

    ws.onopen = () => {
      setLoading(false);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as Record<string, unknown>;
        handleWSMessage(msg);
      } catch {}
    };

    ws.onclose = () => {
      if (!loading) {
        setError("Connection lost. Please rejoin.");
      }
    };

    ws.onerror = () => {
      setError("Connection error");
    };

    wsRef.current = ws;
  };

  const initRoom = async () => {
    try {
      setLoading(true);
      const joinData = await api.joinRoom(roomId);
      setLiveKitToken(joinData.livekit_token);
      const roomData = await api.getRoom(roomId);
      setRoom(roomData.room);
      enterRoom({
        roomId: roomData.room.id,
        title: roomData.room.title,
        imageUrl: roomData.room.image_url,
      });
      setIsRoomLocked(roomData.room.is_locked);
      if (!isMasterParam) {
        setIsMaster(roomData.room.creator_id === user?.id);
      }
      connectWebSocket();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to join room";
      setError(message);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!roomId || !token || initializedRef.current) return;
    initializedRef.current = true;
    initRoom();
    return () => {
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, token]);

  const sendWS = (type: string, payload?: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    }
  };

  const toggleSpeaking = (userId: string, skipConfirm = false) => {
    const participant = participants.find((p) => p.user_id === userId);
    if (!participant) return;

    if (!participant.is_speaking && !skipConfirm) {
      setConfirmTargetId(userId);
      setConfirmType("give_mic");
      return;
    }

    if (participant.is_speaking) {
      sendWS("take_mic", { target_id: userId });
    }
  };

  const confirmGiveMic = () => {
    if (confirmTargetId) {
      sendWS("give_mic", { target_id: confirmTargetId });
    }
    setConfirmType(null);
    setConfirmTargetId(null);
  };

  const takeAllMics = () => {
    participants
      .filter((p) => p.is_speaking && !(p.role === "master"))
      .forEach((p) => sendWS("take_mic", { target_id: p.user_id }));
    setConfirmType(null);
  };

  const handleMakeMasterClick = (userId: string) => {
    setConfirmTargetId(userId);
    setConfirmType("make_master");
  };

  const confirmMakeMaster = () => {
    if (confirmTargetId) {
      sendWS("make_master", { target_id: confirmTargetId });
    }
    setConfirmType(null);
    setConfirmTargetId(null);
  };

  const handleCloseRoom = async () => {
    try {
      await api.closeRoom(roomId);
    } catch {}
    leavePresence();
    router.push("/dashboard");
  };

  const handleGoBack = () => {
    setKeepAlive(true);
    router.push("/dashboard");
  };

  const handleLeave = async () => {
    try {
      await api.leaveRoom(roomId);
    } catch {}
    wsRef.current?.close();
    leavePresence();
    router.push("/dashboard");
  };

  const toggleMyMic = () => {
    if (isMaster || micGranted) {
      toggleMute();
    }
  };

  const toggleMyHandRaise = () => {
    if (hasHandRaised) {
      sendWS("hand_lower");
      setHasHandRaised(false);
    } else {
      sendWS("hand_raise");
      setHasHandRaised(true);
    }
  };

  const toggleRoomLock = async () => {
    const newLock = !isRoomLocked;
    try {
      await api.setRoomLock(roomId, newLock);
      setIsRoomLocked(newLock);
    } catch {}
  };

  const confirmTarget = participants.find(
    (p) => p.user_id === confirmTargetId
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-background">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !room) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background gap-4">
        <p className="text-destructive">{error}</p>
        <Link
          href="/dashboard"
          className="px-4 py-2 rounded-lg bg-accent/20 text-accent hover:bg-accent/30 transition-all text-sm"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (!room) return null;

  return (
    <div className="relative w-full h-full bg-background overflow-hidden">
      {room.image_url && (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-[0.12]"
          style={{ backgroundImage: `url(${room.image_url})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-br from-secondary/30 via-background/60 to-primary/30" />
      <div className="absolute bottom-0 left-0 right-0 h-2/3 bg-gradient-to-t from-background via-background/80 to-transparent" />

      <div className="relative z-20 bg-background/60 backdrop-blur-xl border-b border-border">
        <div className="flex items-center justify-between px-4 md:px-6 lg:px-8 pt-4 md:pt-6 pb-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleGoBack}
              className="text-muted-foreground hover:text-accent"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-sm md:text-base text-foreground font-[family-name:var(--font-playfair)]">
                {room.title}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span className="text-xs text-muted-foreground">Live</span>
                </div>
                <span className="text-muted-foreground">·</span>
                <div className="flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">
                    {participants.length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {isMaster && (
            <div className="flex items-center gap-2">
              <Button
                variant={isRoomLocked ? "secondary" : "outline"}
                size="icon"
                onClick={toggleRoomLock}
                className={
                  isRoomLocked
                    ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/40 hover:bg-yellow-500/30"
                    : "hover:bg-yellow-500/10 hover:text-yellow-400 hover:border-yellow-500/30"
                }
                title={isRoomLocked ? "Room Locked" : "Lock Room"}
              >
                {isRoomLocked ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
              </Button>
              <Button
                variant="destructive"
                size="icon"
                onClick={() => setConfirmType("close_room")}
                title="Close Room"
              >
                <DoorOpen className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 px-4 md:px-6 lg:px-8 pb-3">
          {room.tags.map((tag, i) => (
            <Badge key={i} variant="secondary" className="text-[10px] md:text-xs">
              {tag}
            </Badge>
          ))}
        </div>

        {room.movies && room.movies.length > 0 && (
          <div className="px-4 md:px-6 lg:px-8 pb-3 flex items-center gap-2 flex-wrap">
            {room.movies.map((movie, i) => (
              <div
                key={i}
                className="flex items-center gap-1.5 rounded-lg bg-muted/50 border border-border p-1.5 pr-3"
              >
                <div className="w-8 h-[45px] rounded overflow-hidden flex-shrink-0 bg-muted">
                  {movie.poster_path ? (
                    <img
                      src={tmdbPoster(movie.poster_path, "w92")}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-muted" />
                  )}
                </div>
                <span className="text-[11px] text-foreground truncate max-w-[140px]">
                  {movie.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10 h-[calc(100%-200px)] md:h-[calc(100%-220px)] overflow-y-auto px-4 md:px-6 lg:px-8 py-3 md:py-4">
        {!isMaster && (
          <div className="mb-3 md:mb-4 p-2.5 rounded-lg bg-muted/50 border border-border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Mic className="w-3.5 h-3.5 text-accent" />
              <span>Room master controls mics</span>
            </div>
          </div>
        )}

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2 md:mb-3">
            <h2 className="text-xs text-muted-foreground tracking-wider">
              {isMaster ? "MANAGE" : "PARTICIPANTS"}
            </h2>
            {isMaster && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmType("take_all_mics")}
              >
                <MicOff className="w-3 h-3" />
                <span>Take All Mics</span>
              </Button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-2 md:gap-3">
            {participants.map((participant, index) => (
              <ParticipantCard
                key={participant.user_id}
                participant={participant}
                index={index}
                isMaster={isMaster}
                isCurrentUser={participant.user_id === user?.id}
                currentUserMuted={isMuted}
                remoteMuted={activeSpeakers}
                onToggleSpeaking={() => toggleSpeaking(participant.user_id)}
                onMakeMaster={() => handleMakeMasterClick(participant.user_id)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-20 bg-background/80 backdrop-blur-xl border-t border-border">
        <div className="px-4 md:px-6 lg:px-8 py-3 md:py-4">
          <div className="mb-3 p-2.5 rounded-lg bg-muted/50 border border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`relative w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-accent to-secondary flex items-center justify-center overflow-hidden ${
                    !isMuted && "ring-2 ring-accent ring-offset-2 ring-offset-background"
                  }`}
                >
                  {user?.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt=""
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-accent-foreground text-xs md:text-sm">
                      {user?.display_name?.charAt(0)?.toUpperCase() || "?"}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-foreground text-sm">
                    {user?.display_name || "You"} (You)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isMaster
                      ? "Room Master"
                      : isMuted
                        ? "Muted"
                        : "Speaking"}
                  </p>
                </div>
              </div>
              {hasHandRaised && !isMaster && (
                <div className="text-yellow-400">
                  <Hand className="w-4 h-4 md:w-5 md:h-5" />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <Button
              variant={isMuted ? "destructive" : "secondary"}
              size="icon"
              onClick={toggleMyMic}
              disabled={!isMaster && !micGranted}
              className={`rounded-full ${!isMaster && !micGranted ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              {isMuted ? (
                <MicOff className="w-4 h-4 md:w-5 md:h-5" />
              ) : (
                <Mic className="w-4 h-4 md:w-5 md:h-5" />
              )}
            </Button>

            {!isMaster && (
              <Button
                variant={hasHandRaised ? "secondary" : "outline"}
                size="icon"
                onClick={toggleMyHandRaise}
                className={`rounded-full ${
                  hasHandRaised
                    ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/40 hover:bg-yellow-500/30"
                    : "hover:bg-yellow-500/10 hover:text-yellow-400 hover:border-yellow-500/30"
                }`}
              >
                <Hand className="w-4 h-4 md:w-5 md:h-5" />
              </Button>
            )}

            <Button
              variant="destructive"
              onClick={handleLeave}
              className="rounded-full"
            >
              Leave
            </Button>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[140px] md:bottom-[150px] left-0 right-0 h-10 bg-gradient-to-t from-background to-transparent pointer-events-none z-10" />

      {isRoomLocked && (
        <div className="absolute top-16 md:top-20 right-4 md:right-8 z-30 bg-yellow-500/20 border border-yellow-500/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-yellow-400" />
          <span className="text-xs text-yellow-300">Locked</span>
        </div>
      )}

      <AlertDialog
        open={confirmType !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmType(null);
            setConfirmTargetId(null);
          }
        }}
      >
        <AlertDialogContent>
          {confirmType === "take_all_mics" && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-gradient-to-br from-destructive to-orange-500">
                    <MicOff className="size-5 text-white" />
                  </div>
                </div>
                <AlertDialogTitle>Mute Everyone?</AlertDialogTitle>
                <AlertDialogDescription>
                  Take the microphone from all speaking participants?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={takeAllMics}
                  className="bg-destructive hover:bg-destructive/90"
                >
                  Mute All
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "close_room" && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-gradient-to-br from-destructive to-orange-500">
                    <DoorOpen className="size-5 text-white" />
                  </div>
                </div>
                <AlertDialogTitle>Close Room?</AlertDialogTitle>
                <AlertDialogDescription>
                  End discussion for all {participants.length} participants?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleCloseRoom}
                  className="bg-destructive hover:bg-destructive/90"
                >
                  Close Room
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "make_master" && confirmTarget && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-yellow-500">
                    <Crown className="size-5 text-accent-foreground" />
                  </div>
                </div>
                <AlertDialogTitle>Make Room Master?</AlertDialogTitle>
                <AlertDialogDescription>
                  Transfer room ownership to{" "}
                  <span className="text-foreground font-medium">
                    {confirmTarget.display_name}
                  </span>
                  ? They will gain full control of the room.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmMakeMaster}
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  Make Master
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "give_mic" && confirmTarget && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-secondary">
                    <Mic className="size-5 text-accent-foreground" />
                  </div>
                </div>
                <AlertDialogTitle>Give Microphone?</AlertDialogTitle>
                <AlertDialogDescription>
                  Allow{" "}
                  <span className="text-foreground font-medium">
                    {confirmTarget.display_name}
                  </span>{" "}
                  to speak?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmGiveMic}
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  Give Mic
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
