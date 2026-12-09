"use client";

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark / light mode"
      className="no-print grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-lg transition hover:scale-105"
    >
      <span className="hidden dark:inline" aria-hidden>
        ☀️
      </span>
      <span className="dark:hidden" aria-hidden>
        🌙
      </span>
    </button>
  );
}
