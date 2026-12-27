import { SponsorRail, SpotlightPill, type Sponsor } from "@kitze/sponsors-react";
import { useEffect, useState } from "react";
import { SPONSOR } from "./route";

const FEED = "https://www.kitze.io/api/sponsors";
const REF = "moodbots";
/** The cards in the site's own gray; the one free slot keeps the sponsors' yellow. */
const CARD = "#1f1f1f";

let feed: Promise<Sponsor[]> | undefined;

/** The live list from kitze.io, asked for once per visit. Without an answer it is empty and nothing shows. */
function sponsorsNow(): Promise<Sponsor[]> {
  feed ??= fetch(FEED, { signal: AbortSignal.timeout(8000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((data: { sponsors?: Sponsor[] } | null) => (Array.isArray(data?.sponsors) ? data.sponsors.map((sponsor) => ({ ...sponsor, accent: CARD })) : []))
    .catch(() => []);
  return feed;
}

function useSponsors(): Sponsor[] {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  useEffect(() => {
    let mounted = true;
    void sponsorsNow().then((list) => mounted && setSponsors(list));
    return () => {
      mounted = false;
    };
  }, []);
  return sponsors;
}

/** Everyone gets the first place in turn, a day each. */
const today = () => Math.floor(Date.now() / 86_400_000);

/** One sponsor, in the header. */
export function SponsorPill() {
  const sponsors = useSponsors();
  if (sponsors.length === 0) return null;
  return <SpotlightPill className="sponsor-pill" sponsor={sponsors[today() % sponsors.length]} label="Sponsor" refTag={REF} />;
}

/** All of them, under a page. */
export function Sponsors() {
  const sponsors = useSponsors();
  if (sponsors.length === 0) return null;
  return (
    <section className="page sponsors">
      <h2>Sponsors</h2>
      <SponsorRail sponsors={sponsors} orientation="horizontal" offset={today()} refTag={REF} advertiseHref={SPONSOR} />
    </section>
  );
}
