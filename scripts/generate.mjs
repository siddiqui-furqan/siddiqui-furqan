import fs from "node:fs";
import path from "node:path";

const TOKEN = process.env.GITHUB_TOKEN;
const USERNAME = process.env.GITHUB_USERNAME;

if (!TOKEN || !USERNAME) {
  console.error("Missing GITHUB_TOKEN or GITHUB_USERNAME");
  process.exit(1);
}

const esc = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const fmtNum = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));

const query = `
query($login: String!) {
  user(login: $login) {
    name
    login
    bio
    location
    company
    websiteUrl
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount
      nodes {
        name
        description
        url
        stargazerCount
        primaryLanguage { name color }
        languages(first: 5, orderBy: {field: SIZE, direction: DESC}) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays { contributionCount date }
        }
      }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ query, variables: { login: USERNAME } }),
});

const { data, errors } = await res.json();
if (errors) {
  console.error(errors);
  process.exit(1);
}

const user = data.user;
const name = user.name || user.login;
const initials = name
  .split(" ")
  .filter(Boolean)
  .map((w) => w[0])
  .join("")
  .slice(0, 2)
  .toUpperCase();

const repos = user.repositories.nodes;
const topRepos = repos.slice(0, 7);
const featured = repos.slice(0, 6);
const topLang = topRepos[0]?.primaryLanguage?.name || "CODE";

// Aggregate languages across all non-fork repos
const langMap = {};
for (const r of repos) {
  for (const edge of r.languages.edges) {
    const { name: lName, color } = edge.node;
    if (!langMap[lName]) langMap[lName] = { size: 0, color: color || "#3b82f6" };
    langMap[lName].size += edge.size;
  }
}
const totalLangSize = Object.values(langMap).reduce((a, b) => a + b.size, 0) || 1;
const topLangs = Object.entries(langMap)
  .sort((a, b) => b[1].size - a[1].size)
  .slice(0, 5)
  .map(([lName, info]) => ({
    name: lName,
    color: info.color,
    pct: Math.max(1, Math.round((info.size / totalLangSize) * 100)),
  }));

// Contributions & Streaks
const cal = user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map((w) =>
  w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0)
);
const maxWeek = Math.max(...weeks, 1);

const allDays = cal.weeks.flatMap((w) => w.contributionDays);
let longestStreak = 0;
let tempStreak = 0;
for (const d of allDays) {
  if (d.contributionCount > 0) {
    tempStreak++;
    if (tempStreak > longestStreak) longestStreak = tempStreak;
  } else {
    tempStreak = 0;
  }
}
let currentStreak = 0;
for (let i = allDays.length - 1; i >= 0; i--) {
  if (allDays[i].contributionCount > 0) currentStreak++;
  else if (i < allDays.length - 1) break;
}

const STYLES = `<defs><style>
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  .sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
</style></defs>`;

const reelSpokes = (cx, cy) => `
  <g>
    <circle cx="${cx}" cy="${cy}" r="18" fill="#1c2331" stroke="#f4f1ea" stroke-width="2.5" />
    <circle cx="${cx}" cy="${cy}" r="6" fill="#0f141d" />
    <line x1="${cx}" y1="${cy - 18}" x2="${cx}" y2="${cy - 7}" stroke="#f4f1ea" stroke-width="2" />
    <line x1="${cx}" y1="${cy + 7}" x2="${cx}" y2="${cy + 18}" stroke="#f4f1ea" stroke-width="2" />
    <line x1="${cx - 18}" y1="${cy}" x2="${cx - 7}" y2="${cy}" stroke="#f4f1ea" stroke-width="2" />
    <line x1="${cx + 7}" y1="${cy}" x2="${cx + 18}" y2="${cy}" stroke="#f4f1ea" stroke-width="2" />
    <animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="4s" repeatCount="indefinite" />
  </g>`;

// 1. hero-cassette.svg
const tracklistRows = topRepos
  .map((r, i) => {
    const y = 84 + i * 28;
    const num = String(i + 1).padStart(2, "0");
    return `<text x="466" y="${y}" fill="#6b7280">${num}</text>
            <text x="500" y="${y}" fill="#f9fafb" font-weight="600">${esc(r.name.slice(0, 26))}</text>
            <text x="850" y="${y}" text-anchor="end" fill="#9ca3af">★ ${fmtNum(r.stargazerCount)}</text>`;
  })
  .join("");

const eq52Bars = weeks
  .slice(-45)
  .map((count, i) => {
    const ratio = count / maxWeek;
    const baseH = Math.max(12, Math.round(ratio * 82));
    const bounceH = Math.min(88, baseH + 14 + ((i * 7) % 16));
    const yBase = 390 - baseH;
    const yBounce = 390 - bounceH;
    const x = 44 + i * 18;
    const dur = (0.8 + (i % 5) * 0.18).toFixed(2);
    const op = (0.45 + ratio * 0.55).toFixed(2);
    return `<rect x="${x}" y="${yBase}" width="12" height="${baseH}" rx="2" fill="#3b82f6" opacity="${op}">
      <animate attributeName="height" values="${baseH};${bounceH};${baseH}" dur="${dur}s" repeatCount="indefinite" />
      <animate attributeName="y" values="${yBase};${yBounce};${yBase}" dur="${dur}s" repeatCount="indefinite" />
    </rect>`;
  })
  .join("");

const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 440" width="900" height="440">
  ${STYLES}
  <rect width="900" height="440" rx="14" fill="#121721" />
  <rect x="44" y="34" width="380" height="236" rx="12" fill="#1c2331" stroke="#2d3748" stroke-width="1.5" />
  <rect x="64" y="52" width="340" height="22" rx="4" fill="#3b82f6" />
  <text x="76" y="67" class="mono" font-size="11" font-weight="700" fill="#ffffff" letter-spacing="1.2">SIDE A  ·  ${esc(topLang.toUpperCase())}</text>
  <rect x="64" y="74" width="340" height="70" fill="#f4f1ea" />
  <text x="80" y="104" class="sans" font-size="22" font-weight="800" fill="#111827">${esc(name)}</text>
  <text x="80" y="126" class="mono" font-size="12" fill="#6b7280">Greatest Hits ${new Date().getFullYear()}</text>
  <rect x="64" y="152" width="340" height="62" rx="6" fill="#0f141d" />
  ${reelSpokes(154, 183)}
  <rect x="190" y="170" width="88" height="26" rx="4" fill="#1c2331" />
  ${reelSpokes(314, 183)}
  <circle cx="72" cy="236" r="4" fill="#22c55e">
    <animate attributeName="opacity" values="1;0.25;1" dur="1.4s" repeatCount="indefinite" />
  </circle>
  <text x="84" y="240" class="mono" font-size="10" fill="#9ca3af" letter-spacing="1">NOW PLAYING</text>
  <text x="64" y="258" class="sans" font-size="13" font-weight="700" fill="#ffffff">${esc(topRepos[0]?.name || "No repos")}</text>
  <text x="404" y="258" text-anchor="end" class="mono" font-size="11" fill="#9ca3af">★ ${fmtNum(topRepos[0]?.stargazerCount || 0)} · ${esc(topLang)}</text>
  <text x="466" y="54" class="mono" font-size="11" font-weight="700" fill="#6b7280" letter-spacing="1.5">TRACKLIST</text>
  <g class="mono" font-size="12">${tracklistRows}</g>
  <g>${eq52Bars}</g>
  <text x="44" y="416" class="mono" font-size="11" fill="#9ca3af">equalizer: 52 weeks of contributions · ${cal.totalContributions.toLocaleString()} total</text>
</svg>`;

