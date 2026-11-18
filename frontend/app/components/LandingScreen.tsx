"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";

const rooms = [
  {
    film: "The Salt Hours",
    note: "on endings and last shots",
    host: "Mara Voss",
    speakers: 3,
    listeners: 11,
  },
  {
    film: "A Season in 16mm",
    note: "grain, memory, and the print",
    host: "Ilya Renner",
    speakers: 2,
    listeners: 7,
  },
  {
    film: "Midnight Reel",
    note: "the best scene you saw this week",
    host: "Noor Haddad",
    speakers: 4,
    listeners: 16,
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

export function LandingScreen() {
  const reduceMotion = useReducedMotion();
  const entrance = reduceMotion
    ? {}
    : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#F2EFE6]">
      <header className="mx-auto flex h-20 w-full max-w-[1280px] items-center justify-between px-6 lg:px-10">
        <Link href="/" className="text-lg font-medium tracking-normal">
          Cinevibe
        </Link>
        <nav className="flex items-center gap-6 text-sm text-[#A8A294]">
          <a href="#how" className="transition-colors hover:text-[#F2EFE6]">
            How it works
          </a>
          <Link href="/login" className="transition-colors hover:text-[#F2EFE6]">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1280px] px-6 pb-20 pt-10 lg:px-10 lg:pb-28 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <motion.div {...entrance} transition={{ duration: 0.5, ease: "easeOut" }}>
            <h1 className="max-w-xl font-[family-name:var(--font-inter)] text-4xl font-medium leading-[1.06] sm:text-5xl lg:text-[56px]">
              Live voice rooms for film clubs
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-[#A8A294]">
              Join a room tonight. Listen first, raise a hand, and speak when the
              master gives you the mic.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/login"
                className="inline-flex items-center rounded-[10px] bg-[#F2EFE6] px-6 py-3 text-[15px] font-medium text-[#0B0B0C] transition-colors hover:bg-[#FFFFFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2EFE6]"
              >
                Join a room
              </Link>
              <a
                href="#how"
                className="text-sm text-[#A8A294] transition-colors hover:text-[#F2EFE6]"
              >
                How a room runs
              </a>
            </div>
          </motion.div>

          <motion.div
            {...entrance}
            transition={{ duration: 0.6, delay: 0.08, ease: "easeOut" }}
            className="rounded-[22px] border border-[rgba(242,239,230,0.10)] bg-[#17171A] p-2 shadow-[0_28px_90px_rgba(0,0,0,0.5)]"
          >
            <div className="rounded-[16px] bg-[#F2EFE6] px-6 pb-2 pt-5 text-[#1B1A17]">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-[family-name:var(--font-inter)] text-lg font-medium">
                  On air tonight
                </h2>
                <span className="tabular-nums text-[13px] text-[#7A7468]">
                  {rooms.length} rooms
                </span>
              </div>

              <ul className="mt-3">
                {rooms.map((room, index) => (
                  <li
                    key={room.film}
                    className={
                      index === 0
                        ? "-mx-3 rounded-lg bg-[#E7E1D3] px-3"
                        : "border-t border-[rgba(27,26,23,0.12)]"
                    }
                  >
                    <div className="flex items-center justify-between gap-4 py-4">
                      <div className="min-w-0">
                        <p className="truncate text-lg font-medium">{room.film}</p>
                        <p className="mt-0.5 truncate text-sm text-[#6B655A]">
                          {room.note}
                        </p>
                        <p className="mt-2 truncate text-[13px] tabular-nums text-[#7A7468]">
                          {room.host} · {room.speakers} speakers · {room.listeners} listening
                        </p>
                      </div>
                      <Link
                        href="/login"
                        className="flex shrink-0 items-center gap-2 text-sm font-medium text-[#1B1A17] transition-colors hover:text-[#000000]"
                      >
                        <span
                          aria-hidden="true"
                          className="inline-block size-2 rounded-full bg-[#C97A14] ring-4 ring-[rgba(201,122,20,0.16)]"
                        />
                        Join
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </main>

      <section
        id="how"
        className="border-t border-[rgba(242,239,230,0.08)]"
        aria-labelledby="how-title"
      >
        <div className="mx-auto w-full max-w-[1280px] px-6 py-16 lg:px-10 lg:py-24">
          <h2 id="how-title" className="font-[family-name:var(--font-inter)] text-2xl font-medium sm:text-[28px]">
            How a room runs
          </h2>
          <div className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-8">
            {steps.map((step) => (
              <div key={step.number}>
                <span className="tabular-nums text-[13px] text-[#6F6A5F]">
                  {step.number}
                </span>
                <h3 className="mt-2 font-[family-name:var(--font-inter)] text-base font-medium">{step.title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#A8A294]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[rgba(242,239,230,0.08)]">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-6 py-14 sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <div>
            <h2 className="font-[family-name:var(--font-inter)] text-2xl font-medium">Tonight&apos;s rooms are live</h2>
            <p className="mt-1 text-sm text-[#A8A294]">
              Sign in with Google, pick a film, and listen in.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex w-fit items-center rounded-[10px] bg-[#F2EFE6] px-6 py-3 text-[15px] font-medium text-[#0B0B0C] transition-colors hover:bg-[#FFFFFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2EFE6]"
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
