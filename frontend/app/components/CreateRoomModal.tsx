"use client";

import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Film, Hash, Search, ImageOff } from "lucide-react";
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
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [showResults, setShowResults] = useState(false);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const handleMovieSearch = useCallback((query: string) => {
    setMovieQuery(query);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (!query.trim()) {
      setMovieResults([]);
      setShowResults(false);
      return;
    }

    searchTimeout.current = setTimeout(async () => {
      setSearching(true);
      try {
        const { movies } = await api.searchMovies(query);
        setMovieResults(movies);
        setShowResults(true);
      } catch {
        setMovieResults([]);
        setShowResults(false);
      } finally {
        setSearching(false);
      }
    }, 400);
  }, []);

  const addMovie = (movie: TMDBMovie) => {
    if (selectedMovies.length >= 50) return;
    if (selectedMovies.find((m) => m.id === movie.id)) return;
    setSelectedMovies([...selectedMovies, movie]);
    setMovieQuery("");
    setMovieResults([]);
    setShowResults(false);
  };

  const removeMovie = (movieId: number) => {
    setSelectedMovies(selectedMovies.filter((m) => m.id !== movieId));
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
      setError("Add at least one movie to create a room");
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
        err instanceof Error ? err.message : "Failed to create room";
      setError(message);
    } finally {
      setCreating(false);
    }
  };

  const handleClose = () => {
    setTitle("");
    setTags([]);
    setTagInput("");
    setSelectedMovies([]);
    setMovieQuery("");
    setMovieResults([]);
    setShowResults(false);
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
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex aspect-square size-10 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-secondary">
              <Film className="size-5 text-accent-foreground" />
            </div>
            <div>
              <DialogTitle className="font-[family-name:var(--font-playfair)]">
                Create Room
              </DialogTitle>
              <DialogDescription className="text-xs">
                Search and select movies to discuss
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 mt-2">
          {/* Movie Search */}
          <div>
            <label className="block text-sm text-muted-foreground mb-2 tracking-wide">
              MOVIES <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                value={movieQuery}
                onChange={(e) => handleMovieSearch(e.target.value)}
                onFocus={() =>
                  movieResults.length > 0 && setShowResults(true)
                }
                placeholder="Search for a movie..."
                className="w-full pl-10 pr-4 py-3 bg-input-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 transition-all"
                disabled={selectedMovies.length >= 50}
              />
              {searching && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            <AnimatePresence>
              {showResults && movieResults.length > 0 && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setShowResults(false)}
                  />
                  <motion.div
                    ref={resultsRef}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="relative z-30 mt-1 bg-card border border-border rounded-xl shadow-2xl overflow-hidden max-h-[260px] overflow-y-auto"
                  >
                    {movieResults.map((movie) => {
                      const alreadySelected = selectedMovies.find(
                        (m) => m.id === movie.id
                      );
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() =>
                            !alreadySelected && addMovie(movie)
                          }
                          disabled={!!alreadySelected}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors text-left cursor-pointer ${
                            alreadySelected ? "opacity-40" : ""
                          }`}
                        >
                          <div className="w-10 h-[56px] rounded overflow-hidden flex-shrink-0 bg-muted">
                            {movie.poster_path ? (
                              <img
                                src={tmdbPoster(movie.poster_path, "w92")}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <ImageOff className="w-4 h-4 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-foreground truncate">
                              {movie.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {movie.release_date?.slice(0, 4) || "—"}
                            </p>
                            {alreadySelected && (
                              <span className="text-[10px] text-accent">
                                Already added
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            <p className="text-xs text-muted-foreground mt-1.5">
              Search and select films to discuss
            </p>

            {/* Selected Movies */}
            <AnimatePresence>
              {selectedMovies.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {selectedMovies.map((movie) => (
                    <motion.div
                      key={movie.id}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      className="relative group"
                    >
                      <div className="flex items-center gap-2 p-1.5 pr-7 rounded-lg bg-card border border-border">
                        <div className="w-9 h-[50px] rounded overflow-hidden flex-shrink-0 bg-muted">
                          {movie.poster_path ? (
                            <img
                              src={tmdbPoster(movie.poster_path, "w92")}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Film className="w-3 h-3 text-muted-foreground" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-foreground truncate max-w-[160px]">
                            {movie.title}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {movie.release_date?.slice(0, 4) || "—"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeMovie(movie.id)}
                        className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-destructive text-white flex items-center justify-center hover:bg-destructive/90 transition-colors"
                      >
                        <X className="size-3" />
                      </button>
                    </motion.div>
                  ))}
                </div>
              )}
            </AnimatePresence>

            {/* Auto-detected Genres */}
            {mergedGenres.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="text-[10px] text-muted-foreground mr-1 mt-0.5">
                  Genres:
                </span>
                {mergedGenres.map((genre) => (
                  <Badge
                    key={genre}
                    variant="secondary"
                    className="text-[10px]"
                  >
                    {genre}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Room Title */}
          <div>
            <label className="block text-sm text-muted-foreground mb-2 tracking-wide">
              ROOM TITLE <span className="text-destructive">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Let's talk about Inception's ending"
              className="w-full px-4 py-3 bg-input-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 transition-all"
              maxLength={60}
              required
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              {title.length}/60 characters
            </p>
          </div>

          {/* Tags */}
          <div>
            <label className="block text-sm text-muted-foreground mb-2 tracking-wide">
              TAGS (OPTIONAL)
            </label>
            <div className="relative">
              <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleAddTag}
                placeholder="Add topic tag (press Enter)"
                className="w-full pl-10 pr-4 py-3 bg-input-background border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50 transition-all"
                maxLength={20}
                disabled={tags.length >= 50}
              />
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {tags.map((tag, i) => (
                  <Badge
                    key={i}
                    variant="secondary"
                    className="cursor-pointer gap-1.5"
                    onClick={() => removeTag(tag)}
                  >
                    {tag}
                    <X className="w-3 h-3" />
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1.5">
              Tags are topic labels, genres come from movies
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="accent"
              className="flex-1"
              disabled={
                !title.trim() || selectedMovies.length === 0 || creating
              }
            >
              {creating ? "Creating..." : "Create Room"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
