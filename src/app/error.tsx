"use client";

// a reload asks the server again; "reset" would only show the same failed page
export default function ErrorPage() {
  return (
    <main className="stack" style={{ placeItems: "center", padding: "20vh 16px" }}>
      <h1 className="h1">Something went wrong</h1><p className="note">Your saved data is safe. Please try again.</p>
      <button type="button" className="btn" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}
