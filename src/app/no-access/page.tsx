import { signOutAction } from "@/actions/auth";

export default function NoAccess() {
  return (
    <main className="stack" style={{ placeItems: "center", padding: "20vh 16px" }}>
      <h1 className="h1">This role cannot open any screen</h1><p className="note">Please contact the superadmin.</p>
      <form action={signOutAction}><button className="btn">Signout</button></form>
    </main>
  );
}
