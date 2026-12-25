// URL identity, tokenising and vocabulary shared by clustering, scoring and summaries.

const KEEP_PARAMS = new Set(['id', 'v', 'p', 'story_id', 'articleid', 'newsid']);

/** Stable identity for a link: same page -> same key, regardless of tracking noise. */
export function urlKey(raw) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^(www|m|amp)\./, '');
    const path = decodeURI(u.pathname).replace(/\/(amp|index\.html?)\/?$/i, '').replace(/\/+$/, '');
    const q = [...u.searchParams].filter(([k]) => KEEP_PARAMS.has(k.toLowerCase())).map(([k, v]) => `${k}=${v}`).sort().join('&');
    if (host === 'arxiv.org') return `arxiv:${path.replace(/^\/(abs|pdf|html)\//, '').replace(/(v\d+)?(\.pdf)?$/, '')}`;
    if (host === 'huggingface.co' && path.startsWith('/papers/')) return `arxiv:${path.slice(8)}`;
    return `${host}${path}${q ? '?' + q : ''}`;
  } catch {
    return raw;
  }
}

export function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|mc_|fbclid|gclid|ref$|ref_|smid|cmp$|cmpid|src$|source$|ftag|taid|at_|unlocked_article_code|accessToken|sref|guccounter|ncid|cid$)/i.test(k)) u.searchParams.delete(k);
    }
    u.hash = '';
    return u.toString();
  } catch {
    return raw;
  }
}

export const domainOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^(www|m|amp|edition|blogs?|news)\./, '');
  } catch {
    return '';
  }
};

export const isHttp = (u) => /^https?:\/\//i.test(u ?? '');

const STOP = new Set(
  `a an the and or but if of to in on for with by from at as is are was were be been being it its this that these those he she they we you i his her their our your
  not no can could will would should may might must do does did has have had having what which who whom when where why how all any both each few more most other some such only own same so than too very
  just also now new news says said say after before over under into out up down about against between during while via per amid using use used uses get gets got make makes made one two three first last
  year years week weeks month months day days today yesterday here there then them him my me us vs report reports reportedly announces announced launches launched release releases released update updates
  s t re ve ll d m don won isn aren doesn didn latest big way ways top best need know look inside still like want back go going take takes plans plan people company companies tech technology`.split(/\s+/),
);

const stem = (w) => {
  if (w.length <= 4 || /\d/.test(w)) return w;
  return w
    .replace(/(ies)$/, 'y')
    .replace(/(sses)$/, 'ss')
    .replace(/([^s])s$/, '$1')
    .replace(/(ing|ed)$/, (m, _g, off) => (off >= 4 ? '' : m));
};

