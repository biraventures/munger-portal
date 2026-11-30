import { SiteHeader } from "@/components/site-header";
import { LeadersBand } from "@/components/leaders-band";
import { Hero } from "@/components/hero";
import { Stats } from "@/components/stats";
import { About } from "@/components/about";
import { Services } from "@/components/services";
import { Contact } from "@/components/contact";
import { SiteFooter } from "@/components/site-footer";

export default function Home() {
  return (
    <div id="top">
      <LeadersBand />
      <SiteHeader />
      <main>
        <Hero />
        <Stats />
        <About />
        <Services />
        <Contact />
      </main>
      <SiteFooter />
    </div>
  );
}
