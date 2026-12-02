import type { Metadata, Viewport } from "next"
import "@fontsource/plus-jakarta-sans/500.css"
import "@fontsource/plus-jakarta-sans/600.css"
import "@fontsource/plus-jakarta-sans/700.css"
import "@fontsource/plus-jakarta-sans/800.css"
import "./globals.css"
import { Toaster } from "@/components/ui/sonner"

export const metadata: Metadata = {
  title: "Clock'd",
  description: "Log your week. Press Send. Done.",
  // the favicon comes from app/icon.svg (Next's file convention)
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { title: "Clock'd", statusBarStyle: "default" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f1f4" },
    { media: "(prefers-color-scheme: dark)", color: "#14122a" },
  ],
}

// Soft light by day, Soft dark when the device is dark (like Grid's "Soft, match my device"). Applied before paint.
const MODE_SCRIPT = `(function(){try{var q=matchMedia("(prefers-color-scheme: dark)");var a=function(){document.documentElement.classList.toggle("dark",q.matches)};a();q.addEventListener("change",a)}catch(e){}})();`

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
      </head>
      <body>
        {children}
        <Toaster position="bottom-center" duration={2500} />
      </body>
    </html>
  )
}
