import { useState, useRef, useCallback } from "react";
import { X, Film, Hash, Search, ImageOff, Check } from "lucide-react";
import {
  api,
  Room,
  TMDBMovie,
  TMDBGenres,
  tmdbPoster,
} from "../lib/api";

import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Badge } from "./ui/badge";

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateRoom: (room: Room) => void;
}

export function CreateRoomModal({
  isOpen,
  onClose,
  onCreateRoom,
}: CreateRoomModalProps) {
  const [title, setTitle] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [selectedMovies, setSelectedMovies] = useState<TMDBMovie[]>([]);
  const [movieQuery, setMovieQuery] = useState("");
  const [movieResults, setMovieResults] = useState<TMDBMovie[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMovieSearch = useCallback((query: string) => {
    setMovieQuery(query);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (!query.trim()) {
      setMovieResults([]);
      setHasSearched(false);
      setSearching(false);
      return;
    }

    searchTimeout.current = setTimeout(async () => {
      setSearching(true);
      try {
        const { movies } = await api.searchMovies(query);
        setMovieResults(movies || []);
        setHasSearched(true);
      } catch {
        setMovieResults([]);
        setHasSearched(true);
      } finally {
        setSearching(false);
      }
    }, 350);
  }, []);

  const clearMovieSearch = () => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    setMovieQuery("");
    setMovieResults([]);
    setHasSearched(false);
    setSearching(false);
  };

  // Toggle selection in place without clearing the search text or closing the grid.
  const toggleMovie = (movie: TMDBMovie) => {
    setError("");
    const exists = selectedMovies.some((m) => m.id === movie.id);
    if (exists) {
      setSelectedMovies((prev) => prev.filter((m) => m.id !== movie.id));
      return;
    }
    if (selectedMovies.length >= 50) return;
    setSelectedMovies((prev) => [...prev, movie]);
  };

  const removeMovie = (movieId: number) => {
    setSelectedMovies((prev) => prev.filter((m) => m.id !== movieId));
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && tagInput.trim()) {
      e.preventDefault();
      const formattedTag = tagInput.trim().startsWith("#")
        ? tagInput.trim()
        : `#${tagInput.trim()}`;
      if (!tags.includes(formattedTag) && tags.length < 50) {
        setTags([...tags, formattedTag]);
        setTagInput("");
      }
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (selectedMovies.length === 0) {
      setError("Add at least one film to open a room.");
      return;
    }

    try {
      setCreating(true);
      setError("");
      const data = await api.createRoom({
        title: title.trim(),
        tags: tags.length > 0 ? tags : [],
        room_mode: "controlled",
        movies: selectedMovies.map((m) => ({
          tmdb_id: m.id,
          title: m.title,
          poster_path: m.poster_path || "",
          release_date: m.release_date || "",
          genre_ids: m.genre_ids || [],
        })),
      });
      onCreateRoom(data.room);
      handleClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to open room";
      setError(message);
    } finally {
      setCreating(false);
    }
  };

  const handleClose = () => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    setTitle("");
    setTags([]);
    setTagInput("");
    setSelectedMovies([]);
    setMovieQuery("");
    setMovieResults([]);
    setHasSearched(false);
    setSearching(false);
    setError("");
    onClose();
  };

  const mergedGenres = selectedMovies
    .flatMap((m) => m.genre_ids || [])
    .filter((id, i, arr) => arr.indexOf(id) === i)
    .map((id) => TMDBGenres[id])
    .filter(Boolean);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0 text-left">
          <DialogTitle className="text-xl font-semibold tracking-[-0.025em]">
            Open a Room
          </DialogTitle>
          <DialogDescription className="text-xs">
            Search TMDB and pick one or more films to anchor your voice room.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Film Search & Contact-Sheet Grid */}
            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label className="block text-sm font-medium text-foreground">
                  Films <span className="text-destructive">*</span>
                </label>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {selectedMovies.length} SELECTED
                </span>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                  type="text"
                  value={movieQuery}
                  onChange={(e) => handleMovieSearch(e.target.value)}
                  placeholder="Search film titles (click any poster to pick or unpick)..."
                  className="w-full h-11 pl-9 pr-10 bg-background border border-input rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground transition-colors"
                />
                {searching ? (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 size-4 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
                ) : (
                  movieQuery && (
                    <button
                      type="button"
                      onClick={clearMovieSearch}
                      aria-label="Clear film search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="size-4" />
                    </button>
                  )
                )}
              </div>

              {/* Inline Poster Grid Results */}
              {movieResults.length > 0 && (
                <div className="mt-3 rounded-md border border-border bg-background/60 p-3">
                  <div className="flex items-center justify-between mb-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground tabular-nums">
                    <span>Search results · click to toggle</span>
                    <span>{movieResults.length} FILMS</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[300px] overflow-y-auto pr-1">
                    {movieResults.map((movie) => {
                      const isSelected = selectedMovies.some(
                        (m) => m.id === movie.id
                      );
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => toggleMovie(movie)}
                          aria-pressed={isSelected}
                          className={`group relative flex flex-col text-left rounded-sm border overflow-hidden transition-colors cursor-pointer ${
                            isSelected
                              ? "border-speaking bg-speaking/[0.06] ring-1 ring-speaking"
                              : "border-border bg-card hover:border-border-strong"
                          }`}
                        >
                          <div className="relative aspect-[2/3] w-full bg-muted overflow-hidden border-b border-border">
                            {movie.poster_path ? (
                              <img
                                src={tmdbPoster(movie.poster_path, "w342")}
                                alt={movie.title}
                                className="size-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.02]"
                                loading="lazy"
                              />
                            ) : (
                              <div className="size-full flex items-center justify-center">
                                <ImageOff className="size-5 text-muted-foreground/60" />
                              </div>
                            )}

                            {isSelected && (
                              <span
                                aria-hidden="true"
                                className="absolute top-2 right-2 size-6 rounded-sm bg-speaking text-white flex items-center justify-center shadow-sm"
                              >
                                <Check className="size-3.5 stroke-[2.5]" />
                              </span>
                            )}
                          </div>

                          <div className="p-2">
                            <p className="text-xs font-medium text-foreground line-clamp-1">
                              {movie.title}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground tabular-nums mt-0.5">
                              {movie.release_date?.slice(0, 4) || "—"}
                              {isSelected ? " · PICKED" : ""}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {hasSearched &&
                !searching &&
                movieQuery.trim() &&
                movieResults.length === 0 && (
                  <p className="mt-2.5 text-xs text-muted-foreground border border-border rounded-md bg-background px-3.5 py-3">
                    No films found for &ldquo;{movieQuery}&rdquo;. Try another
                    title.
                  </p>
                )}

              {/* Selected Films Strip */}
              {selectedMovies.length > 0 && (
                <div className="mt-3.5">
                  <div className="flex flex-wrap gap-2">
                    {selectedMovies.map((movie) => (
                      <div
                        key={movie.id}
                        className="flex items-center gap-2 p-1.5 pr-2 rounded-sm bg-card border border-border"
                      >
                        <div className="w-7 h-10 rounded-[2px] overflow-hidden shrink-0 bg-muted">
                          {movie.poster_path ? (
                            <img
                              src={tmdbPoster(movie.poster_path, "w92")}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="size-full flex items-center justify-center">
                              <Film className="size-3 text-muted-foreground" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate max-w-[160px]">
                            {movie.title}
                          </p>
                          <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            {movie.release_date?.slice(0, 4) || "—"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMovie(movie.id)}
                          aria-label={`Remove ${movie.title}`}
                          className="ml-1 size-5 rounded-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex items-center justify-center cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Auto-detected Genres */}
              {mergedGenres.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Genres:
                  </span>
                  {mergedGenres.map((genre) => (
                    <span
                      key={genre}
                      className="font-mono text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded-sm bg-muted text-foreground"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Room Title & Topic Tags side-by-side on desktop */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <label className="block text-sm font-medium text-foreground">
                    Room title <span className="text-destructive">*</span>
                  </label>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {title.length}/60
                  </span>
                </div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., On the final scene of Paris, Texas"
                  className="w-full h-10 px-3 bg-background border border-input rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground transition-colors"
                  maxLength={60}
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Topic tags{" "}
                  <span className="text-muted-foreground font-normal">
                    (optional)
                  </span>
                </label>
                <div className="relative">
                  <Hash className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder="Type a tag and press Enter"
                    className="w-full h-10 pl-8 pr-3 bg-background border border-input rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground transition-colors"
                    maxLength={20}
                    disabled={tags.length >= 50}
                  />
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map((tag, i) => (
                      <Badge
                        key={i}
                        variant="secondary"
                        className="cursor-pointer gap-1 font-mono text-[11px]"
                        onClick={() => removeTag(tag)}
                      >
                        {tag}
                        <X className="size-3" />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-sm bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                {error}
              </div>
            )}
          </div>

          {/* Pinned modal footer */}
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-border bg-card shrink-0">
            <Button
              type="button"
              variant="outline"
              className="px-5 cursor-pointer"
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="px-6 cursor-pointer"
              disabled={
                !title.trim() || selectedMovies.length === 0 || creating
              }
            >
              {creating ? "Opening..." : "Open Room"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
