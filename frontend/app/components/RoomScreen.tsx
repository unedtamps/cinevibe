import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft, Mic, MicOff, Hand, Users,
  Lock, Unlock, DoorOpen, Crown, MessageSquare, Send, X, AlertCircle,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { ParticipantCard } from "./ParticipantCard";
import { api, Room, Participant, ChatMessage, tmdbPoster } from "../lib/api";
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

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8999";
const WS_BASE = API_URL.replace(/^http/, "ws");

type ConfirmType =
  | "take_all_mics"
  | "close_room"
  | "make_master"
  | "give_mic"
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
      case "master_left":
        // The room keeps going; only the host's seat is empty now.
        toast("The host left the room", {
          description: (msg.message as string) || "The room is still open.",
          duration: 5000,
        });
        break;
      case "room_closed": {
        const reason = (msg.reason as string) || "closed";
        const message = (msg.message as string) || "The room is now closed.";
        toast(reason === "master_left" ? "The host left the room" : "Room closed", {
          description:
            reason === "master_left" ? "The room is now closed." : message,
          duration: 6000,
        });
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

      // Late joiners read the conversation before they arrived.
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
    } catch {}
    leavePresence();
    navigate("/dashboard");
  };

  const handleGoBack = () => {
    setKeepAlive(true);
    navigate("/dashboard");
  };

  const handleLeave = async () => {
    try {
      await api.leaveRoom(roomId);
    } catch {}
    wsRef.current?.close();
    leavePresence();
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
    } catch {}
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

  const confirmTarget = participants.find(
    (p) => p.user_id === confirmTargetId
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !room) {
    const locked = errorCode === "room_locked";
    return (
      <div className="flex flex-col items-center justify-center h-full bg-background gap-5 px-6 text-center">
        <div
          className={`flex size-12 items-center justify-center rounded-full ${
            locked
              ? "bg-amber-500/15 text-amber-600"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {locked ? <Lock className="size-5" /> : <AlertCircle className="size-5" />}
        </div>
        <div className="space-y-1">
          <p className="text-base font-medium text-foreground">
            {locked ? "This room is locked" : "Can't join this room"}
          </p>
          <p className="text-sm text-muted-foreground max-w-sm">{error}</p>
        </div>
        <Link
          to="/dashboard"
          className="px-4 py-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (!room) return null;

  return (
    <div className="relative w-full h-full bg-background overflow-hidden">
      <div className="relative z-20 bg-card/70 backdrop-blur-2xl border-b border-border/60">
        <div className="flex items-center justify-between px-4 md:px-6 lg:px-8 pt-4 md:pt-6 pb-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleGoBack}
              className="text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-sm md:text-base text-foreground font-semibold tracking-tight">
                {room.title}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-destructive" />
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
                    ? "bg-amber-500/15 text-amber-600 border-amber-500/40 hover:bg-amber-500/25"
                    : "hover:bg-amber-500/10 hover:text-amber-600 hover:border-amber-500/30"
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
                className="flex items-center gap-1.5 rounded-lg bg-card border p-1.5 pr-3"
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
          <div className="mb-3 md:mb-4 p-2.5 rounded-lg bg-card border">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Mic className="w-3.5 h-3.5 text-primary" />
              <span>Room master controls mics</span>
            </div>
          </div>
        )}

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2 md:mb-3">
            <h2 className="text-xs font-medium text-muted-foreground">
              {isMaster ? "Manage the room" : "Participants"}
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
                activeSpeakers={activeSpeakers}
                onToggleSpeaking={() => toggleSpeaking(participant.user_id)}
                onMakeMaster={() => handleMakeMasterClick(participant.user_id)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-20 bg-card/80 backdrop-blur-2xl border-t border-border/60">
        <div className="px-4 md:px-6 lg:px-8 py-3 md:py-4">
          <div className="mb-3 p-2.5 rounded-lg bg-card border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`relative w-9 h-9 md:w-10 md:h-10 rounded-full bg-muted flex items-center justify-center overflow-hidden ${
                    !isMuted && "ring-2 ring-speaking ring-offset-2 ring-offset-card"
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
                    <span className="text-foreground text-xs md:text-sm font-medium">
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
                <div className="text-amber-500">
                  <Hand className="w-4 h-4 md:w-5 md:h-5" />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <Button
              variant={isMuted ? "secondary" : "default"}
              size="icon"
              onClick={toggleMyMic}
              disabled={!isMaster && !micGranted}
              className={`size-12 [&_svg]:size-5 ${
                !isMaster && !micGranted ? "opacity-50 cursor-not-allowed" : ""
              }`}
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
                className={`size-12 [&_svg]:size-5 ${
                  hasHandRaised
                    ? "bg-amber-500/15 text-amber-600 border-amber-500/40 hover:bg-amber-500/25"
                    : "hover:bg-amber-500/10 hover:text-amber-600 hover:border-amber-500/30"
                }`}
              >
                <Hand className="w-4 h-4 md:w-5 md:h-5" />
              </Button>
            )}

            <Button
              variant={chatOpen ? "default" : "secondary"}
              size="icon"
              onClick={toggleChat}
              title="Chat"
              className="size-12 [&_svg]:size-5 relative"
            >
              <MessageSquare className="w-4 h-4 md:w-5 md:h-5" />
              {unreadChat > 0 && !chatOpen && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-medium flex items-center justify-center">
                  {unreadChat > 9 ? "9+" : unreadChat}
                </span>
              )}
            </Button>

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

      {chatOpen && (
        <div className="absolute inset-y-0 right-0 z-30 w-full sm:w-80 flex flex-col bg-card border-l border-border/60">
          <div className="flex items-center justify-between px-4 h-12 border-b shrink-0">
            <h3 className="text-sm font-semibold tracking-tight">Chat</h3>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-foreground"
              onClick={toggleChat}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div
            ref={chatListRef}
            className="flex-1 overflow-y-auto px-4 py-3 space-y-3"
          >
            {messages.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center mt-8">
                No messages yet. Say hi to the room.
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
                      <span className="text-xs font-medium text-muted-foreground px-1 mb-0.5 truncate max-w-[85%]">
                        {m.display_name || "Someone"}
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                        mine
                          ? "bg-primary text-primary-foreground rounded-br-md"
                          : "bg-muted text-foreground rounded-bl-md"
                      }`}
                    >
                      <p className="text-sm whitespace-pre-wrap break-words">
                        {m.content}
                      </p>
                      <p
                        className={`text-[10px] text-right mt-0.5 ${
                          mine
                            ? "text-primary-foreground/80"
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
            className="flex gap-2 p-3 border-t shrink-0"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={500}
              placeholder="Message the room"
              className="flex-1 min-w-0 px-4 py-2 text-sm bg-background border border-input rounded-full text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-all"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!chatInput.trim()}
              className="size-9 shrink-0"
            >
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      )}

      {isRoomLocked && (
        <div className="absolute top-16 md:top-20 right-4 md:right-8 z-30 bg-amber-500/15 border border-amber-500/40 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-amber-600" />
          <span className="text-xs text-amber-600">Locked</span>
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
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-destructive/10">
                    <MicOff className="size-5 text-destructive" />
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
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-destructive/10">
                    <DoorOpen className="size-5 text-destructive" />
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
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-primary/10">
                    <Crown className="size-5 text-primary" />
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
                <AlertDialogAction onClick={confirmMakeMaster}>
                  Make Master
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}

          {confirmType === "give_mic" && confirmTarget && (
            <>
              <AlertDialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-primary/10">
                    <Mic className="size-5 text-primary" />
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

// Turns the backend's error codes into something a person can act on.
function joinErrorMessage(code: string): string {
  switch (code) {
    case "room_locked":
      return "The host needs to unlock it before anyone can join.";
    case "room_closed":
      return "This room has closed. Head back to the dashboard to find another one.";
    case "room_not_found":
    case "not_found":
      return "This room no longer exists.";
    default:
      return "Something went wrong while joining. Please try again.";
  }
}
