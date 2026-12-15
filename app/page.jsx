import Script from "next/script";
export default function Page() {
  return (
    <>
      <div id="root" />
      <Script src="/app.js" strategy="afterInteractive" />
    </>
  );
}
