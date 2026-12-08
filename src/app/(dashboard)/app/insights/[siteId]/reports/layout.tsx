"use client";

import Header from "@/src/ui/components/layout/Header";

/** Every Reports screen of a website: the app's top bar, then the page's column, as the other sections draw them. */
export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <div className="flex flex-col gap-6 pb-8">{children}</div>
    </>
  );
}
