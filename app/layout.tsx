import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "TrendAgency Daily Hours",
  description: "Daily project hours for the TrendAgency social media team"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="app-root">
          <header className="ta-header">
            <div className="ta-header-inner">
              <div className="ta-logo-mark">TA</div>
              <div className="ta-header-text">
                <span className="ta-header-title">TrendAgency</span>
                <span className="ta-header-subtitle">Daily Hours Tracker</span>
              </div>
            </div>
          </header>
          <main className="app-main">
            <div className="max-w-4xl mx-auto py-8 px-4">
              {children}
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