// 2. liner-notes.svg
const metaParts = [
  user.location,
  user.company,
  `${user.followers.totalCount} followers`,
  `${user.repositories.totalCount} repositories`,
].filter(Boolean);

const linerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 220" width="900" height="220">
  ${STYLES}
  <rect width="900" height="220" rx="12" fill="#f4f1ea" />
  <path d="M0 12 Q0 0 12 0 L888 0 Q900 0 900 12 L900 36 L0 36 Z" fill="#3b82f6" />
  <text x="28" y="23" class="mono" font-size="12" font-weight="700" fill="#ffffff" letter-spacing="1.5">LINER NOTES</text>
  <text x="36" y="88" class="sans" font-size="30" font-weight="800" fill="#111827">${esc(name)}</text>
  <text x="36" y="128" class="sans" font-size="15" fill="#4b5563">${esc((user.bio || "Building cool things on GitHub.").slice(0, 88))}</text>
  <text x="36" y="182" class="mono" font-size="12" fill="#6b7280">${esc(metaParts.join(" · "))}</text>
  <circle cx="805" cy="128" r="54" fill="#1f2937" stroke="#ffffff" stroke-width="4" />
  <text x="805" y="138" text-anchor="middle" class="sans" font-size="28" font-weight="800" fill="#f4f1ea">${esc(initials)}</text>
