import Link from "next/link";

export default function NotFound() {
  return <main className="stack" style={{ placeItems: "center", padding: "20vh 16px" }}><h1 className="h1">This page does not exist</h1><Link className="btn" href="/">Go to the start</Link></main>;
}
