import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useEffect } from "react";
import { BrandMark } from "./BrandMark";
import { useAuth } from "../lib/auth-context";
import { Button } from "./ui/button";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8999";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.14 14.68 3.2 12.17 3.2 7.22 3.2 3.2 7.22 3.2 12.55s4.02 9.35 8.97 9.35c5.18 0 8.61-3.64 8.61-8.77 0-.59-.07-1.36-.17-2.03Z"
      />
    </svg>
  );
}

export function LoginScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard");
      return;
    }

    const token = searchParams.get("token");
    if (token) {
      fetch(`${API_BASE}/api/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((data) => {
          login(token, data.user);
          navigate("/dashboard");
        })
        .catch(() => {
          navigate("/login");
        });
    }
  }, [searchParams, navigate, login, isAuthenticated]);

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE}/api/auth/google`;
  };

  if (isAuthenticated) return null;

  return (
    <div className="grid h-full w-full grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] bg-background">
      {/* Left: Matte projection-black editorial panel (desktop) */}
      <aside className="hidden lg:flex flex-col justify-between bg-slate-surface text-slate-foreground p-12 border-r border-border">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight w-fit"
        >
          <BrandMark className="size-5 text-slate-foreground" />
          <span>Cinevibe</span>
        </Link>

        <div className="max-w-md space-y-5">
          <h2 className="text-4xl font-semibold tracking-[-0.03em] leading-[1.06] text-slate-foreground">
            A quiet room after the credits.
          </h2>
          <p className="text-[15px] leading-relaxed text-[#b8bec6]">
            Each room centers on a film. Enter as a listener, follow the
            conversation, and raise a hand when you want the floor.
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-6 border-t border-white/15 pt-6 font-mono text-xs">
          <div>
            <dt className="text-[#848b94]">01</dt>
            <dd className="mt-1.5 font-sans text-sm text-slate-foreground">
              Listen first
            </dd>
          </div>
          <div>
            <dt className="text-[#848b94]">02</dt>
            <dd className="mt-1.5 font-sans text-sm text-slate-foreground">
              Raise a hand
            </dd>
          </div>
          <div>
            <dt className="text-[#848b94]">03</dt>
            <dd className="mt-1.5 font-sans text-sm text-slate-foreground">
              Take the mic
            </dd>
          </div>
        </dl>
      </aside>

      {/* Right: Baryta-paper admission column */}
      <div className="flex flex-col justify-between h-full px-6 py-6 sm:px-12 sm:py-8 overflow-y-auto">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-4" />
            <span>Back</span>
          </Link>
          <Link
            to="/"
            className="inline-flex lg:hidden items-center gap-2 text-base font-semibold tracking-tight text-foreground"
          >
            <BrandMark className="size-5 text-foreground" />
            <span>Cinevibe</span>
          </Link>
        </div>

        <main
          id="main-content"
          className="mx-auto w-full max-w-sm py-12"
        >
          <div className="border border-border bg-card p-8 rounded-md">
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
              Sign in to Cinevibe
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Use your Google account to join live film discussions or open a
              room of your own.
            </p>

            <Button
              size="lg"
              onClick={handleGoogleLogin}
              className="mt-7 w-full gap-2.5 cursor-pointer"
            >
              <GoogleMark />
              <span>Continue with Google</span>
            </Button>

            <p className="mt-6 border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
              By continuing, you agree to Cinevibe&apos;s Terms &amp; Privacy.
            </p>
          </div>
        </main>

        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span>ADMISSION · OPEN</span>
          <span>GOOGLE OAUTH 2.0</span>
        </div>
      </div>
    </div>
  );
}
