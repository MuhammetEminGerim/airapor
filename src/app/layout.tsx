import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from 'sonner';
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";
import "./landing-preview.css";

const geistSans = localFont({
  src: [
    { path: "../../public/fonts/Roboto-Regular.ttf", weight: "400" },
    { path: "../../public/fonts/Roboto-Bold.ttf", weight: "700" },
  ],
  variable: "--font-geist-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "İSG Saha Asistanı | Yapay Zeka Destekli Saha Denetimi ve Raporlama",
  description: "Şantiye ve işletmeler için 6331 sayılı kanuna ve Yapı İşlerinde İSG Yönetmeliğine uygun yapay zeka destekli saha denetim ve raporlama platformu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} antialiased`}
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="class"
          forcedTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
