import type { Metadata, Viewport } from "next";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-700.css";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import "./globals.css";
import { APP_NAME } from "@/config/app";
import { UIProvider } from "@/components/ui";

export const metadata: Metadata = { title: { default: APP_NAME, template: `%s | ${APP_NAME}` }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  // a page translated by the browser keeps showing old numbers after a change, and the system is English only
  return <html lang="en" translate="no" className="notranslate"><body><UIProvider>{children}</UIProvider></body></html>;
}
