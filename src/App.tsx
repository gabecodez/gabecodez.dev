import logo from "./logo.svg";
import sightaiLogo from "./assets/projects/sightai.png";
import researchcodeLogo from "./assets/projects/researchcode.svg";
import uncomanorLogo from "./assets/projects/uncomanor.svg";
import { ProjectTile } from "./components/ProjectTile";
import { PublicationItem } from "./components/PublicationItem";
import { SocialLinks } from "./components/SocialLinks";
import "./index.css";

const publications = [
  {
    href: "https://research.library.kutztown.edu/kuundergrad/4",
    title: "Ein Überblick über den schwäbischen Dialekt in Bayern",
    kind: "Paper",
    venue: "KU Inspires! Undergraduate Research Day",
    year: "2026",
    tags: ["German", "Linguistics"],
  },
  {
    href: "https://research.library.kutztown.edu/researchday/2026/posters/3",
    title: "German Language and Dialects in the Bavarian-Swabian Region",
    kind: "Poster",
    venue: "KU Inspires! Undergraduate Research Day",
    year: "2026",
    tags: ["German", "Dialects"],
  },
  {
    href: "https://research.library.kutztown.edu/researchday/2026/posters/2",
    title: "Kafka's The Metamorphosis",
    kind: "Poster",
    venue: "KU Inspires! Undergraduate Research Day",
    year: "2026",
    tags: ["German", "Literature"],
  },
];

export function App() {
  return (
    <div className="desktop">
      <main className="window" aria-label="Gabe Sullivan's portfolio">
        <header className="window__bar">
          <span className="window__title">
            <img
              className="window__icon pixel"
              src={logo}
              alt=""
              width={16}
              height={16}
              draggable={false}
            />
            gabecodez.dev
          </span>
          <span className="window__controls" aria-hidden="true">
            <span className="window__control window__control--min" />
            <span className="window__control window__control--max" />
            <span className="window__control window__control--close">×</span>
          </span>
        </header>

        <div className="window__body">
          <section className="masthead" aria-labelledby="intro-heading">
            <img
              className="masthead__logo pixel"
              src={logo}
              alt="Gabe Sullivan's pixel-art avatar"
              width={96}
              height={96}
              draggable={false}
            />

            <div className="masthead__text">
              <h1 id="intro-heading" className="masthead__name">
                Gabe Sullivan
              </h1>
              <p className="masthead__role">Developer · Kutztown, PA</p>
              <p className="masthead__bio">
                Servus! I build AI-powered tools and independent web projects,
                from accessibility software to open-source agentic AI. I also ran
                The Uncomanor, an independent technology and politics
                publication.
              </p>
              <SocialLinks />
            </div>
          </section>

          <hr className="groove" />

          <section className="block" aria-labelledby="projects-heading">
            <h2 id="projects-heading" className="block__heading">
              Projects
              <span className="block__count">02</span>
            </h2>

            <ul className="tiles">
              <ProjectTile
                href="https://sightai.dev"
                logoSrc={sightaiLogo}
                name="SightAI"
                description="AI-powered image descriptions that help people with visual impairments better understand their surroundings."
                tags={["AI", "Accessibility"]}
              />
              <ProjectTile
                href="https://researchcode.io"
                logoSrc={researchcodeLogo}
                name="ResearchCode"
                description="Open-source agentic AI, built to lower the technical barrier to working with AI agents."
                tags={["AI", "Open source"]}
              />
            </ul>
          </section>

          <hr className="groove" />

          <section className="block" aria-labelledby="publications-heading">
            <h2 id="publications-heading" className="block__heading">
              Publications
              <span className="block__count">03</span>
            </h2>

            <ul className="pubs">
              {publications.map((publication, i) => (
                <PublicationItem
                  key={publication.href}
                  index={String(i + 1).padStart(2, "0")}
                  {...publication}
                />
              ))}
            </ul>
          </section>

          <hr className="groove" />

          <section className="block" aria-labelledby="archive-heading">
            <h2 id="archive-heading" className="block__heading">
              Archive
              <span className="block__count">01</span>
            </h2>

            <ul className="tiles">
              <ProjectTile
                wide
                href="https://uncomanor.com"
                logoSrc={uncomanorLogo}
                name="The Uncomanor"
                description="A technology and politics publication with news, analysis and opinion, written and run independently."
                tags={["Publishing", "Editorial"]}
                year="2020 – 2022"
              />
            </ul>
          </section>
        </div>

        <footer className="statusbar">
          <span className="statusbar__cell statusbar__cell--grow">
            © 2026 Gabe Sullivan
          </span>
          <span className="statusbar__cell">Kutztown, PA</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
