import { useState } from "react";
import { Link } from "react-router";
import { BrandMark } from "./BrandMark";
import styles from "./LandingScreen.module.css";

type Room = {
  id: string;
  time: string;
  film: string;
  note: string;
  master: string;
  speakers: string[];
  speaking: string;
  listeners: number;
  hands: number;
  waveStart: number;
  waveEnd: number;
};

const rooms: Room[] = [
  {
    id: "salt-hours",
    time: "20:00",
    film: "The Salt Hours",
    note: "on endings and last shots",
    master: "Mara Voss",
    speakers: ["Dario Feld", "June Okafor", "Tomas Reyes"],
    speaking: "Dario Feld",
    listeners: 8,
    hands: 1,
    waveStart: 27,
    waveEnd: 38,
  },
  {
    id: "season-16mm",
    time: "20:30",
    film: "A Season in 16mm",
    note: "grain, memory, and the print",
    master: "Ilya Renner",
    speakers: ["Sofia Lind", "Amar Haddad"],
    speaking: "Sofia Lind",
    listeners: 5,
    hands: 0,
    waveStart: 34,
    waveEnd: 45,
  },
  {
    id: "midnight-reel",
    time: "21:00",
    film: "Midnight Reel",
    note: "the best scene you saw this week",
    master: "Noor Haddad",
    speakers: ["Piet Visser", "Lena Marsh", "Owen Tate", "Rina Cole"],
    speaking: "Lena Marsh",
    listeners: 12,
    hands: 2,
    waveStart: 20,
    waveEnd: 31,
  },
];

const steps = [
  {
    number: "01",
    title: "Join a room",
    body: "Pick tonight's film and listen in. No mic needed.",
  },
  {
    number: "02",
    title: "Raise a hand",
    body: "The master sees you want to speak and hands you the mic.",
  },
  {
    number: "03",
    title: "Take the mic",
    body: "Talk while the room is open, until the conversation finds its end.",
  },
];

const roles = [
  { name: "Listener", body: "Hears the room. Raises a hand to speak." },
  { name: "Speaker", body: "Has the mic and the room." },
  { name: "Master", body: "Opens the room, hands out the mic, closes it." },
];

const waveHeights = Array.from({ length: 64 }, (_, index) => {
  const a = Math.abs(Math.sin(index * 0.55));
  const b = Math.abs(Math.cos(index * 0.19));
  return Math.round(20 + a * 50 + b * 30);
});

function handsText(count: number) {
  if (count === 0) return "no hands raised";
  return `${count} ${count === 1 ? "hand" : "hands"} raised`;
}

