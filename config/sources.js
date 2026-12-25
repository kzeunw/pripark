// Everything the newsletter listens to. Edit freely, then run `npm run check-sources`.
//
// weight   0..1  how much an appearance here counts (editorial selectivity + reliability)
// cat      security | ai | dev | cloud | general   (a hint; the final category is voted per story)
// primary  true for first-party sources (vendors, projects, agencies)
// paywall  true if readers will usually hit a wall (avoided as the main link)

const f = (id, name, url, cat, weight, extra = {}) => ({ id, name, url, cat, weight, ...extra });

export const FEEDS = [
  // --- Cybersecurity
  f('bleeping', 'BleepingComputer', 'https://www.bleepingcomputer.com/feed/', 'security', 0.85),
  f('krebs', 'Krebs on Security', 'https://krebsonsecurity.com/feed/', 'security', 1),
  f('thn', 'The Hacker News', 'https://feeds.feedburner.com/TheHackersNews', 'security', 0.65),
  f('darkreading', 'Dark Reading', 'https://www.darkreading.com/rss.xml', 'security', 0.65),
  f('securityweek', 'SecurityWeek', 'https://www.securityweek.com/feed/', 'security', 0.7),
  f('therecord', 'The Record', 'https://therecord.media/feed/', 'security', 0.85),
  f('cyberscoop', 'CyberScoop', 'https://cyberscoop.com/feed/', 'security', 0.8),
  f('schneier', 'Schneier on Security', 'https://www.schneier.com/feed/atom/', 'security', 0.7),
  f('helpnet', 'Help Net Security', 'https://www.helpnetsecurity.com/feed/', 'security', 0.5),
  f('riskybiz', 'Risky Business', 'https://news.risky.biz/rss/', 'security', 0.8),
  f('wired-sec', 'WIRED', 'https://www.wired.com/feed/category/security/latest/rss', 'security', 0.85, { publisher: 'wired.com' }),
  f('reg-sec', 'The Register', 'https://www.theregister.com/security/headlines.atom', 'security', 0.7, { publisher: 'theregister.com' }),
  f('cisa', 'CISA', 'https://www.cisa.gov/cybersecurity-advisories/all.xml', 'security', 0.6, { primary: true }),
  f('p0', 'Google Project Zero', 'https://projectzero.google/feed.xml', 'security', 0.95, { primary: true }),
  f('talos', 'Cisco Talos', 'https://blog.talosintelligence.com/rss/', 'security', 0.75, { primary: true }),
  f('unit42', 'Unit 42', 'https://unit42.paloaltonetworks.com/feed/', 'security', 0.75, { primary: true }),
  f('mandiant', 'Google Threat Intelligence', 'https://feeds.feedburner.com/threatintelligence/pvexyqv7v0v', 'security', 0.9, { primary: true }),
  f('mssec', 'Microsoft Security', 'https://www.microsoft.com/en-us/security/blog/feed/', 'security', 0.7, { primary: true }),
  f('watchtowr', 'watchTowr Labs', 'https://labs.watchtowr.com/rss/', 'security', 0.85, { primary: true }),
  f('securelist', 'Kaspersky Securelist', 'https://securelist.com/feed/', 'security', 0.65, { primary: true }),
  f('s1', 'SentinelLabs', 'https://www.sentinelone.com/labs/feed/', 'security', 0.7, { primary: true }),
  f('wiz', 'Wiz', 'https://www.wiz.io/feed/rss.xml', 'security', 0.65, { primary: true }),
  f('sans', 'SANS ISC', 'https://isc.sans.edu/rssfeed_full.xml', 'security', 0.5),

  // --- AI
  f('openai', 'OpenAI', 'https://openai.com/news/rss.xml', 'ai', 0.85, { primary: true }),
  f('anthropic', 'Anthropic', 'https://www.anthropic.com/news', 'ai', 0.85, { primary: true, type: 'anthropic' }),
  f('deepmind', 'Google DeepMind', 'https://deepmind.google/blog/rss.xml', 'ai', 0.85, { primary: true }),
  f('gresearch', 'Google Research', 'https://research.google/blog/rss/', 'ai', 0.7, { primary: true }),
  f('googleai', 'Google AI', 'https://blog.google/technology/ai/rss/', 'ai', 0.6, { primary: true }),
  f('hfblog', 'Hugging Face', 'https://huggingface.co/blog/feed.xml', 'ai', 0.55, { primary: true }),
  f('nvidia', 'NVIDIA', 'https://blogs.nvidia.com/feed/', 'ai', 0.45, { primary: true }),
  f('mittr', 'MIT Technology Review', 'https://www.technologyreview.com/feed/', 'ai', 0.8),
  f('decoder', 'The Decoder', 'https://the-decoder.com/feed/', 'ai', 0.65),
  f('simonw', 'Simon Willison', 'https://simonwillison.net/atom/everything/', 'ai', 0.7, { person: 'simonw' }),
  f('importai', 'Import AI', 'https://importai.substack.com/feed', 'ai', 0.7),
  f('interconnects', 'Interconnects', 'https://www.interconnects.ai/feed', 'ai', 0.7),
  f('latent', 'Latent Space', 'https://www.latent.space/feed', 'ai', 0.6),
  f('tc-ai', 'TechCrunch', 'https://techcrunch.com/category/artificial-intelligence/feed/', 'ai', 0.7, { publisher: 'techcrunch.com' }),
  f('ars-ai', 'Ars Technica', 'https://arstechnica.com/ai/feed/', 'ai', 0.8, { publisher: 'arstechnica.com' }),
  f('verge-ai', 'The Verge', 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 'ai', 0.75, { publisher: 'theverge.com' }),

  // --- Software engineering
  f('github', 'GitHub', 'https://github.blog/feed/', 'dev', 0.65, { primary: true }),
  f('ghchangelog', 'GitHub Changelog', 'https://github.blog/changelog/feed/', 'dev', 0.35, { primary: true }),
  f('infoq', 'InfoQ', 'https://feed.infoq.com/', 'dev', 0.6),
  f('lwn', 'LWN.net', 'https://lwn.net/headlines/rss', 'dev', 0.75),
  f('newstack', 'The New Stack', 'https://thenewstack.io/feed/', 'dev', 0.55),
  f('sovflow', 'Stack Overflow', 'https://stackoverflow.blog/feed/', 'dev', 0.45),
  f('cloudflare', 'Cloudflare', 'https://blog.cloudflare.com/rss/', 'cloud', 0.8, { primary: true }),
  f('rust', 'Rust Blog', 'https://blog.rust-lang.org/feed.xml', 'dev', 0.75, { primary: true }),
  f('go', 'Go Blog', 'https://go.dev/blog/feed.atom', 'dev', 0.75, { primary: true }),
  f('node', 'Node.js', 'https://nodejs.org/en/feed/blog.xml', 'dev', 0.55, { primary: true }),
  f('python', 'Python Insider', 'https://blog.python.org/feeds/posts/default', 'dev', 0.65, { primary: true }),
  f('k8s', 'Kubernetes', 'https://kubernetes.io/feed.xml', 'cloud', 0.75, { primary: true }),
  f('aws', 'AWS News', 'https://aws.amazon.com/blogs/aws/feed/', 'cloud', 0.55, { primary: true }),
  f('webkit', 'WebKit', 'https://webkit.org/feed/atom/', 'dev', 0.55, { primary: true }),
  f('chrome', 'Chrome for Developers', 'https://developer.chrome.com/static/blog/feed.xml', 'dev', 0.5, { primary: true }),
  f('pragmatic', 'The Pragmatic Engineer', 'https://newsletter.pragmaticengineer.com/feed', 'dev', 0.8, { person: 'gergely' }),
  f('fowler', 'Martin Fowler', 'https://martinfowler.com/feed.atom', 'dev', 0.65),
  f('phoronix', 'Phoronix', 'https://www.phoronix.com/rss.php', 'dev', 0.45),
  f('devclass', 'DevClass', 'https://devclass.com/feed/', 'dev', 0.6),
  f('msdev', 'Microsoft DevBlogs', 'https://devblogs.microsoft.com/feed/', 'dev', 0.45, { primary: true }),
  f('metaeng', 'Engineering at Meta', 'https://engineering.fb.com/feed/', 'dev', 0.65, { primary: true }),
  f('netflix', 'Netflix TechBlog', 'https://netflixtechblog.com/feed', 'dev', 0.6, { primary: true }),

  // --- Cloud & infrastructure
  f('cncf', 'CNCF', 'https://www.cncf.io/feed/', 'cloud', 0.45, { primary: true }),
  f('gcloud', 'Google Cloud', 'https://cloudblog.withgoogle.com/rss/', 'cloud', 0.45, { primary: true, publisher: 'cloud.google.com' }),
  f('azure', 'Microsoft Azure', 'https://azure.microsoft.com/en-us/blog/feed/', 'cloud', 0.45, { primary: true }),
  f('awsarch', 'AWS Architecture', 'https://aws.amazon.com/blogs/architecture/feed/', 'cloud', 0.4, { primary: true }),
  f('hashicorp', 'HashiCorp', 'https://www.hashicorp.com/blog/feed.xml', 'cloud', 0.55, { primary: true }),
  f('docker', 'Docker', 'https://www.docker.com/blog/feed/', 'cloud', 0.45, { primary: true }),
  f('grafana', 'Grafana Labs', 'https://grafana.com/blog/index.xml', 'cloud', 0.4, { primary: true }),
  f('fly', 'Fly.io', 'https://fly.io/blog/feed.xml', 'cloud', 0.55, { primary: true }),
  f('tailscale', 'Tailscale', 'https://tailscale.com/blog/index.xml', 'cloud', 0.5, { primary: true }),
  f('planetscale', 'PlanetScale', 'https://planetscale.com/blog/feed.atom', 'cloud', 0.5, { primary: true }),
  f('clickhouse', 'ClickHouse', 'https://clickhouse.com/rss.xml', 'cloud', 0.4, { primary: true }),
  f('percona', 'Percona', 'https://www.percona.com/blog/feed/', 'cloud', 0.4, { primary: true }),
  f('istio', 'Istio', 'https://istio.io/latest/feed.xml', 'cloud', 0.5, { primary: true }),
  f('lwia', 'Last Week in AWS', 'https://www.lastweekinaws.com/feed/', 'cloud', 0.6, { person: 'quinnypig' }),
  f('dcd', 'Data Center Dynamics', 'https://www.datacenterdynamics.com/en/rss/', 'cloud', 0.55),
  f('reg-off', 'The Register', 'https://www.theregister.com/off_prem/headlines.atom', 'cloud', 0.65, { publisher: 'theregister.com' }),
  f('reg-on', 'The Register', 'https://www.theregister.com/on_prem/headlines.atom', 'cloud', 0.65, { publisher: 'theregister.com' }),

  // --- Specialist sources: rarely viral, often exactly what a practitioner must not miss
  f('osssec', 'oss-security', 'https://seclists.org/rss/oss-sec.rss', 'security', 0.6, { primary: true }),
  f('portswigger', 'PortSwigger Research', 'https://portswigger.net/research/rss', 'security', 0.85, { primary: true }),
  f('tob', 'Trail of Bits', 'https://blog.trailofbits.com/index.xml', 'security', 0.85, { primary: true }),
  f('ghsl', 'GitHub Security Lab', 'https://github.blog/tag/github-security-lab/feed/', 'security', 0.75, { primary: true, publisher: 'github.blog' }),
  f('zdi', 'Zero Day Initiative', 'https://www.zerodayinitiative.com/blog?format=rss', 'security', 0.8, { primary: true }),
  f('huntress', 'Huntress', 'https://www.huntress.com/blog/rss.xml', 'security', 0.6, { primary: true }),
  f('socket', 'Socket', 'https://socket.dev/api/blog/feed.atom', 'security', 0.75, { primary: true }),
  f('metr', 'METR', 'https://metr.org/feed.xml', 'ai', 0.85, { primary: true }),
  f('raschka', 'Sebastian Raschka', 'https://magazine.sebastianraschka.com/feed', 'ai', 0.75),
  f('alignment', 'Alignment Forum', 'https://www.alignmentforum.org/feed.xml', 'ai', 0.6),
  f('bair', 'Berkeley AI Research', 'https://bair.berkeley.edu/blog/feed.xml', 'ai', 0.75, { primary: true }),
  f('postgres', 'PostgreSQL', 'https://www.postgresql.org/news.rss', 'cloud', 0.55, { primary: true }),
  f('typescript', 'TypeScript', 'https://devblogs.microsoft.com/typescript/feed/', 'dev', 0.75, { primary: true }),

  // --- Releases: only final x.y.0 versions are kept. `release` is the display name.
  f('rel-linux', 'kernel.org', 'https://www.kernel.org/feeds/kdist.xml', 'dev', 0.8, { primary: true, release: 'Linux' }),
  f('rel-python', 'Python', 'https://github.com/python/cpython/tags.atom', 'dev', 0.8, { primary: true, release: 'Python', publisher: 'python.org' }),
  f('rel-react', 'React', 'https://github.com/facebook/react/releases.atom', 'dev', 0.75, { primary: true, release: 'React', publisher: 'react.dev' }),
  f('rel-k8s', 'Kubernetes', 'https://github.com/kubernetes/kubernetes/releases.atom', 'cloud', 0.75, { primary: true, release: 'Kubernetes', publisher: 'kubernetes.io' }),
  f('rel-vllm', 'vLLM', 'https://github.com/vllm-project/vllm/releases.atom', 'ai', 0.6, { primary: true, release: 'vLLM', publisher: 'vllm.ai' }),
  f('rel-tf', 'Transformers', 'https://github.com/huggingface/transformers/releases.atom', 'ai', 0.55, { primary: true, release: 'Transformers', publisher: 'huggingface.co' }),

  f('rel-tform', 'Terraform', 'https://github.com/hashicorp/terraform/releases.atom', 'cloud', 0.65, { primary: true, release: 'Terraform', publisher: 'hashicorp.com' }),
  f('rel-tofu', 'OpenTofu', 'https://github.com/opentofu/opentofu/releases.atom', 'cloud', 0.6, { primary: true, release: 'OpenTofu', publisher: 'opentofu.org' }),
  f('rel-docker', 'Docker Engine', 'https://github.com/moby/moby/releases.atom', 'cloud', 0.65, { primary: true, release: 'Docker Engine', publisher: 'docker.com' }),
  f('rel-ctrd', 'containerd', 'https://github.com/containerd/containerd/releases.atom', 'cloud', 0.5, { primary: true, release: 'containerd', publisher: 'containerd.io' }),
  f('rel-helm', 'Helm', 'https://github.com/helm/helm/releases.atom', 'cloud', 0.55, { primary: true, release: 'Helm', publisher: 'helm.sh' }),
  f('rel-prom', 'Prometheus', 'https://github.com/prometheus/prometheus/releases.atom', 'cloud', 0.5, { primary: true, release: 'Prometheus', publisher: 'prometheus.io' }),
  f('rel-graf', 'Grafana', 'https://github.com/grafana/grafana/releases.atom', 'cloud', 0.5, { primary: true, release: 'Grafana', publisher: 'grafana.com' }),
  f('rel-argo', 'Argo CD', 'https://github.com/argoproj/argo-cd/releases.atom', 'cloud', 0.5, { primary: true, release: 'Argo CD', publisher: 'argoproj.io' }),
  f('rel-cilium', 'Cilium', 'https://github.com/cilium/cilium/releases.atom', 'cloud', 0.5, { primary: true, release: 'Cilium', publisher: 'cilium.io' }),
  f('rel-envoy', 'Envoy', 'https://github.com/envoyproxy/envoy/releases.atom', 'cloud', 0.5, { primary: true, release: 'Envoy', publisher: 'envoyproxy.io' }),
  f('rel-etcd', 'etcd', 'https://github.com/etcd-io/etcd/releases.atom', 'cloud', 0.5, { primary: true, release: 'etcd', publisher: 'etcd.io' }),
  f('rel-redis', 'Redis', 'https://github.com/redis/redis/releases.atom', 'cloud', 0.6, { primary: true, release: 'Redis', publisher: 'redis.io' }),
  f('rel-valkey', 'Valkey', 'https://github.com/valkey-io/valkey/releases.atom', 'cloud', 0.55, { primary: true, release: 'Valkey', publisher: 'valkey.io' }),

  // --- Tech at large (these mostly provide cross-confirmation and the "huge" stories)
  f('techcrunch', 'TechCrunch', 'https://techcrunch.com/feed/', 'general', 0.7, { publisher: 'techcrunch.com' }),
  f('verge', 'The Verge', 'https://www.theverge.com/rss/index.xml', 'general', 0.75, { publisher: 'theverge.com' }),
  f('ars', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', 'general', 0.8, { publisher: 'arstechnica.com' }),
  f('wired', 'WIRED', 'https://www.wired.com/feed/rss', 'general', 0.75, { publisher: 'wired.com' }),
  f('reg', 'The Register', 'https://www.theregister.com/headlines.atom', 'general', 0.65, { publisher: 'theregister.com' }),
  f('engadget', 'Engadget', 'https://www.engadget.com/rss.xml', 'general', 0.5),
  f('bbc', 'BBC', 'https://feeds.bbci.co.uk/news/technology/rss.xml', 'general', 0.85, { publisher: 'bbc.com' }),
  f('nyt', 'The New York Times', 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml', 'general', 0.85, { paywall: true }),
  f('cnbc', 'CNBC', 'https://www.cnbc.com/id/19854910/device/rss/rss.html', 'general', 0.65),
  f('bloomberg', 'Bloomberg', 'https://feeds.bloomberg.com/technology/news.rss', 'general', 0.8, { paywall: true }),
  f('theinfo', 'The Information', 'https://www.theinformation.com/feed', 'general', 0.8, { paywall: true }),
  f('axios', 'Axios', 'https://www.axios.com/feeds/feed.rss', 'general', 0.7),
  f('404', '404 Media', 'https://www.404media.co/rss/', 'general', 0.85),
  f('restofworld', 'Rest of World', 'https://restofworld.org/feed/latest/', 'general', 0.65),
  f('ieee', 'IEEE Spectrum', 'https://spectrum.ieee.org/feeds/feed.rss', 'general', 0.65),
];

// Curators and rankings: they tell us what is hot, not what happened.
export const RADARS = {
  techmeme: 'https://www.techmeme.com/feed.xml',
  googleNews: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en',
  hackerNews: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=60',
  lobsters: 'https://lobste.rs/hottest.json',
  hfPapers: 'https://huggingface.co/api/daily_papers?limit=50',
  kev: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  mastodonTrends: ['infosec.exchange', 'hachyderm.io', 'fosstodon.org', 'mastodon.social'],
};

// Status pages of the services much of the internet runs on. Only serious incidents count
// (see `outages` in src/collect.js). The first list all use the same Statuspage format.
export const STATUS_PAGES = {
  GitHub: 'www.githubstatus.com', Cloudflare: 'www.cloudflarestatus.com', npm: 'status.npmjs.org', PyPI: 'status.python.org',
  DigitalOcean: 'status.digitalocean.com', Linode: 'status.linode.com', Vercel: 'www.vercel-status.com', Netlify: 'www.netlifystatus.com',
  MongoDB: 'status.mongodb.com', Snowflake: 'status.snowflake.com', Atlassian: 'status.atlassian.com', OpenAI: 'status.openai.com', Claude: 'status.claude.com',
};
export const CLOUD_STATUS = {
  aws: 'https://status.aws.amazon.com/rss/all.rss',
  azure: 'https://rssfeed.azure.status.microsoft/en-us/status/feed/',
  gcp: 'https://status.cloud.google.com/incidents.json',
};

// People and newsrooms worth listening to. `person` links one human across networks so
// posting on both never counts twice. Every handle was checked: active, and not a parody.
// `outlet: true` = a newsroom account: its engagement counts, but it is not an independent voice.
const b = (handle, name, cat, weight, extra = {}) => ({ handle, name, cat, weight, person: extra.person ?? handle, ...extra });

export const BLUESKY = [
  b('simonwillison.net', 'Simon Willison', 'ai', 0.9, { person: 'simonw' }),
  b('emollick.bsky.social', 'Ethan Mollick', 'ai', 0.8),
  b('natolambert.bsky.social', 'Nathan Lambert', 'ai', 0.85),
  b('timkellogg.me', 'Tim Kellogg', 'ai', 0.6),
  b('sungkim.bsky.social', 'Sung Kim', 'ai', 0.5),
  b('garymarcus.bsky.social', 'Gary Marcus', 'ai', 0.5),
  b('mmitchell.bsky.social', 'Margaret Mitchell', 'ai', 0.7),
  b('jeffdean.bsky.social', 'Jeff Dean', 'ai', 0.9),
  b('tedunderwood.com', 'Ted Underwood', 'ai', 0.55),
  b('caseynewton.bsky.social', 'Casey Newton', 'general', 0.8),
  b('zackwhittaker.com', 'Zack Whittaker', 'security', 0.9, { person: 'zackw' }),
  b('campuscodi.risky.biz', 'Catalin Cimpanu', 'security', 0.95),
  b('josephcox.bsky.social', 'Joseph Cox', 'security', 0.9, { person: 'josephcox' }),
  b('lorenzofb.bsky.social', 'Lorenzo Franceschi-Bicchierai', 'security', 0.85, { person: 'lorenzofb' }),
  b('kimzetter.bsky.social', 'Kim Zetter', 'security', 0.9),
  b('agreenberg.bsky.social', 'Andy Greenberg', 'security', 0.9),
  b('swiftonsecurity.com', 'SwiftOnSecurity', 'security', 0.65, { person: 'swift' }),
  b('troyhunt.com', 'Troy Hunt', 'security', 0.85, { person: 'troyhunt' }),
  b('evacide.bsky.social', 'Eva Galperin', 'security', 0.8),
  b('matthewdgreen.bsky.social', 'Matthew Green', 'security', 0.85),
  b('filippo.abyssdomain.expert', 'Filippo Valsorda', 'security', 0.85, { person: 'filippo' }),
  b('doublepulsar.com', 'Kevin Beaumont', 'security', 0.95, { person: 'gossi' }),
  b('jsrailton.bsky.social', 'John Scott-Railton', 'security', 0.85),
  b('citizenlab.ca', 'Citizen Lab', 'security', 0.9),
  b('metacurity.com', 'Cynthia Brumfield', 'security', 0.75, { person: 'metacurity' }),
  b('hacks4pancakes.com', 'Lesley Carhart', 'security', 0.7, { person: 'hacks4pancakes' }),
  b('gergely.pragmaticengineer.com', 'Gergely Orosz', 'dev', 0.9, { person: 'gergely' }),
  b('carnage4life.bsky.social', 'Dare Obasanjo', 'general', 0.7),
  b('danabra.mov', 'Dan Abramov', 'dev', 0.7),
  b('steveklabnik.com', 'Steve Klabnik', 'dev', 0.75),
  b('jakearchibald.com', 'Jake Archibald', 'dev', 0.65),
  b('kelseyhightower.com', 'Kelsey Hightower', 'cloud', 0.75),
  b('quinnypig.com', 'Corey Quinn', 'cloud', 0.75, { person: 'quinnypig' }),
  b('charity.wtf', 'Charity Majors', 'cloud', 0.75),
  b('norootcause.surfingcomplexity.com', 'Lorin Hochstein', 'cloud', 0.7),
  b('antirez.bsky.social', 'Salvatore Sanfilippo', 'dev', 0.8),
  b('b0rk.jvns.ca', 'Julia Evans', 'dev', 0.65, { person: 'b0rk' }),
  b('rich-harris.dev', 'Rich Harris', 'dev', 0.7),
  b('tannerlinsley.com', 'Tanner Linsley', 'dev', 0.55),
  b('thdxr.com', 'dax', 'dev', 0.55),
  b('una.im', 'Una Kravets', 'dev', 0.55),
  b('tomwarren.co.uk', 'Tom Warren', 'general', 0.75),
  b('reckless.bsky.social', 'Nilay Patel', 'general', 0.7),
  b('github.com', 'GitHub', 'dev', 0.5, { outlet: true }),
  b('rust-lang.org', 'Rust', 'dev', 0.6, { outlet: true }),
  b('theverge.com', 'The Verge', 'general', 0.5, { outlet: true }),
  b('techcrunch.com', 'TechCrunch', 'general', 0.5, { outlet: true }),
  b('arstechnica.com', 'Ars Technica', 'general', 0.5, { outlet: true }),
  b('404media.co', '404 Media', 'general', 0.6, { outlet: true }),
  b('techmeme.com', 'Techmeme', 'general', 0.5, { outlet: true }),
];

const m = (host, id, name, cat, weight, person) => ({ host, id, name, cat, weight, person: person ?? `${host}/${id}` });

export const MASTODON = [
  m('infosec.exchange', '109292943884713975', 'Brian Krebs', 'security', 1),
  m('infosec.exchange', '109287999886644127', 'SwiftOnSecurity', 'security', 0.65, 'swift'),
  m('infosec.exchange', '109390159086385467', 'Dan Goodin', 'security', 0.85),
  m('infosec.exchange', '3', 'Jerry Bell', 'security', 0.55),
  m('infosec.exchange', '109288606962694558', 'Marcus Hutchins', 'security', 0.85),
  m('infosec.exchange', '109292947265145885', 'Troy Hunt', 'security', 0.85, 'troyhunt'),
  m('infosec.exchange', '3334', 'Lorenzo Franceschi-Bicchierai', 'security', 0.85, 'lorenzofb'),
  m('infosec.exchange', '109322763164014554', 'Joseph Cox', 'security', 0.9, 'josephcox'),
  m('infosec.exchange', '109265559788698834', 'Michał Zalewski (lcamtuf)', 'security', 0.8),
  m('infosec.exchange', '109246172390423290', 'Lesley Carhart', 'security', 0.7, 'hacks4pancakes'),
  m('infosec.exchange', '113599464573929772', 'watchTowr', 'security', 0.8),
  m('infosec.exchange', '109358833367138068', 'Shadowserver', 'security', 0.85),
  m('infosec.exchange', '109243688522761749', 'Cynthia Brumfield', 'security', 0.75, 'metacurity'),
  m('cyberplace.social', '109387499752708037', 'Kevin Beaumont', 'security', 0.95, 'gossi'),
  m('mastodon.social', '109246358402616382', 'Zack Whittaker', 'security', 0.9, 'zackw'),
  m('fedi.simonwillison.net', '109276369291252172', 'Simon Willison', 'ai', 0.9, 'simonw'),
  m('social.jvns.ca', '109660480300389072', 'Julia Evans', 'dev', 0.65, 'b0rk'),
  m('hachyderm.io', '109536300043773357', 'Mitchell Hashimoto', 'dev', 0.85),
  m('abyssdomain.expert', '109472682376441460', 'Filippo Valsorda', 'security', 0.85, 'filippo'),
  m('social.kernel.org', 'APTAvDaVNyIHHCVUdk', 'Linus Torvalds', 'dev', 1),
];

/** Domains whose links we never treat as a story or offer as the main link. */
export const NOT_ARTICLES =
  /(^|\.)(x\.com|twitter\.com|bsky\.app|youtube\.com|youtu\.be|reddit\.com|facebook\.com|instagram\.com|linkedin\.com|threads\.net|threads\.com|t\.co|news\.google\.com|techmeme\.com|giphy\.com|tenor\.com|imgur\.com|spotify\.com|(?<!aws\.)amazon\.com|amzn\.to|patreon\.com|eventbrite\.com|discord\.gg|discord\.com|twitch\.tv|flipboard\.com|bit\.ly|buff\.ly|ow\.ly|dlvr\.it|trib\.al|lnkd\.in|tinyurl\.com|newsthump\.com|theonion\.com|babylonbee\.com)$/;

export const PAYWALLED = /(^|\.)(nytimes\.com|bloomberg\.com|theinformation\.com|wsj\.com|ft\.com|washingtonpost\.com|economist\.com|businessinsider\.com)$/;
