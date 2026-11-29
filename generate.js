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

const DEFS = `
  <defs>
    <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1320"/>
      <stop offset="50%" stop-color="#0d1726"/>
      <stop offset="100%" stop-color="#09111e"/>
    </linearGradient>
    <radialGradient id="glowLeft" cx="15%" cy="30%" r="60%">
      <stop offset="0%" stop-color="#00d8ff" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#00d8ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowRight" cx="85%" cy="75%" r="55%">
      <stop offset="0%" stop-color="#1e40af" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#1e40af" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1d4ed8" stop-opacity="0.65"/>
      <stop offset="50%" stop-color="#06b6d4" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#1e293b" stop-opacity="0.6"/>
    </linearGradient>
  </defs>
`;

const cardShell = (w, h, inner) => `
<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg">
  ${DEFS}
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#cardBg)" stroke="url(#borderGrad)" stroke-width="1.5"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#glowLeft)"/>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="url(#glowRight)"/>
  <style>
    .sans { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  </style>
  ${inner}
</svg>`;

async function main() {
  const data = await graphql(`{
    user(login: "${USERNAME}") {
      name
      login
      bio
      avatarUrl(size: 200)
      repositories(first: 10, privacy: PUBLIC, isFork: false, orderBy: {field: UPDATED_AT, direction: DESC}) {
        totalCount
        nodes {
          name
          description
          stargazerCount
          updatedAt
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

  // Aggregate languages
  const langMap = {};
  let totalBytes = 0;
  repos.forEach(r => {
    r.languages.edges.forEach(({ size, node }) => {
      if (!langMap[node.name]) langMap[node.name] = { name: node.name, color: node.color || '#38bdf8', size: 0 };
      langMap[node.name].size += size;
      totalBytes += size;
    });
  });
  const langs = Object.values(langMap).sort((a, b) => b.size - a.size).slice(0, 5);

  fs.mkdirSync('assets', { recursive: true });

  // 1. HERO SVG
  const pills = langs.slice(0, 4).map((l, i) => `
    <g transform="translate(${36 + i * 128}, 168)">
      <rect width="116" height="28" rx="14" fill="#0f1b2d" stroke="#1e3a5f" stroke-width="1"/>
      <text x="58" y="18" text-anchor="middle" fill="#cbd5e1" font-size="12" class="sans">${esc(l.name)}</text>
    </g>
  `).join('');

  fs.writeFileSync('assets/hero.svg', cardShell(860, 220, `
    <defs><clipPath id="avClip"><circle cx="88" cy="86" r="50"/></clipPath></defs>
    <circle cx="88" cy="86" r="53" fill="none" stroke="#06b6d4" stroke-width="2" opacity="0.85"/>
    <image href="${avatarB64}" x="38" y="36" width="100" height="100" clip-path="url(#avClip)"/>
    <text x="164" y="54" fill="#7dd3fc" font-size="13" class="mono">@${esc(u.login)}</text>
    <text x="164" y="102" fill="#22d3ee" font-size="42" font-weight="800" class="sans">${esc(u.name || u.login)}</text>
    <text x="164" y="130" fill="#94a3b8" font-size="15" class="sans">${esc(u.bio || `Building with ${langs[0]?.name || 'code'} on GitHub.`)}</text>
    ${pills}
  `));

  // 2. PROJECTS SVG
  const featured = repos.slice(0, 2);
  const projectCards = featured.map((r, i) => {
    const x = 28 + i * 408;
    const topLang = r.languages.edges[0];
    const totalRepoBytes = r.languages.edges.reduce((a, b) => a + b.size, 0) || 1;
    const pct = topLang ? Math.round((topLang.size / totalRepoBytes) * 100) : 100;
    const ringColor = r.primaryLanguage?.color || '#38bdf8';
    const desc = (r.description || 'No description provided.').slice(0, 72);
    return `
      <g transform="translate(${x}, 58)">
        <rect width="396" height="196" rx="14" fill="#09121f" stroke="#1e3a5f" stroke-width="1.2"/>
        <circle cx="18" cy="22" r="3" fill="#38bdf8"/>
        <text x="28" y="26" fill="#64748b" font-size="11" class="mono">${esc(r.name)}</text>
        <line x1="14" y1="38" x2="382" y2="38" stroke="#162438" stroke-width="1"/>
        <text x="18" y="68" fill="#38bdf8" font-size="18" font-weight="700" class="mono">${esc(r.name)} <tspan fill="#475569">_</tspan></text>
        <text x="18" y="94" fill="#94a3b8" font-size="12" class="sans">${esc(desc.slice(0, 40))}</text>
        <text x="18" y="112" fill="#94a3b8" font-size="12" class="sans">${esc(desc.slice(40))}</text>
        <circle cx="342" cy="96" r="24" fill="none" stroke="#1e293b" stroke-width="5"/>
        <circle cx="342" cy="96" r="24" fill="none" stroke="${ringColor}" stroke-width="5" stroke-dasharray="${(pct / 100) * 150.8} 150.8" transform="rotate(-90 342 96)" stroke-linecap="round"/>
        <text x="342" y="100" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700" class="mono">${pct}%</text>
        <rect x="18" y="132" width="84" height="22" rx="11" fill="#0f1e33" stroke="#1e3a5f"/>
        <text x="60" y="147" text-anchor="middle" fill="#7dd3fc" font-size="11" class="mono">${esc(r.primaryLanguage?.name || 'Code')}</text>
        <text x="18" y="178" fill="#64748b" font-size="11" class="mono">★ ${r.stargazerCount}</text>
      </g>
    `;
  }).join('');

  fs.writeFileSync('assets/projects.svg', cardShell(860, 280, `
    <text x="28" y="34" fill="#38bdf8" font-size="12" font-weight="700" letter-spacing="1.5" class="mono">PROJECTS.LIST   <tspan fill="#64748b" font-weight="400">./projects.sh --all</tspan></text>
    <text x="832" y="34" text-anchor="end" fill="#64748b" font-size="12" class="mono">${u.repositories.totalCount} projects</text>
    ${projectCards}
  `));

  // 3. STACK SVG
  const stackRows = langs.map((l, i) => {
    const pct = totalBytes ? Math.round((l.size / totalBytes) * 100) : 0;
    const barW = Math.max(4, Math.round((pct / 100) * 460));
    const y = 96 + i * 32;
    return `
      <circle cx="36" cy="${y - 4}" r="4.5" fill="${l.color}"/>
      <text x="50" y="${y}" fill="#e2e8f0" font-size="13" font-weight="600" class="sans">${esc(l.name)}</text>
      <text x="290" y="${y}" text-anchor="end" fill="#64748b" font-size="12" class="mono">${pct}%</text>
      <rect x="315" y="${y - 9}" width="490" height="8" rx="4" fill="#131f33"/>
      <rect x="315" y="${y - 9}" width="${barW}" height="8" rx="4" fill="${l.color}"/>
    `;
  }).join('');

  fs.writeFileSync('assets/stack.svg', cardShell(860, 265, `
    <text x="32" y="42" fill="#38bdf8" font-size="22" font-weight="800" class="sans">Language Stack</text>
    <text x="32" y="64" fill="#64748b" font-size="13" class="sans">Repository-weighted technologies</text>
    <text x="828" y="44" text-anchor="end" fill="#64748b" font-size="12" class="mono">&gt; stack.scan _</text>
    ${stackRows}
  `));

  // 4. ACTIVITY HEATMAP SVG
  const cal = u.contributionsCollection.contributionCalendar;
  const cells = cal.weeks.slice(-52).map((w, wi) =>
    w.contributionDays.map((d, di) => {
      const fill = d.contributionCount === 0 ? '#111d30' : d.color;
      return `<rect x="${32 + wi * 15.2}" y="${84 + di * 15.2}" width="11.5" height="11.5" rx="2.5" fill="${fill}"/>`;
    }).join('')
  ).join('');

  fs.writeFileSync('assets/activity.svg', cardShell(860, 212, `
    <text x="32" y="42" fill="#38bdf8" font-size="22" font-weight="800" class="sans">Contribution Activity</text>
    <text x="32" y="64" fill="#94a3b8" font-size="13" class="sans">${cal.totalContributions} contributions in the last year</text>
    ${cells}
  `));
}

main();
