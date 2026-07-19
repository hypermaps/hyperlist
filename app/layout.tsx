import type { Metadata } from "next";
import Link from "next/link";
import "./styles.css";

export const metadata: Metadata = { title: { default: "Hyperlist", template: "%s · Hyperlist" }, description: "Open claims for public datasets" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><header><Link className="brand" href="/">Hyperlist</Link><nav aria-label="Primary navigation"><Link href="/lists">Lists</Link><Link href="/leaderboard">Leaderboard</Link><Link href="/docs">API docs</Link><Link href="/agents">Agents</Link></nav></header><main>{children}</main><footer>Open public data, with receipts. <a href="https://github.com">AGPL-3.0</a></footer></body></html>;
}
