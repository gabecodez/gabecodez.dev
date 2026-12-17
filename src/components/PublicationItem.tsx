import { ArrowUpRight } from "lucide-react";

interface PublicationItemProps {
  /** Full URL of the publication record. */
  href: string;
  /** Publication title, in its original language. */
  title: string;
  /** Format, e.g. "Paper" or "Poster". */
  kind: string;
  /** Event or journal the work appeared in. */
  venue: string;
  /** Year of publication. */
  year: string;
  /** Short subject labels. */
  tags: string[];
}

/** A row in the publications list. */
export function PublicationItem({
  href,
  title,
  kind,
  venue,
  year,
  tags,
}: PublicationItemProps) {
  return (
    <li className="pub-item">
      <a
        className="pub"
        href={href}
        tabIndex={0}
        target="_blank"
        rel="noopener noreferrer"
      >
        <div className="pub__body">
          <span className="pub__title">{title}</span>
          <div className="pub__details">
            <span className="pub__meta">
              {kind} · {venue}, {year}
            </span>
            <ul className="pub__tags">
              {tags.map((tag) => (
                <li className="tag" key={tag}>
                  {tag}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <ArrowUpRight
          className="pub__arrow"
          aria-hidden="true"
          strokeWidth={2.25}
        />
      </a>
    </li>
  );
}
