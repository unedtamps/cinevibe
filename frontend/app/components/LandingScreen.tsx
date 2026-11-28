import { useEffect, useState, useCallback } from "react";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import { Link } from "react-router";
import { BrandMark } from "./BrandMark";
import {
  api,
  TMDBGenres,
  TMDBMovie,
  tmdbBackdrop,
  tmdbPoster,
} from "../lib/api";
import { useAuth } from "../lib/auth-context";
import styles from "./LandingScreen.module.css";

const SLIDE_INTERVAL_MS = 5500;

const steps = [
  {
    number: "01",
    title: "Open or join a room",
    body: "Start a room around any film or drop into a live discussion. Your microphone stays off until you ask for it.",
  },
  {
    number: "02",
    title: "Raise a hand",
    body: "Signal the master when you have a thought to add. No talking over one another.",
  },
  {
    number: "03",
    title: "Take the mic",
    body: "Speak while the room stays open, until the last person leaves and the discussion wraps.",
  },
];

const roles = [
  { name: "Listener", body: "Hears the room. Raises a hand when ready to speak." },
  { name: "Speaker", body: "Holds an open mic granted by the master." },
  { name: "Master", body: "Opens the room, passes the mic, locks or closes the door." },
];

function formatFilmMeta(movie: TMDBMovie): string {
  const genres = (movie.genre_ids || [])
    .map((id) => TMDBGenres[id])
    .filter(Boolean)
    .slice(0, 2);
  const year = movie.release_date?.slice(0, 4);
  const parts = [...genres];
  if (year) parts.push(year);
  return parts.length > 0 ? parts.join(" · ").toUpperCase() : "POPULAR FILM";
}

function slideImageUrl(movie: TMDBMovie): string {
  if (movie.backdrop_path) return tmdbBackdrop(movie.backdrop_path, "w1280");
  if (movie.poster_path) return tmdbPoster(movie.poster_path, "w780");
  return "";
}

