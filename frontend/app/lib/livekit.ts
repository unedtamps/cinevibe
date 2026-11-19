import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";

const LIVEKIT_URL =
  import.meta.env.VITE_LIVEKIT_URL || "ws://localhost:7880";

let keepAlive = false;
let persistentRoom: Room | null = null;
let persistentRoomId: string | null = null;
let persistentIsMuted = true;
let persistentSpeakers: Set<string> = new Set();

export function setKeepAlive(v: boolean) {
  keepAlive = v;
}

// Ends the kept-alive audio connection. Used when leaving from the dashboard
// banner and when switching to another room.
export function leavePersistentRoom() {
  keepAlive = false;
  persistentIsMuted = true;
  persistentSpeakers = new Set();
  persistentRoomId = null;

  if (!persistentRoom) return;

  const room = persistentRoom;
  persistentRoom = null;
  if (room.state !== "disconnected") {
    room.disconnect().catch(() => {});
  }
}

export function getPersistentIsMuted() {
  return persistentIsMuted;
}

interface UseLiveKitReturn {
  room: Room | null;
  isConnected: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  forceMute: () => void;
  activeSpeakers: Set<string>;
}

export function useLiveKit(roomId: string, token: string | null): UseLiveKitReturn {
  const roomRef = useRef<Room | null>(null);
  const [isConnected, setIsConnected] = useState(
    persistentRoom?.state === "connected"
  );
  const [isMuted, setIsMuted] = useState(persistentIsMuted);
  const [activeSpeakers, setActiveSpeakers] = useState<Set<string>>(
    persistentSpeakers
  );

  useEffect(() => {
    if (!roomId || !token) return;

    keepAlive = false;

    if (persistentRoom && persistentRoom.state === "connected") {
      if (persistentRoomId === roomId) {
        roomRef.current = persistentRoom;
        setIsMuted(persistentIsMuted);
        return () => {
          roomRef.current = null;
          if (keepAlive) {
            keepAlive = false;
          }
        };
      }
      // The kept-alive connection belongs to another room; drop it before
      // connecting to this one.
      leavePersistentRoom();
    }

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });

    room.on(RoomEvent.Connected, () => {
      setIsConnected(true);
    });

    room.on(RoomEvent.Disconnected, () => {
      setIsConnected(false);
    });

    room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
      if (track.kind === Track.Kind.Audio && room.state === "connected") {
        const el = track.attach();
        el.muted = false;
        el.play().catch(() => {});
        if (!track.isMuted) {
          setActiveSpeakers((prev) => {
            const next = new Set(prev);
            next.add(participant.identity);
            persistentSpeakers = next;
            return next;
          });
        }
      }
    });

    room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
      if (track.kind === Track.Kind.Audio) {
        track.detach().forEach((el) => el.remove());
        setActiveSpeakers((prev) => {
          const next = new Set(prev);
          next.delete(participant.identity);
          persistentSpeakers = next;
          return next;
        });
      }
    });

    room.on(RoomEvent.TrackMuted, (_pub, participant) => {
      setActiveSpeakers((prev) => {
        const next = new Set(prev);
        next.delete(participant.identity);
        persistentSpeakers = next;
        return next;
      });
    });

    room.on(RoomEvent.TrackUnmuted, (_pub, participant) => {
      setActiveSpeakers((prev) => {
        const next = new Set(prev);
        next.add(participant.identity);
        persistentSpeakers = next;
        return next;
      });
    });

    room
      .connect(LIVEKIT_URL, token)
      .catch((err) => {
        console.error("LiveKit connection failed:", err);
      });

    roomRef.current = room;
    persistentRoom = room;
    persistentRoomId = roomId;

    return () => {
      roomRef.current = null;
      if (keepAlive) {
        keepAlive = false;
      } else {
        persistentRoom = null;
        persistentRoomId = null;
        persistentIsMuted = true;
        persistentSpeakers = new Set();
        if (room.state !== "disconnected") {
          room.disconnect().catch(() => {});
        }
      }
    };
  }, [roomId, token]);

  const toggleMute = useCallback(() => {
    const room = roomRef.current || persistentRoom;
    if (!room) return;

    const shouldUnmute = !room.localParticipant.isMicrophoneEnabled;
    room.localParticipant
      .setMicrophoneEnabled(shouldUnmute)
      .then((pub) => {
        if (pub) {
          persistentIsMuted = !shouldUnmute;
          setIsMuted(!shouldUnmute);
        }
      })
      .catch(() => {});
  }, []);

  const forceMute = useCallback(() => {
    const room = roomRef.current || persistentRoom;
    if (!room) return;
    room.localParticipant
      .setMicrophoneEnabled(false)
      .then(() => {
        persistentIsMuted = true;
        setIsMuted(true);
      })
      .catch(() => {});
  }, []);

  return { room: roomRef.current, isConnected, isMuted, toggleMute, forceMute, activeSpeakers };
}
