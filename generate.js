const fs = require('fs');
const https = require('https');

const USERNAME = 'siddiqui-furqan';
const TOKEN = process.env.GITHUB_TOKEN;

function graphql(query) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ query });
    const req = https.request({
      hostname: 'api.github.com',
      path: '/graphql',
      method: 'POST',
      headers: {
        'Authorization': `bearer ${TOKEN}`,
        'User-Agent': 'profile-generator',
        'Content-Type': 'application/json',
        'Content-Length': data.length
      }
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(JSON.parse(body).data));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function fetchAvatarBase64(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchAvatarBase64(res.headers.location).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(`data:image/png;base64,${Buffer.concat(chunks).toString('base64')}`));
    }).on('error', reject);
  });
}

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrapTwoLines(text, maxCharsPerLine = 42) {
  const words = String(text || 'No description provided.').trim().split(/\s+/);
  const lines = ['', ''];
  let lineIdx = 0;

  for (const word of words) {
    const candidate = lines[lineIdx] ? `${lines[lineIdx]} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      lines[lineIdx] = candidate;
    } else if (lineIdx === 0) {
      lineIdx = 1;
      lines[1] = word;
    } else {
      lines[1] = `${lines[1].slice(0, Math.max(0, maxCharsPerLine - 1))}…`;
      break;
    }
  }
  return lines;
}

const SHARED_DEFS = `
  <defs>
    <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#09111e"/>
      <stop offset="50%" stop-color="#0c1729"/>
      <stop offset="100%" stop-color="#070e1a"/>
    </linearGradient>
    <radialGradient id="glowLeft" cx="14%" cy="28%" r="58%">
      <stop offset="0%" stop-color="#00e5ff" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#00e5ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowRight" cx="88%" cy="78%" r="55%">
      <stop offset="0%" stop-color="#2563eb" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.75"/>
      <stop offset="50%" stop-color="#3b82f6" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.7"/>
    </linearGradient>
    <linearGradient id="topBeam" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#00e5ff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#22d3ee" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
    </linearGradient>
  </defs>
`;

const SHARED_STYLES = `
  .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

  @keyframes blinkCursor {
    0%, 49% { opacity: 1; }
    50%, 100% { opacity: 0.1; }
  }
  @keyframes ringPulse {
    0%, 100% { opacity: 0.55; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.04); }
  }
  @keyframes glowBreath {
    0%, 100% { opacity: 0.75; }
    50% { opacity: 1; }
  }
  @keyframes growBar {
    from { transform: scaleX(0); }
    to { transform: scaleX(1); }
  }
  @keyframes tilePulse {
    0%, 100% { opacity: 0.72; }
    50% { opacity: 1; }
  }

  .cursor-blink {
    animation: blinkCursor 1.05s infinite;
  }
  .ring-pulse {
    transform-origin: center;
    transform-box: fill-box;
    animation: ringPulse 2.8s ease-in-out infinite;
  }
  .glow-breath {
    animation: glowBreath 3.6s ease-in-out infinite;
  }
  .bar-anim {
    transform-box: fill-box;
    transform-origin: left center;
    animation: growBar 1.1s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
  .tile-pulse {
    animation: tilePulse 3s ease-in-out infinite;
  }
`;

const cardShell = (w, h, inner) => `
<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
  ${SHARED_DEFS}
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#cardBg)" stroke="url(#borderGrad)" stroke-width="1.5"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#glowLeft)" class="glow-breath"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#glowRight)" class="glow-breath"/>
  <rect x="48" y="1" width="${w - 96}" height="2" rx="1" fill="url(#topBeam)"/>
  <style>${SHARED_STYLES}</style>
  ${inner}
</svg>`;

async function main() {
  const data = await graphql(`{
    user(login: "${USERNAME}") {
      name
      login
      bio
      avatarUrl(size: 240)
      repositories(first: 10, privacy: PUBLIC, isFork: false, orderBy: {field: UPDATED_AT, direction: DESC}) {
        totalCount
        nodes {
          name
          description
          stargazerCount
          primaryLanguage { name color }
          languages(first: 6, orderBy: {field: SIZE, direction: DESC}) {
            edges { size node { name color } }
          }
        }
      }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays { contributionCount color }
          }
        }
      }
    }
  }`);

  const u = data.user;
  const avatarB64 = await fetchAvatarBase64(u.avatarUrl);
  const repos = u.repositories.nodes;

  const langMap = {};
  let totalBytes = 0;
  repos.forEach(r => {
    r.languages.edges.forEach(({ size, node }) => {
      if (!langMap[node.name]) {
        langMap[node.name] = { name: node.name, color: node.color || '#38bdf8', size: 0 };
      }
      langMap[node.name].size += size;
      totalBytes += size;
    });
  });
  const langs = Object.values(langMap).sort((a, b) => b.size - a.size).slice(0, 5);

  fs.mkdirSync('assets', { recursive: true });

  // 1. HERO SVG
  const pills = langs.slice(0, 4).map((l, i) => `
    <g transform="translate(${36 + i * 128}, 168)">
      <rect width="116" height="28" rx="14" fill="#0d1b2e" stroke="#1e3f66" stroke-width="1.1"/>
      <circle cx="18" cy="14" r="3.5" fill="${l.color}"/>
      <text x="64" y="18" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="500" class="sans">${esc(l.name)}</text>
    </g>
  `).join('');

  fs.writeFileSync('assets/hero.svg', cardShell(860, 220, `
    <defs><clipPath id="avClip"><circle cx="88" cy="86" r="50"/></clipPath></defs>
    <circle cx="88" cy="86" r="55" fill="none" stroke="#22d3ee" stroke-width="2" class="ring-pulse"/>
    <circle cx="88" cy="86" r="59" fill="none" stroke="#3b82f6" stroke-width="1" opacity="0.4"/>
    <image href="${avatarB64}" x="38" y="36" width="100" height="100" clip-path="url(#avClip)"/>
    <text x="164" y="54" fill="#7dd3fc" font-size="13" class="mono">@${esc(u.login)}</text>
    <text x="164" y="102" fill="#22d3ee" font-size="42" font-weight="800" class="sans">${esc(u.name || u.login)}</text>
    <text x="164" y="130" fill="#94a3b8" font-size="15" class="sans">${esc(u.bio || `Building with ${langs[0]?.name || 'code'} on GitHub.`)}</text>
    ${pills}
  `));

  // 2. PROJECTS SVG
  const featured = repos.filter(r => r.name !== USERNAME).slice(0, 4);
  const projectCards = featured.map((r, i) => {
    const x = 28 + (i % 2) * 408;
const y = 58 + Math.floor(i / 2) * 210;
    const topLang = r.languages.edges[0];
    const totalRepoBytes = r.languages.edges.reduce((a, b) => a + b.size, 0) || 1;
    const pct = topLang ? Math.round((topLang.size / totalRepoBytes) * 100) : 100;
    const ringColor = r.primaryLanguage?.color || '#22d3ee';
    const [line1, line2] = wrapTwoLines(r.description, 40);
    const circumference = 150.8;
    const dashOffset = circumference - (pct / 100) * circumference;

    return `
      <g transform="translate(${x}, ${y})">
        <rect width="396" height="198" rx="14" fill="#08111e" stroke="#1b3658" stroke-width="1.2"/>
        <circle cx="18" cy="22" r="3.5" fill="#22d3ee" class="tile-pulse"/>
        <text x="28" y="26" fill="#64748b" font-size="11" class="mono">${esc(r.name)}</text>
        <line x1="14" y1="38" x2="382" y2="38" stroke="#152438" stroke-width="1"/>
        <text x="18" y="68" fill="#38bdf8" font-size="18" font-weight="700" class="mono">${esc(r.name)} <tspan fill="#22d3ee" class="cursor-blink">_</tspan></text>
        <text x="18" y="94" fill="#94a3b8" font-size="12" class="sans">${esc(line1)}</text>
        <text x="18" y="112" fill="#94a3b8" font-size="12" class="sans">${esc(line2)}</text>
        <circle cx="342" cy="96" r="24" fill="none" stroke="#162235" stroke-width="5"/>
        <circle cx="342" cy="96" r="24" fill="none" stroke="${ringColor}" stroke-width="5" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 342 96)" stroke-linecap="round"/>
        <text x="342" y="100" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700" class="mono">${pct}%</text>
        <rect x="18" y="134" width="90" height="22" rx="11" fill="#0d1c30" stroke="#1e3a5f"/>
        <text x="63" y="149" text-anchor="middle" fill="#7dd3fc" font-size="11" class="mono">${esc(r.primaryLanguage?.name || 'Code')}</text>
        <text x="18" y="180" fill="#64748b" font-size="11" class="mono">★ ${r.stargazerCount}</text>
      </g>
    `;
  }).join('');

  fs.writeFileSync('assets/projects.svg', cardShell(860, 492, `
    <text x="28" y="34" fill="#38bdf8" font-size="12" font-weight="700" letter-spacing="1.5" class="mono">PROJECTS.LIST   <tspan fill="#64748b" font-weight="400">./projects.sh --all</tspan></text>
    <text x="832" y="34" text-anchor="end" fill="#64748b" font-size="12" class="mono">${u.repositories.totalCount} projects</text>
    ${projectCards}
  `));

  // 3. STACK SVG
  const stackRows = langs.map((l, i) => {
    const pct = totalBytes ? Math.round((l.size / totalBytes) * 100) : 0;
    const barW = Math.max(8, Math.round((pct / 100) * 490));
    const y = 96 + i * 32;
    return `
      <circle cx="36" cy="${y - 4}" r="4.5" fill="${l.color}"/>
      <text x="50" y="${y}" fill="#e2e8f0" font-size="13" font-weight="600" class="sans">${esc(l.name)}</text>
      <text x="290" y="${y}" text-anchor="end" fill="#64748b" font-size="12" class="mono">${pct}%</text>
      <rect x="315" y="${y - 9}" width="490" height="8" rx="4" fill="#121e31"/>
      <rect x="315" y="${y - 9}" width="${barW}" height="8" rx="4" fill="${l.color}" class="bar-anim" style="animation-delay:${(i * 0.12).toFixed(2)}s"/>
    `;
  }).join('');

  fs.writeFileSync('assets/stack.svg', cardShell(860, 265, `
    <text x="32" y="42" fill="#38bdf8" font-size="22" font-weight="800" class="sans">Language Stack</text>
    <text x="32" y="64" fill="#64748b" font-size="13" class="sans">Repository-weighted technologies</text>
    <text x="828" y="44" text-anchor="end" fill="#64748b" font-size="12" class="mono">&gt; stack.scan <tspan fill="#22d3ee" class="cursor-blink">_</tspan></text>
    ${stackRows}
  `));

  // 4. ACTIVITY HEATMAP SVG
  const cal = u.contributionsCollection.contributionCalendar;
  const cells = cal.weeks.slice(-52).map((w, wi) =>
    w.contributionDays.map((d, di) => {
      const hasContrib = d.contributionCount > 0;
      const fill = hasContrib ? d.color : '#101c2e';
      const animClass = hasContrib ? ' class="tile-pulse"' : '';
      const delayStyle = hasContrib ? ` style="animation-delay:${((wi + di) * 0.03).toFixed(2)}s"` : '';
      return `<rect x="${32 + wi * 15.2}" y="${84 + di * 15.2}" width="11.5" height="11.5" rx="2.5" fill="${fill}"${animClass}${delayStyle}/>`;
    }).join('')
  ).join('');

  fs.writeFileSync('assets/activity.svg', cardShell(860, 212, `
    <text x="32" y="42" fill="#38bdf8" font-size="22" font-weight="800" class="sans">Contribution Activity</text>
    <text x="32" y="64" fill="#94a3b8" font-size="13" class="sans">${cal.totalContributions} contributions in the last year</text>
    ${cells}
  `));
}

main();
