import "./globals.css";
import Shell from "@/components/Shell";

export const metadata = { title: "Driftwell · Ad Quality Guard", description: "Rule-enforcing ad review for the creative team" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Shell>{children}</Shell></body></html>;
}
