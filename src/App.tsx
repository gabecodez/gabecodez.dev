import logo from "./logo.svg";
import chromeG from "./assets/chrome-g.webp";
import sightaiLogo from "./assets/projects/sightai.png";
import researchcodeLogo from "./assets/projects/researchcode.svg";
import uncomanorLogo from "./assets/projects/uncomanor.svg";
import { ProjectTile } from "./components/ProjectTile";
import { PublicationItem } from "./components/PublicationItem";
import { SocialLinks } from "./components/SocialLinks";
import { DesktopWindow } from "./components/DesktopWindow";
import "./index.css";

const publications = [
  {
    href: "https://research.library.kutztown.edu/kuundergrad/4",
    title: "Ein Überblick über den schwäbischen Dialekt in Bayern",
    kind: "Paper & poster",
    venue: "KU Inspires! Undergraduate Research Day",
    year: "2026",
    tags: ["German", "Linguistics"],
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
    <DesktopWindow>
      <nav className="window__nav" aria-label="Portfolio sections">
        <a href="#projects-heading">Projects</a>
        <a href="#publications-heading">Publications</a>
        <a href="#archive-heading">Archive</a>
      </nav>

      <div className="window__body">
        <section className="masthead" aria-labelledby="intro-heading">
          <div className="masthead__text">
            <div className="masthead__identity">
              <img
                className="masthead__logo pixel"
                src={logo}
                alt=""
                width={36}
                height={36}
                draggable={false}
              />
              <p className="masthead__role">Developer · Kutztown, PA</p>
            </div>
            <h1 id="intro-heading" className="masthead__name">
              Gabe Sullivan
            </h1>
            <p className="masthead__bio">
              Servus! I build software and independent web projects, from
              accessibility tools to open-source agentic AI. I also ran The
              Uncomanor, an independent technology and politics publication.
            </p>
            <SocialLinks />
          </div>
          <div className="masthead__art" aria-hidden="true">
            <img
              src={chromeG}
              alt=""
              width={680}
              height={680}
              draggable={false}
            />
          </div>
        </section>

        <section className="block" aria-labelledby="projects-heading">
          <h2 id="projects-heading" className="block__heading">
            Projects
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

        <section className="block" aria-labelledby="publications-heading">
          <h2 id="publications-heading" className="block__heading">
            Publications
          </h2>

          <ul className="pubs">
            {publications.map((publication) => (
              <PublicationItem key={publication.href} {...publication} />
            ))}
          </ul>
        </section>

        <section className="block" aria-labelledby="archive-heading">
          <h2 id="archive-heading" className="block__heading">
            Archive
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
      </footer>
    </DesktopWindow>
  );
}

export default App;
