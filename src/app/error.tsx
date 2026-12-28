"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="stack" style={{ placeItems: "center", padding: "20vh 16px" }}>
      <h1 className="h1">Something went wrong</h1><p className="note">Your saved data is safe. Please try again.</p>
      <button type="button" className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
