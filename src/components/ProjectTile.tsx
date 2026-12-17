import { ArrowUpRight, type LucideIcon } from "lucide-react";

interface ProjectTileProps {
  /** Full URL of the project site. */
  href: string;
  /** Logo image URL (SVG/PNG). */
  logoSrc?: string;
  icon?: LucideIcon;
  sourceHref?: string;
  /** Visible project name, e.g. "SightAI". */
  name: string;
  /** One or two sentences on what the project is. */
  description: string;
  /** Short category labels shown as chips. */
  tags?: string[];
  /** Optional date range for archived work. */
  year?: string;
  /** Lay the card out as a full-width row instead of a grid card. */
  wide?: boolean;
}

/** A beveled project card: logo banner, name, description and tags. */
export function ProjectTile({
  href,
  logoSrc,
  icon: Icon,
  sourceHref,
  name,
  description,
  tags,
  year,
  wide,
}: ProjectTileProps) {
  return (
    <li className={"tile" + (wide ? " tile--wide" : "") + (sourceHref ? " tile--with-source" : "")}>
      <a
        className={wide ? "project project--row" : "project"}
        href={href}
        tabIndex={0}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="project__media">
          {logoSrc ? (
            <img className="project__logo" src={logoSrc} alt="" draggable={false} />
          ) : Icon ? (
            <Icon className="project__symbol" aria-hidden="true" strokeWidth={1.65} />
          ) : null}
        </span>

        <div className="project__body">
          <div className="project__head">
            <h3 className="project__name">{name}</h3>
            <ArrowUpRight
              className="project__arrow"
              aria-hidden="true"
              strokeWidth={2.25}
            />
          </div>

          {year ? <p className="project__year">{year}</p> : null}

          <p className="project__desc">{description}</p>

          {tags?.length ? (
            <ul className="project__tags">
              {tags.map((tag) => (
                <li className="tag" key={tag}>
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </a>
      {sourceHref ? (
        <a className="project__source" href={sourceHref} tabIndex={0} target="_blank"
          rel="noopener noreferrer" aria-label={name + " source code on GitHub"}>
          Source on GitHub <ArrowUpRight aria-hidden="true" size={13} />
        </a>
      ) : null}
    </li>
  );
}