</svg>`;

// 3. tracks.svg
const trackRows = featured
  .map((r, i) => {
    const y = 76 + i * 46;
    const num = String(i + 1).padStart(2, "0");
    const desc = (r.description || "No description provided.").slice(0, 62);
    const line = i < featured.length - 1 ? `<line x1="32" y1="${y + 18}" x2="864" y2="${y + 18}" stroke="#e5e0d5" stroke-width="1" />` : "";
    return `<text x="32" y="${y}" class="mono" font-size="12" fill="#9ca3af">${num}</text>
            <text x="72" y="${y}" class="sans" font-weight="700" fill="#111827">${esc(r.name.slice(0, 22))}</text>
            <text x="260" y="${y}" class="sans" fill="#6b7280">${esc(desc)}</text>
            <text x="864" y="${y}" text-anchor="end" class="mono" font-size="12" font-weight="700" fill="#3b82f6">★ ${fmtNum(r.stargazerCount)}</text>
            ${line}`;
  })
  .join("");

const tracksSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 330" width="900" height="330">
  ${STYLES}
  <rect width="900" height="330" rx="12" fill="#f4f1ea" />
  <path d="M0 12 Q0 0 12 0 L888 0 Q900 0 900 12 L900 36 L0 36 Z" fill="#3b82f6" />
  <text x="28" y="23" class="mono" font-size="12" font-weight="700" fill="#ffffff" letter-spacing="1.5">SIDE B  ·  THE TRACKS</text>
  <g font-size="14">${trackRows}</g>
</svg>`;

// 4. genres.svg
const genreRows = topLangs
  .map((l, i) => {
    const y = 80 + i * 40;
    const w = Math.max(12, Math.round((l.pct / 100) * 580));
    return `<text x="36" y="${y}" class="sans" font-size="14" font-weight="700" fill="#111827">${esc(l.name)}</text>
            <rect x="210" y="${y - 14}" width="580" height="16" rx="3" fill="#e5e0d5" />
            <rect x="210" y="${y - 14}" width="${w}" height="16" rx="3" fill="${l.color}" />
            <text x="864" y="${y}" text-anchor="end" class="mono" font-size="13" font-weight="700" fill="#374151">${l.pct}%</text>`;
  })
  .join("");

const genresSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 260" width="900" height="260">
  ${STYLES}
  <rect width="900" height="260" rx="12" fill="#f4f1ea" />
  <path d="M0 12 Q0 0 12 0 L888 0 Q900 0 900 12 L900 36 L0 36 Z" fill="#3b82f6" />
  <text x="28" y="23" class="mono" font-size="12" font-weight="700" fill="#ffffff" letter-spacing="1.5">GENRES</text>
  ${genreRows}
