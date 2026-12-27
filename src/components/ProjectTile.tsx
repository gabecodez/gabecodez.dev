import { ArrowUpRight, Star } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { GitHubIcon } from "./SocialLinks";

// Keep the links useful during a GitHub outage or rate limit.
const fallbackStars: Record<string, number> = {
  pipshift: 0,
  "canopy-desk": 1,
  wetime: 1,
  "reuse-or-build": 0,
  langcentral: 1,
  lingotrail: 1,
};

// Share one public API request across all cards and React remounts.
let starRequest: Promise<Record<string, number>> | undefined;
async function loadStars() {
  const response = await fetch("https://api.github.com/users/gabecodez/repos?per_page=100", {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) return fallbackStars;
  const counts = { ...fallbackStars };
  for (const { name, stargazers_count } of await response.json()) {
    if (Number.isSafeInteger(stargazers_count) && stargazers_count >= 0) {
      counts[name] = stargazers_count;
    }
  }
  return counts;
}

function RepositoryLink({ href, name }: { href: string; name: string }) {
  const [counts, setCounts] = useState(fallbackStars);
  useEffect(() => {
    starRequest ??= loadStars().catch(() => fallbackStars);
    starRequest.then(setCounts);
  }, []);
  const stars = counts[href.split("/").at(-1)!];
  const count = stars?.toLocaleString("en-US");
  const label = stars == null ? "" : `, ${count} ${stars === 1 ? "star" : "stars"}`;
  return (
    <a
      className="project__source"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name} on GitHub${label}`}
      title={`View ${name} on GitHub`}
    >
      <GitHubIcon />
      {stars != null && <><Star size={14} aria-hidden="true" />{count}</>}
    </a>
  );
}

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
        {sourceHref && <RepositoryLink href={sourceHref} name={name} />}
      </div>
    </li>
  );
}
