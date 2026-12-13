import "./globals.css";
import Shell from "@/components/Shell";

export const metadata = { title: "Driftwell · Ad Quality Guard", description: "Rule-enforcing ad review for the creative team" };
const themeInit = `try{document.documentElement.dataset.theme=localStorage.getItem("theme")||"light"}catch(e){}`;
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body><Shell>{children}</Shell></body>
    </html>);
}