</svg>`;

// 5. equalizer.svg
const last26 = weeks.slice(-26);
const max26 = Math.max(...last26, 1);
const eq26Bars = last26
  .map((count, i) => {
    const ratio = count / max26;
    const baseH = Math.max(16, Math.round(ratio * 100));
    const bounceH = Math.min(118, baseH + 18 + ((i * 11) % 22));
    const yBase = 204 - baseH;
    const yBounce = 204 - bounceH;
    const x = 36 + i * 20;
    const dur = (0.75 + (i % 6) * 0.16).toFixed(2);
    const op = (0.45 + ratio * 0.55).toFixed(2);
    return `<rect x="${x}" y="${yBase}" width="14" height="${baseH}" rx="2" fill="#3b82f6" opacity="${op}">
      <animate attributeName="height" values="${baseH};${bounceH};${baseH}" dur="${dur}s" repeatCount="indefinite" />
      <animate attributeName="y" values="${yBase};${yBounce};${yBase}" dur="${dur}s" repeatCount="indefinite" />
    </rect>`;
  })
  .join("");

const eqSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 240" width="900" height="240">
  ${STYLES}
  <rect width="900" height="240" rx="12" fill="#f4f1ea" />
  <path d="M0 12 Q0 0 12 0 L888 0 Q900 0 900 12 L900 36 L0 36 Z" fill="#3b82f6" />
  <text x="28" y="23" class="mono" font-size="12" font-weight="700" fill="#ffffff" letter-spacing="1.5">EQUALIZER  ·  26 WEEKS</text>
  <g>${eq26Bars}</g>
  <text x="610" y="76" class="mono" font-size="11" font-weight="700" fill="#6b7280" letter-spacing="1">ON REPEAT</text>
  <text x="610" y="102" class="sans" font-size="24" font-weight="800" fill="#111827">${currentStreak} days</text>
  <text x="610" y="134" class="mono" font-size="11" font-weight="700" fill="#6b7280" letter-spacing="1">LONGEST PLAY</text>
  <text x="610" y="160" class="sans" font-size="24" font-weight="800" fill="#111827">${longestStreak} days</text>
  <text x="610" y="192" class="mono" font-size="11" font-weight="700" fill="#6b7280" letter-spacing="1">PLAYS THIS YEAR</text>
  <text x="610" y="218" class="sans" font-size="24" font-weight="800" fill="#111827">${cal.totalContributions.toLocaleString()}</text>
</svg>`;

fs.mkdirSync("assets", { recursive: true });
fs.writeFileSync(path.join("assets", "hero-cassette.svg"), heroSvg);
fs.writeFileSync(path.join("assets", "liner-notes.svg"), linerSvg);
fs.writeFileSync(path.join("assets", "tracks.svg"), tracksSvg);
fs.writeFileSync(path.join("assets", "genres.svg"), genresSvg);
fs.writeFileSync(path.join("assets", "equalizer.svg"), eqSvg);

const repoLinks = featured.map((r) => `[${r.name}](${r.url})`).join(" · ");
const siteLink = user.websiteUrl ? ` · [Website](${user.websiteUrl})` : "";

const readme = `<div align="center">
  <img src="./assets/hero-cassette.svg" alt="Mixtape Hero" width="100%" />
  <br /><br />
  <img src="./assets/liner-notes.svg" alt="Liner Notes" width="100%" />
  <br /><br />
  <img src="./assets/tracks.svg" alt="Side B - The Tracks" width="100%" />
</div>

${repoLinks}

<div align="center">
  <br />
  <img src="./assets/genres.svg" alt="Genres" width="100%" />
  <br /><br />
  <img src="./assets/equalizer.svg" alt="Equalizer - 26 Weeks" width="100%" />
</div>

<br />

[GitHub](https://github.com/${USERNAME})${siteLink}

<sub>Mixtape: tracks are my repos, plays are stars · auto-updated daily via GitHub Actions</sub>
`;

fs.writeFileSync("README.md", readme);
console.log("Mixtape profile updated successfully.");