export function tokens(text) {
  return (text.toLowerCase().replace(/[’']s\b/g, '').match(/cve-\d{4}-\d{3,}|[a-z][a-z0-9+#]*(?:[.-][a-z0-9]+)*|\d+(?:\.\d+)*[a-z]*/g) ?? [])
    .flatMap((w) => (w.includes('-') && !w.startsWith('cve-') ? [w, ...w.split('-')] : [w]))
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

/** Capitalised, digit-bearing or acronym words: the who and what of a headline. */
export function entities(title) {
  const words = title.replace(/[’']s\b/g, '').match(/[A-Za-z0-9][\w.+#-]*/g) ?? [];
  const capRatio = words.filter((w) => /^[A-Z]/.test(w)).length / Math.max(1, words.length);
  const out = new Set();
  words.forEach((w, i) => {
    const lower = w.toLowerCase().replace(/[.]+$/, '');
    if (STOP.has(lower) || lower.length < 2) return;
    const strong = /\d/.test(w) || /^[A-Z]{2,}/.test(w) || /[a-z][A-Z]/.test(w);
    // In Title Case headlines capitals carry no information, so only strong shapes count there.
    if (strong || (/^[A-Z]/.test(w) && capRatio < 0.6 && i > 0)) out.add(stem(lower));
  });
  return out;
}

export const cvesIn = (text) => [...new Set((text.match(/CVE-\d{4}-\d{3,}/gi) ?? []).map((c) => c.toUpperCase()))];

// ---- Category vocabulary ----------------------------------------------------------------
const rx = (words) => new RegExp(`(?<![\\w-])(?:${words.trim().split(/\s*\|\s*/).join('|')})(?![\\w])`, 'gi');

export const LEXICON = {
  security: rx(`cve-\\d+-\\d+|flaws?|vulnerabilit(?:y|ies)|zero[- ]days?|0-days?|exploit(?:s|ed|ation|ing)?|ransomware|malware|spyware|infostealers?|botnets?|phishing|breach(?:es|ed)?|hack(?:s|ed|ers?|ing)?|backdoors?|bootkits?|rootkits?|trojans?|threat actors?|cyber(?!cab|truck|punk|monday)\\w*|infosec|patch tuesday|rce|remote code execution|privilege escalation|data leak(?:s|ed)?|stolen data|extortion|ddos|cisa|apt\\d+|nso group|pegasus|encryption|cryptograph\\w+|authentication bypass|supply[- ]chain attacks?|credentials?|surveillance|sql injection|passkeys?`),
  ai: rx(`ai|a\\.i\\.|agi|artificial intelligence|machine learning|deep learning|neural net\\w*|llms?|language models?|gpt[-\\w.]*|chatgpt|openai|anthropic|claude|gemini|deepmind|llama|mistral|deepseek|qwen|grok|xai|copilot|chatbots?|generative|transformers?|diffusion models?|reinforcement learning|fine[- ]tun\\w+|inference|hugging ?face|ai agents?|agentic|frontier models?|open[- ]weights?|superintelligence|alignment|nvidia|midjourney|sora|perplexity|robotaxis?|humanoids?`),
  dev: rx(`programming|programmers?|developers?|software engineer\\w*|open[- ]source|compilers?|linux|kernel|rust|golang|python|javascript|typescript|node\\.?js|npm|pypi|crates?\\.io|java|kotlin|swift|c\\+\\+|zig|react|vue|svelte|css|html|browsers?|webassembly|wasm|sqlite|github|gitlab|git|ci/cd|apis?|sdks?|frameworks?|ides?|vs ?code|vim|emacs|terminal|debugg\\w+|refactor\\w*|monorepo|llvm|gcc|debian|ubuntu|fedora|systemd|gnome|kde|mesa|wayland|code review|codebase|garbage collect\\w*|device drivers?|programming language|firmware|type system|package manager|concurrency`),
  cloud: rx(`(?<!point )cloud(?! gam\\w+)|cloud[- ]native|aws|amazon web services|ec2|s3|azure|gcp|cloudflare|akamai|fastly|vercel|netlify|digitalocean|hetzner|ovhcloud|outages?|kubernetes|k8s|docker|containers?|containerd|helm|istio|cilium|envoy|etcd|service mesh|terraform|opentofu|hashicorp|ansible|infrastructure[- ]as[- ]code|devops|sre|site reliability|observability|opentelemetry|prometheus|grafana|serverless|microservices|distributed systems?|hypervisors?|vmware|proxmox|openstack|postgres\\w*|mysql|mariadb|redis|valkey|mongodb|clickhouse|cockroachdb|scylladb|cassandra|kafka|databases?|snowflake|databricks|nginx|load balanc\\w+|cdns?|dns|bgp|hyperscalers?`),
  general: rx(`apple|iphone|google|microsoft|amazon|meta|tesla|spacex|samsung|intel|amd|tsmc|qualcomm|arm|chips?|chipmakers?|semiconductors?|startups?|ipo|acqui(?:re|res|red|sition)|antitrust|ftc|smartphones?|android|ios|windows|tiktok|bytedance|x|twitter|social media|crypto\\w*|bitcoin|satellites?|starlink|quantum|robots?|batter(?:y|ies)|evs?|streaming|gaming|gpus?|data cent(?:er|re)s?|privacy|section 230|net neutrality|bluesky|mastodon|fediverse|tech|internet|online|apps?|websites?|digital|software|hardware|telecom\\w*|5g|6g|wi-?fi`),
};

const IMPACT = [
  [/\b(actively exploit\w*|exploited in the wild|under (active )?attack|zero[- ]days?|0-days?|unpatched|no patch|backdoor(s|ed)?|emergency (patch|update|directive)|mass exploitation)\b/i, 0.14],
  [/\b(critical|unauthenticated|pre-auth|remote code execution|rce|wormable|supply[- ]chain)\b/i, 0.07],
  [/\b(ransomware|breach\w*|data leak|stolen|leaked|hacked|compromised)\b/i, 0.05],
  [/\b(outage|goes down|went down|offline worldwide|global disruption)\b/i, 0.1],
  [/\b(acquir\w+|to buy|merger|bankrupt\w*|shut(s|ting)? down|files for ipo|antitrust|banned|bans|sues|lawsuit|indict\w*|arrest\w*|resigns?|steps down|fired)\b/i, 0.06],
  [/\b((introduc|unveil|announc|launch|releas)\w+)\b.*\b(model|gpt|claude|gemini|llama|chip|version|\d+\.\d+)\b/i, 0.07],
  [/\b(\d+(\.\d+)? ?(billion|million)|\$\d+(\.\d+)?\s?(b|bn|billion|m)\b)/i, 0.04],
  [/\b(breakthrough|first[- ]ever|record|solves?|proof|state[- ]of[- ]the[- ]art)\b/i, 0.05],
];

export const impactOf = (text) => Math.min(0.28, IMPACT.reduce((s, [re, v]) => s + (re.test(text) ? v : 0), 0));

const NOISE = [
  [/\b(deals?|discount|% off|save \$|coupon|promo codes?|black friday|cyber monday|prime day|gift (guide|ideas|cards?)|gifts? for|lowest price|on sale)\b/i, 0.12],
  [/\b(best .{0,30}\b(20\d\d|for|to buy)|hands[- ]on|review(?=:)|how to (watch|use|get|buy|set up|choose)|wordle|connections hints|crossword|horoscope)\b/i, 0.25],
  [/\b(webinar|sponsored|partner content|register now|podcast|episode \d+|ep\. ?\d+|livestream|newsletter|conference recap|meetup|call for papers)\b/i, 0.3],
  [/\b(weekly|week in review|round-?up|recap|this week in|month in review|year in review|in brief|news brief|links for|open thread|weekend|stormcast|security updates for|metasploit wrap|most[- ]read|top \d+|biggest .{0,40} of 20\d\d|\d+ predictions|predictions for)\b/i, 0.35],
  [/^(\d+ (things|ways|tips|reasons|best|steps|tools|lessons)|why you should|what is |opinion:|op-ed|ask hn|tell hn|show hn: my)/i, 0.45],
  [/\b(merry christmas|happy holidays|happy new year|season'?s greetings|santa)\b/i, 0.3],
];

/** 1 = looks like news; close to 0 = commerce, listicles, housekeeping. */
export const newsiness = (title) => NOISE.reduce((v, [re, k]) => (re.test(title) ? Math.min(v, k) : v), 1);
export const isRoundup = (title) => NOISE[3][0].test(title) || /;.+;/.test(title);

/** A first-party "X 1.2 is out" headline (patch releases excluded). */
export function isRelease(title) {
  if (!/^(announcing|introducing)\b|\b(released|now available|is out)\b/i.test(title)) return false;
  return (title.match(/(?<![\w.])v?\d+(?:\.\d+)+/gi) ?? []).some((v) => /^v?\d+\.\d+(\.0)?$/i.test(v));
}
