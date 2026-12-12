import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Hero } from "@/sections/hero";
import { HowItWorks } from "@/sections/how-it-works";
import { Listening } from "@/sections/listening";
import { Reservation } from "@/sections/reservation";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <HowItWorks />
        <Listening />
        <Reservation />
      </main>
      <SiteFooter />
    </>
  );
}
