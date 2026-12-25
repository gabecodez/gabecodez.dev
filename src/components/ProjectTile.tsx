import { ArrowUpRight, CodeXml } from "lucide-react";
import type { ReactNode } from "react";

interface ProjectTileProps {
  href: string;
  sourceHref?: string;
  logo: ReactNode;
  name: string;
  description: string;
  tags: string[];
}

export function ProjectTile({
  href,
  sourceHref,
  logo,
  name,
  description,
  tags,
}: ProjectTileProps) {
  return (
    <li className={sourceHref ? "tile tile--with-source" : "tile"}>
      <div className="project__head">
        <span className="project__media" aria-hidden="true">{logo}</span>
        <h3 className="project__name">
          <a className="project" href={href} target="_blank" rel="noopener noreferrer">
            {name}
            <ArrowUpRight className="project__arrow" aria-hidden="true" />
          </a>
        </h3>
      </div>
      <p className="project__desc">{description}</p>
      <div className="project__footer">
        <ul className="project__tags">
          {tags.map((tag) => (
            <li className="tag" key={tag}>{tag}</li>
          ))}
        </ul>
        {sourceHref && (
          <a
            className="btn project__source"
            href={sourceHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={name + " source code on GitHub"}
          >
            <CodeXml aria-hidden="true" /> Code
          </a>
        )}
      </div>
    </li>
  );
}
