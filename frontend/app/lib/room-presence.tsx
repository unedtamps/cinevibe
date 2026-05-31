"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";

interface ActiveRoom {
  roomId: string;
  title: string;
  imageUrl: string;
}

interface RoomPresenceContextType {
  activeRoom: ActiveRoom | null;
  enterRoom: (room: ActiveRoom) => void;
  leaveRoom: () => void;
  isInRoom: boolean;
}

const RoomPresenceContext = createContext<RoomPresenceContextType>({
  activeRoom: null,
  enterRoom: () => {},
  leaveRoom: () => {},
  isInRoom: false,
});

export function RoomPresenceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("cinevibe_active_room");
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setActiveRoom(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const enterRoom = useCallback((room: ActiveRoom) => {
    localStorage.setItem("cinevibe_active_room", JSON.stringify(room));
    setActiveRoom(room);
  }, []);

  const leaveRoom = useCallback(() => {
    localStorage.removeItem("cinevibe_active_room");
    setActiveRoom(null);
  }, []);

  return (
    <RoomPresenceContext.Provider
      value={{
        activeRoom,
        enterRoom,
        leaveRoom,
        isInRoom: !!activeRoom,
      }}
    >
      {children}
    </RoomPresenceContext.Provider>
  );
}

export function useRoomPresence() {
  return useContext(RoomPresenceContext);
}
