import { DesktopScrollArea } from "./components/DesktopScrollArea";
import { FileText, GitMerge, ScanBarcode } from "lucide-react";
import logo from "./logo.svg";
import pipshiftLogo from "./assets/projects/pipshift.svg";
import canopyLogo from "./assets/projects/canopy-desk.svg";
import weTimeLogo from "./assets/projects/wetime.png";
import langCentralLogo from "./assets/projects/langcentral.svg";
import lingoTrailLogo from "./assets/projects/lingotrail.png";
import reuseLogo from "./assets/projects/reuse-or-build.svg";
import sightaiLogo from "./assets/projects/sightai.png";
import uncomanorLogo from "./assets/projects/uncomanor.svg";
import { ProjectTile } from "./components/ProjectTile";
import { PublicationItem } from "./components/PublicationItem";
import { SocialLinks } from "./components/SocialLinks";
import { Desktop } from "./components/Desktop";
import "./index.css";

const projects = [
  {
    href: "https://gabecodez.github.io/pipshift/",
    sourceHref: "https://github.com/gabecodez/pipshift",
    logo: <img className="pixel" src={pipshiftLogo} alt="" draggable={false} />,
    name: "Pipshift",
    description: "Talk to your AI coding agents and watch them work in a tiny 3D pixel office.",
    tags: ["Three.js", "Python"],
  },
  {
    href: "https://getcanopydesk.app/",
    sourceHref: "https://github.com/gabecodez/canopy-desk",
    logo: <img src={canopyLogo} alt="" draggable={false} />,
    name: "Canopy Desk",
    description: "Dictate text, launch apps, and control the pointer with offline voice commands.",
    tags: ["Rust", "Accessibility"],
  },
  {
    href: "https://wetime.dev/",
    sourceHref: "https://github.com/gabecodez/wetime",
    logo: <img src={weTimeLogo} alt="" draggable={false} />,
    name: "WeTime",
    description: "See which friends are free now and share when you’re available for up to four hours.",
    tags: ["Flutter", "Firebase"],
  },
  {
    href: "https://langcentral.net/",
    sourceHref: "https://github.com/gabecodez/langcentral",
    logo: <img src={langCentralLogo} alt="" draggable={false} />,
    name: "LangCentral",
    description: "Explore 48 language courses with lessons, a dictionary, and verb drills.",
    tags: ["JavaScript", "Education"],
  },
  {
    href: "https://lingotrail.net/",
    sourceHref: "https://github.com/gabecodez/lingotrail",
    logo: <img src={lingoTrailLogo} alt="" draggable={false} />,
    name: "LingoTrail",
    description: "Practice Spanish and French with short stories, listening exercises, and quizzes.",
    tags: ["JavaScript", "Capacitor"],
  },
  {
    href: "https://gabecodez.github.io/reuse-or-build/",
    sourceHref: "https://github.com/gabecodez/reuse-or-build",
    logo: <img className="project__reuse" src={reuseLogo} alt="" draggable={false} />,
    name: "Reuse or Build",
    description: "Helps coding agents decide when to reuse a library and when to build from scratch.",
    tags: ["Python", "CLI", "AI tooling"],
  },
  {
    href: "https://github.com/gabecodez/stillpatch",
    logo: <GitMerge />,
    name: "Stillpatch",
    description: "Checks four Git revisions for fixes an AI coding agent can reuse.",
    tags: ["Git", "AI tooling", "Testing"],
  },
  {
    href: "https://sightai.dev",
    logo: <img src={sightaiLogo} alt="" draggable={false} />,
    name: "SightAI",
    description: "Describes images for people who are blind or have low vision.",
    tags: ["AI", "Accessibility"],
  },
  {
    href: "https://github.com/gabecodez/opennutrition",
    logo: <ScanBarcode />,
    name: "OpenNutrition",
    description: "Log meals by scanning barcodes or identifying food in photos.",
    tags: ["Flutter", "On-device ML"],
  },
  {
    href: "https://github.com/gabecodez/local-docs",
    logo: <FileText />,
    name: "Local Docs",
    description: "Edit documents offline with autosave, DOCX support, and PDF export.",
    tags: ["TypeScript", "Electron"],
  },
  {
    href: "https://researchcode.io",
    logo: <span className="project__researchcode">R.</span>,
    name: "ResearchCode",
    description: "An open-source project to make AI agents easier to use.",
    tags: ["AI", "Open source"],
  },
  {
    href: "https://uncomanor.com/",
    logo: <img className="project__uncomanor" src={uncomanorLogo} alt="" draggable={false} />,
    name: "The Uncomanor",
    description: "Illustrated lessons on topics from GPS to the Rosetta Stone.",
    tags: ["Education", "React", "TS"],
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
    <Desktop>
      <DesktopScrollArea className="window__body">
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
            <h1 id="intro-heading" className="masthead__name" tabIndex={-1}>
              Gabe Sullivan
            </h1>
            <p className="masthead__role">Developer · Kutztown, PA</p>
            <p className="masthead__bio">
              Servus! I build software and independent web projects, from
              accessibility tools to open-source agentic AI. I also run The
              Uncomanor, an educational site covering science, history,
              technology, politics, and culture.
            </p>
            <SocialLinks />
          </div>
        </section>

        <hr className="groove" />

        <section className="block" aria-labelledby="projects-heading">
          <h2 id="projects-heading" className="block__heading">
            Projects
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
          </h2>

          <ul className="pubs">
            {publications.map((publication) => (
              <PublicationItem
                key={publication.href}
                {...publication}
              />
            ))}
          </ul>
        </section>
      </DesktopScrollArea>

      <footer className="statusbar">
        <span className="statusbar__cell">
          <span>© 2026 Gabe Sullivan</span>
          <a className="gabe-credit" href="https://github.com/gabecodez"><img src="/gabecodez.png" width="24" height="24" alt="" />Made by @gabecodez</a>
        </span>
      </footer>
    </Desktop>
  );
}

export default App;
