import { FileText, GitMerge, ScanBarcode } from "lucide-react";
import logo from "./logo.svg";
import langcentralLogo from "./assets/projects/langcentral.svg";
import sightaiLogo from "./assets/projects/sightai.png";
import researchcodeLogo from "./assets/projects/researchcode.svg";
import uncomanorLogo from "./assets/projects/uncomanor.svg";
import { ProjectTile } from "./components/ProjectTile";
import { PublicationItem } from "./components/PublicationItem";
import { SocialLinks } from "./components/SocialLinks";
import { DesktopWindow } from "./components/DesktopWindow";
import "./index.css";

const projects = [
  {
    href: "https://gabecodez.github.io/langcentral/",
    sourceHref: "https://github.com/gabecodez/langcentral-web",
    logoSrc: langcentralLogo,
    name: "LangCentral",
    description: "Rebuilt a PHP/MySQL learning site as a self-hostable web app with 40 lessons in four languages, interactive quizzes, and a German verb trainer.",
    tags: ["JavaScript", "Education", "Open source"],
  },
  {
    href: "https://github.com/gabecodez/stillpatch",
    icon: GitMerge,
    name: "Stillpatch",
    description: "An AI coding harness that checks behavior across four Git revisions, then verifies a smaller patch when upstream work has already solved part of the task.",
    tags: ["Git", "AI tooling", "Testing"],
  },
  {
    href: "https://sightai.dev",
    logoSrc: sightaiLogo,
    name: "SightAI",
    description: "AI-powered image descriptions that help people with visual impairments better understand their surroundings.",
    tags: ["AI", "Accessibility"],
  },
  {
    href: "https://github.com/gabecodez/opennutrition",
    icon: ScanBarcode,
    name: "OpenNutrition",
    description: "A Flutter food diary with Open Food Facts barcode lookup, on-device photo labeling, and local storage for nutrition logs.",
    tags: ["Flutter", "On-device ML"],
  },
  {
    href: "https://github.com/gabecodez/local-docs",
    icon: FileText,
    name: "Local Docs",
    description: "A local-first Electron document editor with autosave, DOCX import and export, and PDF export.",
    tags: ["TypeScript", "Electron", "Local-first"],
  },
  {
    href: "https://researchcode.io",
    logoSrc: researchcodeLogo,
    name: "ResearchCode",
    description: "Open-source agentic AI, built to lower the technical barrier to working with AI agents.",
    tags: ["AI", "Open source"],
  },
];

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
              Servus! I build software and independent web projects, from
              accessibility tools to open-source agentic AI. I also ran The
              Uncomanor, an independent technology and politics publication.
            </p>
            <SocialLinks />
          </div>
        </section>

        <hr className="groove" />

        <section className="block" aria-labelledby="projects-heading">
          <h2 id="projects-heading" className="block__heading">
            Projects
            <span className="block__count">{String(projects.length).padStart(2, "0")}</span>
          </h2>

          <ul className="tiles">
            {projects.map((project) => (
              <ProjectTile key={project.name} {...project} />
            ))}
          </ul>
        </section>

        <hr className="groove" />

        <section className="block" aria-labelledby="publications-heading">
          <h2 id="publications-heading" className="block__heading">
            Publications
            <span className="block__count">02</span>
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
      </footer>
    </DesktopWindow>
  );
}

export default App;
