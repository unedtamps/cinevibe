import { useEffect, useMemo, useState } from "react";
import { Film } from "lucide-react";
import { Room, tmdbPoster } from "../lib/api";

const POSTER_INTERVAL_MS = 5000;

interface PosterItem {
  url: string;
  title: string;
}

function getRoomPosters(room: Room): PosterItem[] {
  const seen = new Set<string>();
  const items: PosterItem[] = [];

  for (const movie of room.movies ?? []) {
    if (!movie.poster_path) continue;
    const url = tmdbPoster(movie.poster_path, "w500");
    if (url && !seen.has(url)) {
      seen.add(url);
      items.push({ url, title: movie.title });
    }
  }

  if (items.length === 0 && room.image_url) {
    items.push({ url: room.image_url, title: room.title });
  }

  return items;
}

interface RoomPosterSlideshowProps {
  room: Room;
  imgClassName?: string;
  iconClassName?: string;
}

export function RoomPosterSlideshow({
  room,
  imgClassName = "object-[center_20%]",
  iconClassName = "size-6",
}: RoomPosterSlideshowProps) {
  const posters = useMemo(() => getRoomPosters(room), [room]);
  const [activeIndex, setActiveIndex] = useState(0);

  const safeIndex = posters.length > 0 ? activeIndex % posters.length : 0;

  useEffect(() => {
    if (posters.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % posters.length);
    }, POSTER_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [posters.length]);

  useEffect(() => {
    if (posters.length <= 1) return;
    const next = posters[(safeIndex + 1) % posters.length];
    if (next) {
      const img = new Image();
      img.src = next.url;
    }
  }, [posters, safeIndex]);

  if (posters.length === 0) {
    return (
      <div className="size-full flex items-center justify-center">
        <Film className={`${iconClassName} text-muted-foreground/50`} />
      </div>
    );
  }

  return (
    <>
      {posters.map((poster, idx) => {
        const isCurrent = idx === safeIndex;
        return (
          <img
            key={poster.url}
            src={poster.url}
            alt={isCurrent ? poster.title : ""}
            aria-hidden={!isCurrent}
            loading={idx === 0 ? "eager" : "lazy"}
            className={`absolute inset-0 size-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.02] ${imgClassName} ${
              isCurrent ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />
        );
      })}

      {posters.length > 1 && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 z-10 flex gap-0.5 p-1.5 bg-gradient-to-t from-black/45 to-transparent"
        >
          {posters.map((poster, idx) => (
            <span
              key={poster.url}
              className={`h-[2px] flex-1 transition-colors duration-300 ${
                idx === safeIndex ? "bg-white" : "bg-white/35"
              }`}
            />
          ))}
        </div>
      )}
    </>
  );
}
