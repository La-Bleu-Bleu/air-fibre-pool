import type { Metadata, Viewport } from "next";
import { Noto_Sans_Sinhala, Noto_Sans_Tamil, Poppins } from "next/font/google";
import { Suspense } from "react";
import { ViewerBar } from "@/components/app-chrome";
import { EmbedBridge } from "@/components/embed-bridge";
import "./globals.css";

const sinhala = Noto_Sans_Sinhala({ variable: "--font-sinhala", subsets: ["sinhala"], preload: false });
const tamil = Noto_Sans_Tamil({ variable: "--font-tamil", subsets: ["tamil"], preload: false });
// MyDialog's typeface (see globals.css)
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "MyDialog prototype",
  description: "Share one 5G data pool across your Air Fibre home and your family's Dialog lines.",
  appleWebApp: { capable: true, title: "Air Fibre", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#6d1b5f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const EMBED_SCRIPT = `try{var p=location.pathname;
if(self!==top){document.documentElement.dataset.embed='mydialog';if(p==='/login')top.location.replace('/login')}
else if(p==='/dia')location.replace('/?open=dia')
else if(!/^\\/(login|privacy|admin|spot|check)(\\/|$)/.test(p))location.replace('/?open=airfibre&path='+encodeURIComponent(p+location.search))}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${sinhala.variable} ${tamil.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/*
          Air Fibre lives inside the MyDialog home (/), opened from its tile in a frame. Before first paint:
          - in the frame, mark it so MyDialog's bar takes over, and send a sign-in page out to the whole window;
          - opened on its own, go to MyDialog with this page open in Air Fibre (/dia: MyDialog's DIA). Sign-in, privacy, admin, and
            SpotFinder and the coverage check (public, e.g. from the QR code on the box) still open on their own.
        */}
        <script dangerouslySetInnerHTML={{ __html: EMBED_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        {/* Phone-width column: the product is a mobile app, shown as a web app for now. */}
        <div className="relative mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-background sm:shadow-[0_0_0_1px_var(--border)]">
          <Suspense fallback={null}>
            <ViewerBar />
          </Suspense>
          {/* No tab bar: inside MyDialog, its bottom bar and Back take over, and Air Fibre's home has shortcuts, as in 5G Boosters.
              The bottom padding leaves room for MyDialog's floating DIA button. */}
          <main className="flex-1 pb-24">{children}</main>
          <EmbedBridge />
        </div>
      </body>
    </html>
  );
}
