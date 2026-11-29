import { SiteHeader } from "@/components/layout/site-header";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `fetch("/api/hub/health").catch(function(){})`,
        }}
      />
      <SiteHeader />
      {children}
    </>
  );
}
