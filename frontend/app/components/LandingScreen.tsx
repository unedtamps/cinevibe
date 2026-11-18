"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";

type Seat = { name: string; initial: string; role: "master" | "speaker" };

type Room = {
  id: string;
  time: string;
  film: string;
  note: string;
  seats: Seat[];
  listeners: number;
  handsRaised: number;
  speaking?: string;
};

const rooms: Room[] = [
  {
    id: "salt-hours",
    time: "20:00",
    film: "The Salt Hours",
    note: "on endings and last shots",
    seats: [
      { name: "Mara Voss", initial: "M", role: "master" },
      { name: "Dario Feld", initial: "D", role: "speaker" },
      { name: "June Okafor", initial: "J", role: "speaker" },
      { name: "Tomas Reyes", initial: "T", role: "speaker" },
    ],
    listeners: 8,
    handsRaised: 1,
    speaking: "Dario Feld",
  },
  {
    id: "season-16mm",
    time: "20:30",
    film: "A Season in 16mm",
    note: "grain, memory, and the print",
    seats: [
      { name: "Ilya Renner", initial: "I", role: "master" },
      { name: "Sofia Lind", initial: "S", role: "speaker" },
      { name: "Amar Haddad", initial: "A", role: "speaker" },
    ],
    listeners: 5,
    handsRaised: 0,
    speaking: "Sofia Lind",
  },
  {
    id: "midnight-reel",
    time: "21:00",
    film: "Midnight Reel",
    note: "the best scene you saw this week",
    seats: [
      { name: "Noor Haddad", initial: "N", role: "master" },
      { name: "Piet Visser", initial: "P", role: "speaker" },
      { name: "Lena Marsh", initial: "L", role: "speaker" },
      { name: "Owen Tate", initial: "O", role: "speaker" },
      { name: "Rina Cole", initial: "R", role: "speaker" },
    ],
    listeners: 12,
    handsRaised: 2,
    speaking: "Lena Marsh",
  },
];

const steps = [
  {
    number: "01",
    title: "Join a room",
    body: "Pick a film that is live tonight and listen in. No mic needed.",
  },
  {
    number: "02",
    title: "Raise a hand",
    body: "The master sees who wants to speak and brings you in.",
  },
  {
    number: "03",
    title: "Talk until the reel ends",
    body: "The room closes when the conversation does, not on a timer.",
  },
];

function SeatMark({
  seat,
  speaking,
}: {
  seat: Seat;
  speaking: boolean;
}) {
  const isMaster = seat.role === "master";

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`flex size-12 items-center justify-center rounded-full border bg-[#E7E1D3] text-sm font-medium text-[#1B1A17] ${
          isMaster || speaking
            ? "border-[#C97A14] ring-2 ring-[rgba(201,122,20,0.28)]"
            : "border-[rgba(27,26,23,0.28)]"
        }`}
      >
        {seat.initial}
      </div>
      <span className="text-xs text-[#1B1A17]">{seat.name}</span>
      <span className="text-[11px] text-[#7A7468]">
        {speaking ? "speaking" : seat.role}
      </span>
    </div>
  );
}

