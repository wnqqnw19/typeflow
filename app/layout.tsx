import "./globals.css";
import type { ReactNode } from "react";
export const metadata = {
  title: "TypeFlow | English typing practice",
  description: "Build speed and accuracy with daily English typing practice.",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
