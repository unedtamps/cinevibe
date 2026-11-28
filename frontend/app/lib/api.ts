const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8999";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("cinevibe_token");
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}/api${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem("cinevibe_token");
    localStorage.removeItem("cinevibe_user");
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "request_failed" }));
    throw new Error(err.error || err.message || "request_failed");
  }

  return res.json();
}

export interface Movie {
  id?: string;
  tmdb_id: number;
  title: string;
  poster_path: string;
  release_date: string;
  genre_ids: number[];
}

export interface Room {
  id: string;
  creator_id: string;
  title: string;
  tags: string[];
  room_mode: string;
  is_locked: boolean;
  is_live: boolean;
  image_url: string;
  genres: string[];
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  participant_count: number;
  creator_name: string;
  movies?: Movie[];
}

export interface Participant {
  user_id: string;
  display_name: string;
  avatar_url: string;
  role: string;
  is_muted: boolean;
  is_speaking: boolean;
  hand_raised: boolean;
  joined_at: string;
}

export interface ChatMessage {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  content: string;
  sent_at: string;
}

export const api = {
  getRooms: (search = "", limit = 20, offset = 0) =>
    request<{ rooms: Room[]; total: number }>(
      `/rooms?search=${encodeURIComponent(search)}&limit=${limit}&offset=${offset}`,
    ),

  getRoom: (id: string) => request<{ room: Room }>(`/rooms/${id}`),

  getChat: (id: string, limit = 100) =>
    request<{ messages: ChatMessage[] }>(`/rooms/${id}/chat?limit=${limit}`),

  createRoom: (data: {
    title: string;
    tags: string[];
    room_mode: string;
    movies: {
      tmdb_id: number;
      title: string;
      poster_path: string;
      release_date: string;
      genre_ids: number[];
    }[];
  }) =>
    request<{ room: Room }>("/rooms", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  joinRoom: (id: string) =>
    request<{ token: string; livekit_token: string }>(`/rooms/${id}/join`, {
      method: "POST",
    }),

  leaveRoom: (id: string) =>
    request<{ message: string }>(`/rooms/${id}/leave`, {
      method: "POST",
    }),

  closeRoom: (id: string) =>
    request<{ message: string }>(`/rooms/${id}/close`, {
      method: "POST",
    }),

  setRoomMode: (id: string, mode: string) =>
    request<{ mode: string }>(`/rooms/${id}/mode`, {
      method: "PATCH",
      body: JSON.stringify({ mode }),
    }),

  setRoomLock: (id: string, locked: boolean) =>
    request<{ locked: boolean }>(`/rooms/${id}/lock`, {
      method: "PATCH",
      body: JSON.stringify({ locked }),
    }),

  searchMovies: (query: string) =>
    request<{ movies: TMDBMovie[] }>(
      `/movies/search?q=${encodeURIComponent(query)}`,
    ),

  getPopularMovies: async (): Promise<{ movies: TMDBMovie[] }> => {
    const res = await fetch(`${API_BASE}/api/movies/popular`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error("popular_movies_failed");
    }
    return res.json();
  },

  getMe: () =>
    request<{
      user: {
        id: string;
        email: string;
        display_name: string;
        avatar_url: string;
      };
    }>("/users/me"),

  refreshToken: () =>
    request<{ token: string }>("/auth/refresh", { method: "POST" }),

  logout: () =>
    request<{ message: string }>("/auth/logout", { method: "POST" }),
};

export interface TMDBMovie {
  id: number;
  title: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  release_date: string;
  genre_ids: number[];
  overview: string;
  vote_average: number;
}

export const TMDBGenres: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
export function tmdbPoster(path: string | null, size = "w500"): string {
  if (!path) return "";
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function tmdbBackdrop(
  path: string | null | undefined,
  size = "w1280",
): string {
  if (!path) return "";
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}
