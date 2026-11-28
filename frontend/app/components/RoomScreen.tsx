import { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowLeft,
  Mic,
  MicOff,
  Hand,
  Lock,
  Unlock,
  DoorOpen,
  Crown,
  MessageSquare,
  Send,
  X,
  AlertCircle,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { ParticipantCard } from "./ParticipantCard";
import { api, Room, Participant, ChatMessage, tmdbPoster } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { useRoomPresence } from "../lib/room-presence";
import { useLiveKit, setKeepAlive } from "../lib/livekit";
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

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8999";
const WS_BASE = API_URL.replace(/^http/, "ws");

type ConfirmType =
  | "take_all_mics"
  | "close_room"
  | "make_master"
  | "give_mic"
  | "leave_last"
  | null;

export function RoomScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  const [errorCode, setErrorCode] = useState("");
  const [liveKitToken, setLiveKitToken] = useState<string | null>(null);
  const [micGranted, setMicGranted] = useState(false);

  const [confirmType, setConfirmType] = useState<ConfirmType>(null);
  const [confirmTargetId, setConfirmTargetId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [unreadChat, setUnreadChat] = useState(0);
  const chatOpenRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement>(null);

  const { isMuted, toggleMute, forceMute, activeSpeakers } = useLiveKit(
    roomId,
    liveKitToken
  );

  const wsRef = useRef<WebSocket | null>(null);
  const initializedRef = useRef(false);
  const participantsRef = useRef<Participant[]>([]);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  const handleWSMessage = (msg: Record<string, unknown>) => {
    switch (msg.type) {
      case "room_state":
        if (msg.state) {
          const nextParticipants =
            (msg.state as { participants?: Participant[] }).participants || [];
          participantsRef.current = nextParticipants;
          setParticipants(nextParticipants);
          const me = nextParticipants.find(
            (p: Participant) => p.user_id === user?.id
          );
          if (me) {
            setMicGranted(me.is_speaking);
          }
        }
        break;
      case "participant_joined":
        setParticipants((prev) => {
          const joined = msg.participant as Participant | undefined;
          if (!joined || prev.find((p) => p.user_id === joined.user_id))
            return prev;
          const next = [...prev, joined];
          participantsRef.current = next;
          return next;
        });
        break;
      case "participant_left": {
        const leftUserId = msg.user_id as string;
        const departing = participantsRef.current.find(
          (p) => p.user_id === leftUserId
        );
        participantsRef.current = participantsRef.current.filter(
          (p) => p.user_id !== leftUserId
        );
        setParticipants((prev) =>
          prev.filter((p) => p.user_id !== leftUserId)
        );
        // Host departure triggers its own dedicated `master_left` toast.
        if (
          departing &&
          departing.user_id !== user?.id &&
          departing.role !== "master"
        ) {
          toast(`${departing.display_name || "Someone"} left the room`, {
            duration: 3500,
          });
        }
        break;
      }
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
          setHasHandRaised(false);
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
      case "master_left":
        toast("The host left the room", {
          description: (msg.message as string) || "The room is still open.",
          duration: 5000,
        });
        break;
      case "room_closed": {
        const reason = (msg.reason as string) || "closed";
        const message = (msg.message as string) || "The room is now closed.";
        toast(
          reason === "master_left" ? "The host left the room" : "Room closed",
          {
            description:
              reason === "master_left" ? "The room is now closed." : message,
            duration: 6000,
          }
        );
        window.setTimeout(() => navigate("/dashboard"), 500);
        break;
      }
      case "chat": {
        const chat = (msg as { message?: ChatMessage }).message;
        if (chat) {
          setMessages((prev) => [...prev, chat]);
          if (!chatOpenRef.current) {
            setUnreadChat((prev) => prev + 1);
          }
        }
        break;
      }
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
      } catch {
        // Ignore malformed websocket frames
      }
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

      api
        .getChat(roomId)
        .then((data) => setMessages(data.messages ?? []))
        .catch(() => {});
    } catch (err: unknown) {
      const code = err instanceof Error ? err.message : "request_failed";
      setErrorCode(code);
      setError(joinErrorMessage(code));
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
    } catch {
      // Room may already be closed
    }
    leavePresence();
    navigate("/dashboard");
  };

  const handleGoBack = () => {
    setKeepAlive(true);
    navigate("/dashboard");
  };

  const handleLeaveClick = () => {
    if (participants.length <= 1) {
      setConfirmType("leave_last");
      return;
    }
    void handleLeave();
  };

  const handleLeave = async () => {
    const leftTitle = room?.title;
    setConfirmType(null);
    try {
      await api.leaveRoom(roomId);
    } catch {
      // Proceed with local teardown even if leave request fails
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
    }
    leavePresence();
    toast("You left the room", {
      description: leftTitle,
      duration: 3500,
    });
    navigate("/dashboard");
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
    } catch {
      // Keep current lock state on failure
    }
  };

  const toggleChat = () => {
    const next = !chatOpen;
    chatOpenRef.current = next;
    setChatOpen(next);
    if (next) {
      setUnreadChat(0);
    }
  };

  const sendChatMessage = () => {
    const content = chatInput.trim();
    if (!content) return;
    sendWS("chat_message", { content });
    setChatInput("");
  };

  useEffect(() => {
    const el = chatListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, chatOpen]);

  const { stageParticipants, audienceParticipants, raisedHandsCount, nonMasterSpeakers } =
    useMemo(() => {
      const stage: Participant[] = [];
      const audience: Participant[] = [];
      let hands = 0;
      let speakers = 0;

      for (const p of participants) {
        if (p.role === "master" || p.is_speaking) {
          stage.push(p);
          if (p.role !== "master" && p.is_speaking) speakers++;
        } else {
          audience.push(p);
          if (p.hand_raised) hands++;
        }
      }

      // Master first on stage
      stage.sort((a, b) => {
        if (a.role === "master" && b.role !== "master") return -1;
        if (b.role === "master" && a.role !== "master") return 1;
        return 0;
      });

      // Raised hands first in audience
      audience.sort((a, b) => {
        if (a.hand_raised && !b.hand_raised) return -1;
        if (b.hand_raised && !a.hand_raised) return 1;
        return 0;
      });

      return {
        stageParticipants: stage,
        audienceParticipants: audience,
        raisedHandsCount: hands,
        nonMasterSpeakers: speakers,
      };
    }, [participants]);

  const confirmTarget = participants.find(
    (p) => p.user_id === confirmTargetId
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 h-full bg-background">
        <div className="size-6 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          Connecting to room...
        </span>
      </div>
    );
  }

  if (error && !room) {
    const locked = errorCode === "room_locked";
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background px-6 text-center">
        <div className="max-w-sm w-full border border-border bg-card rounded-md p-8">
          <div
            className={`mx-auto flex size-11 items-center justify-center rounded-sm border ${
              locked
                ? "border-hand/30 bg-hand/10 text-hand"
                : "border-border bg-muted text-muted-foreground"
            }`}
          >
            {locked ? (
              <Lock className="size-5" />
            ) : (
              <AlertCircle className="size-5" />
            )}
          </div>
          <h1 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-foreground">
            {locked ? "This room is locked" : "Can't join this room"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {error}
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center justify-center w-full h-10 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-medium"
          >
            Back to Rooms
          </Link>
        </div>
      </div>
    );
  }

  if (!room) return null;

  const canSpeak = isMaster || micGranted;
  const selfStatus = isMaster
    ? isMuted
      ? "MASTER · MUTED"
      : "MASTER · SPEAKING"
    : !isMuted
      ? "SPEAKING"
      : micGranted
        ? "MIC READY"
        : hasHandRaised
          ? "HAND RAISED"
          : "LISTENING";

  return (
    <div className="flex flex-col h-full w-full bg-background overflow-hidden">
      {/* Top Programme Header */}
      <header className="shrink-0 z-20 border-b border-border bg-card">
        <div className="flex items-center justify-between gap-4 px-4 md:px-6 lg:px-8 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleGoBack}
              title="Back to Rooms (stay connected)"
              aria-label="Back to Rooms"
              className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
            >
              <ArrowLeft className="size-4" />
            </Button>

            <div className="min-w-0">
              <h1 className="text-base md:text-lg font-semibold tracking-[-0.02em] text-foreground truncate">
                {room.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-destructive font-medium">
                  <span className="size-1.5 rounded-full bg-destructive" />
                  LIVE
                </span>
                <span>·</span>
                <span>
                  {participants.length}{" "}
                  {participants.length === 1 ? "PERSON" : "PEOPLE"}
                </span>
                {isRoomLocked && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-hand font-medium">
                      <Lock className="size-3" />
                      LOCKED
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {isMaster && (
            <div className="flex items-center gap-2 shrink-0">
              {nonMasterSpeakers > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmType("take_all_mics")}
                  className="hidden sm:inline-flex text-xs cursor-pointer"
                >
                  <MicOff className="size-3.5" />
                  <span>Take all mics</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={toggleRoomLock}
                className={`cursor-pointer ${
                  isRoomLocked
                    ? "border-hand/50 bg-hand/10 text-hand hover:bg-hand/15"
                    : ""
                }`}
                title={isRoomLocked ? "Unlock room" : "Lock room"}
              >
                {isRoomLocked ? (
                  <Lock className="size-3.5" />
                ) : (
                  <Unlock className="size-3.5" />
                )}
                <span className="hidden md:inline">
                  {isRoomLocked ? "Locked" : "Lock"}
                </span>
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmType("close_room")}
                title="Close room for everyone"
                className="cursor-pointer"
              >
                <DoorOpen className="size-3.5" />
                <span className="hidden sm:inline">Close</span>
              </Button>
            </div>
          )}
        </div>

        {/* Inline film & tag strip */}
        {((room.movies && room.movies.length > 0) || room.tags.length > 0) && (
          <div className="flex items-center gap-3 overflow-x-auto px-4 md:px-6 lg:px-8 py-2 border-t border-border bg-background/70">
            {room.movies &&
              room.movies.map((movie, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 shrink-0 pr-3 border-r border-border last:border-r-0"
                >
                  <div className="w-5 h-7 rounded-[2px] overflow-hidden shrink-0 bg-muted border border-border">
                    {movie.poster_path && (
                      <img
                        src={tmdbPoster(movie.poster_path, "w92")}
                        alt=""
                        className="size-full object-cover"
                      />
                    )}
                  </div>
                  <span className="text-xs font-medium text-foreground whitespace-nowrap">
                    {movie.title}
                  </span>
                </div>
              ))}

            {room.tags.length > 0 && (
              <div className="flex items-center gap-2 shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {room.tags.map((tag, i) => (
                  <span key={i} className="whitespace-nowrap">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Split: Stage/Audience + Side-by-Side Chat Rail */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <main
          id="main-content"
          className="flex-1 overflow-y-auto px-4 md:px-6 lg:px-8 py-6"
        >
          <div className="max-w-5xl mx-auto space-y-8">
            {!isMaster && (
              <p className="text-xs text-muted-foreground border-b border-border pb-3">
                The room master passes microphones. Listen in and raise a hand
                when you want to speak.
              </p>
            )}

            {/* Tier 1: On the Mic (Stage) */}
            <section aria-labelledby="stage-heading">
              <div className="flex items-baseline justify-between mb-3.5">
                <h2
                  id="stage-heading"
                  className="text-sm font-semibold tracking-[-0.01em] text-foreground"
                >
                  On the mic
                </h2>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {String(stageParticipants.length).padStart(2, "0")}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stageParticipants.map((participant, index) => (
                  <ParticipantCard
                    key={participant.user_id}
                    participant={participant}
                    index={index}
                    variant="stage"
                    isMaster={isMaster}
                    isCurrentUser={participant.user_id === user?.id}
                    currentUserMuted={isMuted}
                    activeSpeakers={activeSpeakers}
                    onToggleSpeaking={() => toggleSpeaking(participant.user_id)}
                    onMakeMaster={() =>
                      handleMakeMasterClick(participant.user_id)
                    }
                  />
                ))}
              </div>
            </section>

            {/* Tier 2: Listening (Audience & Raised Hands) */}
            <section aria-labelledby="audience-heading">
              <div className="flex items-baseline justify-between mb-3.5 pt-2 border-t border-border">
                <div className="flex items-baseline gap-3">
                  <h2
                    id="audience-heading"
                    className="text-sm font-semibold tracking-[-0.01em] text-foreground"
                  >
                    Listening
                  </h2>
                  {raisedHandsCount > 0 && (
                    <span className="font-mono text-[11px] text-hand font-medium tabular-nums">
                      {raisedHandsCount}{" "}
                      {raisedHandsCount === 1 ? "HAND RAISED" : "HANDS RAISED"}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {String(audienceParticipants.length).padStart(2, "0")}
                </span>
              </div>

              {audienceParticipants.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  Everyone currently in the room is on the mic.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {audienceParticipants.map((participant, index) => (
                    <ParticipantCard
                      key={participant.user_id}
                      participant={participant}
                      index={index}
                      variant="audience"
                      isMaster={isMaster}
                      isCurrentUser={participant.user_id === user?.id}
                      currentUserMuted={isMuted}
                      activeSpeakers={activeSpeakers}
                      onToggleSpeaking={() =>
                        toggleSpeaking(participant.user_id)
                      }
                      onMakeMaster={() =>
                        handleMakeMasterClick(participant.user_id)
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>

        {/* Collapsible Chat Rail: side-by-side on lg+, slide-over on smaller screens */}
        {chatOpen && (
          <aside className="absolute inset-y-0 right-0 z-30 w-full sm:w-80 lg:static lg:w-80 lg:shrink-0 flex flex-col bg-card border-l border-border">
            <div className="flex items-center justify-between px-4 h-12 border-b border-border shrink-0">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-foreground">
                  Room Chat
                </h3>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {messages.length}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={toggleChat}
                aria-label="Close chat"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div
              ref={chatListRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
            >
              {messages.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center mt-8">
                  No notes yet. Drop a timestamp or film reference for the room.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.user_id === user?.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                    >
                      {!mine && (
                        <span className="text-[11px] font-medium text-muted-foreground mb-1 truncate max-w-[85%]">
                          {m.display_name || "Someone"}
                        </span>
                      )}
                      <div
                        className={`max-w-[85%] rounded-md px-3 py-2 ${
                          mine
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground border border-border"
                        }`}
                      >
                        <p className="text-sm whitespace-pre-wrap break-words leading-snug">
                          {m.content}
                        </p>
                        <p
                          className={`font-mono text-[10px] text-right mt-1 tabular-nums ${
                            mine
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground"
                          }`}
                        >
                          {formatChatTime(m.sent_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="flex gap-2 p-3 border-t border-border shrink-0 bg-card"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={500}
                placeholder="Write a note to the room..."
                className="flex-1 min-w-0 h-9 px-3 text-sm bg-background border border-input rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground transition-colors"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!chatInput.trim()}
                className="size-9 shrink-0 cursor-pointer"
                aria-label="Send message"
              >
                <Send className="size-4" />
              </Button>
            </form>
          </aside>
        )}
      </div>

      {/* Single-Row Slim Control Dock */}
      <footer className="shrink-0 z-20 border-t border-border bg-card">
        <div className="flex items-center justify-between gap-3 px-4 md:px-6 lg:px-8 h-16">
          {/* Left: Self status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`size-9 rounded-full bg-muted flex items-center justify-center overflow-hidden border border-border shrink-0 ${
                !isMuted
                  ? "ring-2 ring-speaking ring-offset-2 ring-offset-card border-speaking/40"
                  : ""
              }`}
            >
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt=""
                  className="size-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-foreground text-xs font-medium">
                  {user?.display_name?.charAt(0)?.toUpperCase() || "?"}
                </span>
              )}
            </div>
            <div className="hidden sm:block min-w-0">
              <p className="text-sm font-medium text-foreground truncate leading-tight">
                {user?.display_name || "You"}
              </p>
              <p
                className={`font-mono text-[10px] uppercase tracking-wider mt-0.5 ${
                  !isMuted
                    ? "text-speaking font-medium"
                    : hasHandRaised && !isMaster
                      ? "text-hand font-medium"
                      : "text-muted-foreground"
                }`}
              >
                {selfStatus}
              </p>
            </div>
          </div>

          {/* Center: Core audio & room controls */}
          <div className="flex items-center gap-2">
            <Button
              variant={isMuted ? "outline" : "default"}
              onClick={toggleMyMic}
              disabled={!canSpeak}
              className={`h-10 px-4 gap-2 cursor-pointer ${
                !isMuted
                  ? "bg-speaking text-white hover:bg-speaking/90 border-speaking"
                  : ""
              } ${!canSpeak ? "opacity-45 cursor-not-allowed" : ""}`}
            >
              {isMuted ? (
                <MicOff className="size-4" />
              ) : (
                <Mic className="size-4" />
              )}
              <span className="hidden sm:inline">
                {!canSpeak ? "Muted" : isMuted ? "Unmute" : "Mic on"}
              </span>
            </Button>

            {!isMaster && (
              <Button
                variant="outline"
                onClick={toggleMyHandRaise}
                className={`h-10 px-4 gap-2 cursor-pointer ${
                  hasHandRaised
                    ? "border-hand/50 bg-hand/10 text-hand hover:bg-hand/15"
                    : ""
                }`}
              >
                <Hand className="size-4" />
                <span className="hidden sm:inline">
                  {hasHandRaised ? "Lower hand" : "Raise hand"}
                </span>
              </Button>
            )}

            <Button
              variant={chatOpen ? "default" : "outline"}
              onClick={toggleChat}
              className="h-10 px-4 gap-2 relative cursor-pointer"
            >
              <MessageSquare className="size-4" />
              <span className="hidden sm:inline">Chat</span>
              {unreadChat > 0 && !chatOpen && (
                <span className="ml-0.5 min-w-4 h-4 px-1 rounded-sm bg-destructive text-white font-mono text-[10px] font-medium flex items-center justify-center tabular-nums">
                  {unreadChat > 9 ? "9+" : unreadChat}
                </span>
              )}
            </Button>
          </div>

          {/* Right: Leave */}
          <Button
            variant="outline"
            onClick={handleLeaveClick}
            className="h-10 px-4 border-destructive/35 text-destructive hover:bg-destructive hover:text-white hover:border-destructive cursor-pointer shrink-0"
          >
            Leave
          </Button>
        </div>
      </footer>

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
                <div className="flex items-center gap-3 mb-1">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-destructive/10 border border-destructive/20">
                    <MicOff className="size-4 text-destructive" />
                  </div>
                  <AlertDialogTitle>Mute Everyone?</AlertDialogTitle>
                </div>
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
                <div className="flex items-center gap-3 mb-1">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-destructive/10 border border-destructive/20">
                    <DoorOpen className="size-4 text-destructive" />
                  </div>
                  <AlertDialogTitle>Close Room?</AlertDialogTitle>
                </div>
                <AlertDialogDescription>
                  End this discussion for all {participants.length} participants
                  and clear its chat history?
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

          {confirmType === "leave_last" && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-destructive/10 border border-destructive/20">
                    <DoorOpen className="size-4 text-destructive" />
                  </div>
                  <AlertDialogTitle>Leave and Close Room?</AlertDialogTitle>
                </div>
                <AlertDialogDescription>
                  You&apos;re the last person in this room. Leaving will close
                  the room permanently and clear its chat history.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Stay
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleLeave}
                  className="bg-destructive hover:bg-destructive/90"
                >
                  Leave &amp; Close
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "make_master" && confirmTarget && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-muted border border-border">
                    <Crown className="size-4 text-foreground" />
                  </div>
                  <AlertDialogTitle>Transfer Room Master?</AlertDialogTitle>
                </div>
                <AlertDialogDescription>
                  Transfer room ownership to{" "}
                  <span className="text-foreground font-medium">
                    {confirmTarget.display_name}
                  </span>
                  ? They will take over microphone and room controls.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction onClick={confirmMakeMaster}>
                  Make Master
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "give_mic" && confirmTarget && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-1">
                  <div className="flex size-9 items-center justify-center rounded-sm bg-speaking/10 border border-speaking/25">
                    <Mic className="size-4 text-speaking" />
                  </div>
                  <AlertDialogTitle>Pass the Microphone?</AlertDialogTitle>
                </div>
                <AlertDialogDescription>
                  Allow{" "}
                  <span className="text-foreground font-medium">
                    {confirmTarget.display_name}
                  </span>{" "}
                  to unmute and speak in the room?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setConfirmType(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction onClick={confirmGiveMic}>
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

function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function joinErrorMessage(code: string): string {
  switch (code) {
    case "room_locked":
      return "The host needs to unlock it before anyone can join.";
    case "room_closed":
      return "This room has closed. Head back to rooms to find another discussion.";
    case "room_not_found":
    case "not_found":
      return "This room no longer exists.";
    default:
      return "Something went wrong while joining. Please try again.";
  }
}