export function LandingScreen() {
  const [activeId, setActiveId] = useState(rooms[0].id);
  const room = rooms.find((item) => item.id === activeId) ?? rooms[0];
  const activeIndex = rooms.indexOf(room);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link className={styles.wordmark} to="/" aria-label="Cinevibe home">
            <BrandMark className={styles.wordmarkMark} />
            Cinevibe
            <span className={styles.signalDot} aria-hidden="true" />
          </Link>
          <nav className={styles.nav} aria-label="Main">
            <a href="#programme">Tonight</a>
            <a href="#how">How it works</a>
            <Link className={styles.navSignin} to="/login">
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={`${styles.wrap} ${styles.heroWrap}`}>
            <div className={styles.heroGrid}>
              <div className={styles.heroCopy}>
                <p className={styles.kicker}>
                  <span className={styles.kickerDot} aria-hidden="true" />
                  Live voice rooms for film clubs
                </p>
                <h1 id="hero-title" className={styles.h1}>
                  The credits roll
                  <br />
                  The <span className={styles.red}>room</span> opens
                </h1>
                <p className={styles.heroSub}>
                  A live voice room for your film club. Pick tonight&apos;s
                  film, listen in, and speak when the master gives you the mic.
                </p>
                <div className={styles.heroActions}>
                  <Link className={styles.button} to="/login">
                    Enter tonight&apos;s rooms
                  </Link>
                  <a className={styles.textLink} href="#how">
                    How a room runs
                  </a>
                </div>
              </div>

              <div className={styles.screen} id="room-screen">
                <div className={styles.screenInner} key={room.id}>
                  <div className={styles.screenTop}>
                    <p className={styles.roomCode}>
                      <span>Room {String(activeIndex + 1).padStart(2, "0")}</span>
                      <span className={styles.slash}>/</span>
                      <span>{room.time}</span>
                    </p>
                    <div className={styles.stamp}>
                      <span>On</span>
                      <span>air</span>
                    </div>
                  </div>

                  <h2 className={styles.screenTitle}>{room.film}</h2>
                  <p className={styles.screenNote}>{room.note}</p>

                  <dl className={styles.credits}>
                    <div>
                      <dt>Master</dt>
                      <dd>{room.master}</dd>
                    </div>
                    <div>
                      <dt>Speakers</dt>
                      <dd>
                        {room.speakers.map((name, index) => (
                          <span key={name}>
                            {name === room.speaking && (
                              <span
                                className={styles.speakerDot}
                                aria-hidden="true"
                              />
                            )}
                            {name}
                            {index < room.speakers.length - 1 ? ", " : ""}
                          </span>
                        ))}
                      </dd>
                    </div>
                    <div className={styles.creditsRoom}>
                      <dt>In the room</dt>
                      <dd>{room.listeners} listening</dd>
                      <dd className={styles.creditsHands}>
                        {handsText(room.hands)}
                      </dd>
                    </div>
                  </dl>

                  <div className={styles.screenBottom}>
                    <div className={styles.micLine}>
                      <span>On the mic</span>
                      <strong>{room.speaking}</strong>
                    </div>
                    <div className={styles.wave} aria-hidden="true">
                      {waveHeights.map((height, index) => (
                        <span
                          key={index}
                          className={
                            index >= room.waveStart && index <= room.waveEnd
                              ? styles.isSpeaking
                              : undefined
                          }
                          style={{ height: `${height}%` }}
                        />
                      ))}
                    </div>
                    <div className={styles.screenFoot}>
                      <p>Listen first. Raise a hand for the mic.</p>
                      <Link to="/login">Open this room</Link>
                    </div>
                  </div>
                </div>
                <p className={styles.srOnly} aria-live="polite">
                  Now showing {room.film}, with {room.master} as master.
                </p>
              </div>
            </div>

            <section
              className={styles.programme}
              id="programme"
              aria-labelledby="programme-title"
            >
              <div className={styles.programmeHead}>
                <h2 id="programme-title">Tonight&apos;s programme</h2>
                <span>Three rooms, one film each</span>
              </div>
              <div className={styles.ledgerHead} aria-hidden="true">
                <span>Time</span>
                <span>Film</span>
                <span>Master</span>
                <span>In the room</span>
                <span />
              </div>
              <div
                className={styles.ledger}
                role="group"
                aria-label="Tonight's rooms"
              >
                {rooms.map((item) => {
                  const active = item.id === room.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.programmeRow} ${
                        active ? styles.isActive : ""
                      }`}
                      aria-pressed={active}
                      aria-controls="room-screen"
                      onClick={() => setActiveId(item.id)}
                    >
                      <span className={styles.rowTime}>{item.time}</span>
                      <span className={styles.rowFilm}>
                        <strong>{item.film}</strong>
                        <span className={styles.rowMasterMobile}>
                          {item.master}
                        </span>
                      </span>
                      <span className={styles.rowMaster}>{item.master}</span>
                      <span className={styles.rowRoom}>
                        {item.speakers.length} speakers · {item.listeners}{" "}
                        listening
                      </span>
                      <span className={styles.rowDot} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </section>

        <section className={styles.how} id="how" aria-labelledby="how-title">
          <div className={styles.wrap}>
            <div className={styles.howHead}>
              <h2 id="how-title">A club, not a broadcast</h2>
              <p>
                Every room has a master. They open the room, hand out the mic,
                and keep the conversation on the film.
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
            <dl className={styles.roles}>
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
            <p className={styles.closingKicker}>
              <span className={styles.signalDot} aria-hidden="true" />
              Cinevibe
            </p>
            <h2 id="closing-title">The room is open</h2>
            <p>
              Bring your film club. Sign in with Google, pick a film, and listen
              first.
            </p>
            <Link className={styles.button} to="/login">
              Join a room
            </Link>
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
                Cinevibe
                <span className={styles.signalDot} aria-hidden="true" />
              </Link>
              <p>Live voice rooms for film clubs</p>
            </div>
            <nav className={styles.footerNav} aria-label="Footer">
              <a href="#programme">Tonight</a>
              <a href="#how">How it works</a>
              <Link to="/login">Sign in</Link>
            </nav>
          </div>
          <div className={styles.footerBottom}>
            <span>© 2026 Cinevibe</span>
            <span>Made for film clubs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