export function LandingScreen() {
  const [activeId, setActiveId] = useState(rooms[0].id);
  const reduceMotion = useReducedMotion();
  const room = rooms.find((r) => r.id === activeId) ?? rooms[0];

  const entrance = reduceMotion
    ? {}
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#F2EFE6]">
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-6 lg:px-10">
        <Link href="/" className="text-lg font-medium">
          Cinevibe
        </Link>
        <nav className="flex items-center gap-6 text-sm text-[#A8A294]">
          <a href="#how" className="transition-colors duration-150 hover:text-[#F2EFE6]">
            How it works
          </a>
          <Link href="/login" className="transition-colors duration-150 hover:text-[#F2EFE6]">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1280px] px-6 pb-16 pt-8 lg:px-10 lg:pt-12">
        <motion.div
          {...entrance}
          transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
        >
          <h1 className="max-w-2xl font-[family-name:var(--font-inter)] text-4xl font-medium leading-[1.05] sm:text-5xl lg:text-[52px]">
            Live voice rooms for film clubs
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#A8A294]">
            Pick tonight&apos;s film, listen in, and speak when the master gives
            you the mic.
          </p>
        </motion.div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr] lg:gap-8">
          <nav aria-label="Tonight's rooms" className="order-2 lg:order-1">
            <h2 className="px-3 text-[13px] text-[#6F6A5F]">Tonight</h2>
            <ul className="mt-2 grid gap-1 lg:mt-1">
              {rooms.map((r) => {
                const active = r.id === room.id;
                return (
                  <li key={r.id} className="w-full">
                    <button
                      type="button"
                      onClick={() => setActiveId(r.id)}
                      aria-pressed={active}
                      className={`w-full rounded-[10px] px-3 py-2.5 text-left transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C97A14] active:scale-[0.99] ${
                        active
                          ? "bg-[#17171A]"
                          : "hover:bg-[#121214]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`inline-block size-1.5 rounded-full ${
                            active ? "bg-[#C97A14]" : "bg-[#3A3832]"
                          }`}
                        />
                        <span className="tabular-nums text-[11px] text-[#6F6A5F]">
                          {r.time}
                        </span>
                      </span>
                      <span
                        className={`mt-1 block whitespace-nowrap text-[15px] ${
                          active ? "text-[#F2EFE6]" : "text-[#A8A294]"
                        }`}
                      >
                        {r.film}
                      </span>
                      <span className="mt-0.5 text-[12px] text-[#6F6A5F]">
                        {r.seats[0].name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <motion.div
            {...entrance}
            transition={{ duration: 0.4, delay: 0.06, ease: [0.23, 1, 0.32, 1] }}
            className="order-1 rounded-[22px] border border-[rgba(242,239,230,0.10)] bg-[#17171A] p-2 shadow-[0_28px_90px_rgba(0,0,0,0.5)] lg:order-2"
          >
            <motion.div
              key={room.id}
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="rounded-[16px] bg-[#F2EFE6] px-5 py-5 text-[#1B1A17] sm:px-7 sm:py-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                  <h2 className="font-[family-name:var(--font-inter)] text-2xl font-medium sm:text-[32px]">
                    {room.film}
                  </h2>
                  <p className="mt-1 text-sm text-[#6B655A]">{room.note}</p>
                </div>
                <div className="flex items-center gap-3 text-[13px] text-[#7A7468]">
                  <span className="flex items-center gap-1.5 text-[#1B1A17]">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2 rounded-full bg-[#C97A14] ring-4 ring-[rgba(201,122,20,0.16)]"
                    />
                    live
                  </span>
                  <span className="tabular-nums">
                    {room.seats.filter((seat) => seat.role === "speaker").length} speakers · {room.listeners} listening
                  </span>
                </div>
              </div>

              <div className="relative mt-6 hidden h-[300px] sm:block">
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 top-[52%] h-[46%] w-[54%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-[rgba(27,26,23,0.18)]"
                />
                <div className="absolute left-1/2 top-0 -translate-x-1/2">
                  <SeatMark
                    seat={room.seats[0]}
                    speaking={room.speaking === room.seats[0].name}
                  />
                </div>
                {room.seats[1] && (
                  <div className="absolute left-4 top-1/2 -translate-y-1/2">
                    <SeatMark
                      seat={room.seats[1]}
                      speaking={room.speaking === room.seats[1].name}
                    />
                  </div>
                )}
                {room.seats[2] && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <SeatMark
                      seat={room.seats[2]}
                      speaking={room.speaking === room.seats[2].name}
                    />
                  </div>
                )}
                {room.seats[3] && (
                  <div className="absolute bottom-12 left-1/2 -translate-x-1/2">
                    <SeatMark
                      seat={room.seats[3]}
                      speaking={room.speaking === room.seats[3].name}
                    />
                  </div>
                )}
                <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-2 text-[12px] text-[#7A7468]">
                  <span className="flex -space-x-1.5">
                    {Array.from({ length: Math.min(room.listeners, 5) }).map(
                      (_, i) => (
                        <span
                          key={i}
                          className="inline-block size-5 rounded-full border border-[#F2EFE6] bg-[#DDD6C7]"
                        />
                      ),
                    )}
                  </span>
                  <span className="tabular-nums">
                    +{room.listeners} listening
                    {room.handsRaised > 0
                      ? ` · ${room.handsRaised} hand raised`
                      : ""}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:hidden">
                <div className="flex flex-wrap items-start justify-center gap-x-8 gap-y-4">
                  {room.seats.slice(0, 3).map((seat) => (
                    <SeatMark
                      key={seat.name}
                      seat={seat}
                      speaking={room.speaking === seat.name}
                    />
                  ))}
                </div>
                <p className="text-center text-[12px] tabular-nums text-[#7A7468]">
                  +{room.listeners} listening
                  {room.handsRaised > 0
                    ? ` · ${room.handsRaised} hand raised`
                    : ""}
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-4 border-t border-[rgba(27,26,23,0.12)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] text-[#6B655A]">
                  Listen first. Raise a hand when you want the mic.
                </p>
                <Link
                  href="/login"
                  className="inline-flex w-fit items-center rounded-[10px] bg-[#1B1A17] px-5 py-2.5 text-sm font-medium text-[#F2EFE6] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#000000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C97A14] active:scale-[0.98]"
                >
                  Join this room
                </Link>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </main>

      <section
        id="how"
        className="border-t border-[rgba(242,239,230,0.08)]"
        aria-labelledby="how-title"
      >
        <div className="mx-auto w-full max-w-[1280px] px-6 py-14 lg:px-10 lg:py-20">
          <h2
            id="how-title"
            className="font-[family-name:var(--font-inter)] text-2xl font-medium sm:text-[28px]"
          >
            How a room runs
          </h2>
          <div className="mt-8 grid gap-8 sm:grid-cols-3">
            {steps.map((step) => (
              <div key={step.number}>
                <span className="tabular-nums text-[13px] text-[#6F6A5F]">
                  {step.number}
                </span>
                <h3 className="mt-2 font-[family-name:var(--font-inter)] text-base font-medium">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#A8A294]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[rgba(242,239,230,0.08)]">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-6 py-12 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <div>
            <h2 className="font-[family-name:var(--font-inter)] text-2xl font-medium">
              Tonight&apos;s rooms are live
            </h2>
            <p className="mt-1 text-sm text-[#A8A294]">
              Sign in with Google, pick a film, and listen in.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex w-fit items-center rounded-[10px] bg-[#F2EFE6] px-6 py-3 text-[15px] font-medium text-[#0B0B0C] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#FFFFFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2EFE6] active:scale-[0.98]"
          >
            Join a room
          </Link>
        </div>
      </section>

      <footer className="border-t border-[rgba(242,239,230,0.08)]">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-6 py-6 text-[13px] text-[#6F6A5F] lg:px-10">
          <span>Cinevibe</span>
          <span>Live voice rooms for film clubs</span>
        </div>
      </footer>
    </div>
  );
}