export function LandingScreen() {
  const { isAuthenticated } = useAuth();
  const enterHref = isAuthenticated ? "/dashboard" : "/login";

  const [movies, setMovies] = useState<TMDBMovie[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getPopularMovies()
      .then((data) => {
        if (!cancelled && Array.isArray(data.movies)) {
          setMovies(data.movies.slice(0, 8));
        }
      })
      .catch(() => {
        if (!cancelled) setMovies([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMovies(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const nextSlide = useCallback(() => {
    setActiveIndex((prev) => (movies.length > 0 ? (prev + 1) % movies.length : 0));
  }, [movies.length]);

  const prevSlide = useCallback(() => {
    setActiveIndex((prev) =>
      movies.length > 0 ? (prev - 1 + movies.length) % movies.length : 0
    );
  }, [movies.length]);

  // Auto-slide popular films calmly; pauses on hover/focus and respects reduced motion.
  useEffect(() => {
    if (movies.length <= 1 || paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = window.setInterval(nextSlide, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [movies.length, paused, nextSlide]);

  // Preload the next film's still so transitions stay instant.
  useEffect(() => {
    if (movies.length <= 1) return;
    const nextMovie = movies[(activeIndex + 1) % movies.length];
    const url = slideImageUrl(nextMovie);
    if (url) {
      const img = new Image();
      img.src = url;
    }
  }, [movies, activeIndex]);

  const currentMovie = movies[activeIndex] ?? null;
  const currentImage = currentMovie ? slideImageUrl(currentMovie) : "";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link className={styles.wordmark} to="/" aria-label="Cinevibe home">
            <BrandMark className={styles.wordmarkMark} />
            <span>Cinevibe</span>
          </Link>
          <nav className={styles.nav} aria-label="Main">
            <a href="#how">How it works</a>
            <a href="#roles">Roles</a>
            <Link className={styles.navSignin} to={enterHref}>
              {isAuthenticated ? "Open app" : "Sign in"}
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={`${styles.wrap} ${styles.heroWrap}`}>
            <div className={styles.heroGrid}>
              <div className={styles.heroCopy}>
                <h1 id="hero-title" className={styles.h1}>
                  The credits roll.
                  <br />
                  The room opens.
                </h1>
                <p className={styles.heroSub}>
                  Live voice rooms anchored to films. Start a discussion around
                  any movie, listen in quietly, and speak when the master hands
                  you the mic.
                </p>
                <div className={styles.heroActions}>
                  <Link className={styles.button} to={enterHref}>
                    Browse live rooms
                  </Link>
                  <a className={styles.textLink} href="#how">
                    How a room runs
                  </a>
                </div>
              </div>

              <div
                className={styles.screen}
                id="room-screen"
                aria-roledescription="carousel"
                aria-label="Popular films to discuss"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
              >
                {loadingMovies ? (
                  <div className={styles.screenLoading}>
                    <div className={styles.stillSkeleton} />
                    <div className={styles.screenBody}>
                      <div className={styles.skeletonLineSm} />
                      <div className={styles.skeletonLineLg} />
                      <div className={styles.skeletonLineMd} />
                    </div>
                  </div>
                ) : currentMovie ? (
                  <div className={styles.screenInner}>
                    {/* Unobstructed 16:9 cinema still */}
                    <div className={styles.stillFrame}>
                      {currentImage ? (
                        <img
                          key={currentMovie.id}
                          src={currentImage}
                          alt={currentMovie.title}
                          className={styles.stillImage}
                        />
                      ) : (
                        <div className={styles.stillPlaceholder}>
                          <Film className="size-8" />
                        </div>
                      )}
                    </div>

                    {/* Archival slate body */}
                    <div className={styles.screenBody}>
                      <div className={styles.screenTop}>
                        <p className={styles.roomCode}>
                          <span>POPULAR NOW</span>
                          <span className={styles.slash}>/</span>
                          <span>{formatFilmMeta(currentMovie)}</span>
                        </p>
                        <div className={styles.slideControls}>
                          <span className={styles.slideCounter}>
                            {String(activeIndex + 1).padStart(2, "0")} /{" "}
                            {String(movies.length).padStart(2, "0")}
                          </span>
                          <button
                            type="button"
                            className={styles.slideBtn}
                            onClick={prevSlide}
                            aria-label="Previous popular film"
                          >
                            <ChevronLeft className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className={styles.slideBtn}
                            onClick={nextSlide}
                            aria-label="Next popular film"
                          >
                            <ChevronRight className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className={styles.filmDetails} key={currentMovie.id}>
                        <h2 className={styles.screenTitle}>
                          {currentMovie.title}
                        </h2>
                        <p className={styles.screenOverview}>
                          {currentMovie.overview ||
                            "Open a voice room to unpack this film with listeners and cinephiles."}
                        </p>
                      </div>

                      <div
                        className={styles.progressTrack}
                        role="tablist"
                        aria-label="Select film"
                      >
                        {movies.map((m, idx) => (
                          <button
                            key={m.id}
                            type="button"
                            role="tab"
                            aria-selected={idx === activeIndex}
                            aria-label={`Show ${m.title}`}
                            className={`${styles.progressSeg} ${
                              idx === activeIndex ? styles.isCurrent : ""
                            }`}
                            onClick={() => setActiveIndex(idx)}
                          />
                        ))}
                      </div>

                      <div className={styles.screenFoot}>
                        <p>Just watched this? Start a room and talk it through.</p>
                        <Link to={enterHref}>Talk about it →</Link>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.screenFallback}>
                    <p className={styles.roomCode}>OPEN A ROOM</p>
                    <h2 className={styles.screenTitle}>
                      Pick any film worth talking through.
                    </h2>
                    <p className={styles.screenOverview}>
                      Search TMDB when you open a room, invite listeners in, and
                      pass the mic one voice at a time.
                    </p>
                    <div className={styles.screenFoot}>
                      <p>Listen first. Raise a hand for the mic.</p>
                      <Link to={enterHref}>Enter rooms →</Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className={styles.how} id="how" aria-labelledby="how-title">
          <div className={styles.wrap}>
            <div className={styles.howHead}>
              <h2 id="how-title">A club, not a broadcast</h2>
              <p>
                Every room has a master. Anyone can open a room around a film,
                pass the mic to raised hands, and keep the conversation
                unhurried.
              </p>
            </div>
            <div className={styles.steps}>
              {steps.map((step) => (
                <article key={step.number} className={styles.step}>
                  <span className={styles.stepNo}>{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </article>
              ))}
            </div>
            <dl className={styles.roles} id="roles">
              {roles.map((role) => (
                <div key={role.name}>
                  <dt>{role.name}</dt>
                  <dd>{role.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <div className={styles.wrap}>
            <div className={styles.closingGrid}>
              <div>
                <h2 id="closing-title">The room is open</h2>
                <p className={styles.closingSub}>
                  Sign in with Google, join a live film discussion or open your
                  own, and listen first.
                </p>
              </div>
              <div className={styles.closingAction}>
                <Link className={styles.buttonInverse} to={enterHref}>
                  Join a room
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <div className={styles.footerTop}>
            <div>
              <Link
                className={`${styles.wordmark} ${styles.wordmarkFooter}`}
                to="/"
                aria-label="Cinevibe home"
              >
                <BrandMark className={styles.wordmarkMark} />
                <span>Cinevibe</span>
              </Link>
              <p>Live voice rooms for film lovers</p>
            </div>
            <nav className={styles.footerNav} aria-label="Footer">
              <a href="#how">How it works</a>
              <a href="#roles">Roles</a>
              <Link to={enterHref}>
                {isAuthenticated ? "Open app" : "Sign in"}
              </Link>
            </nav>
          </div>
          <div className={styles.footerBottom}>
            <span>© 2026 Cinevibe</span>
            <span>Film data via TMDB · Made for film clubs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
