// Generic social-profile → header link mapping for the danctrl (Awesome-CV)
// theme. Any profile whose network name matches one of the entries below renders
// in the header's social row as an icon + handle. Unknown networks still render
// (with a generic link icon) as long as they carry a URL, so nothing a user adds
// silently disappears.
//
// Icon names are FontAwesome 5 macros verified to exist in the bundled font set.
// To add a network: add an entry with its `matcher`, FA5 `icon`, and a `url`
// builder (or omit `url` to require the profile's own URL).

export interface SocialProfileInput {
  network?: string | null;
  username?: string | null;
  url?: string | null;
}

export interface SocialNetworkDef {
  /** Canonical key, also shown in the reference list. */
  key: string;
  /** FA5 icon macro, e.g. "\\faGithub". */
  icon: string;
  /** Matches the profile's `network` label (case-insensitive). */
  matcher: RegExp;
  /** Build a URL from a bare handle. Omit when only a full URL makes sense. */
  url?: (handle: string) => string;
}

/** The wired networks. Order is only cosmetic for the reference list. */
export const SOCIAL_NETWORKS: SocialNetworkDef[] = [
  {
    key: "GitHub",
    icon: "\\faGithub",
    matcher: /github/i,
    url: (h) => `https://github.com/${h}`,
  },
  {
    key: "GitLab",
    icon: "\\faGitlab",
    matcher: /gitlab/i,
    url: (h) => `https://gitlab.com/${h}`,
  },
  {
    key: "Bitbucket",
    icon: "\\faBitbucket",
    matcher: /bitbucket/i,
    url: (h) => `https://bitbucket.org/${h}`,
  },
  {
    key: "LinkedIn",
    icon: "\\faLinkedin",
    matcher: /linkedin/i,
    url: (h) => `https://www.linkedin.com/in/${h}`,
  },
  {
    key: "Twitter / X",
    icon: "\\faTwitter",
    matcher: /twitter|^x$/i,
    url: (h) => `https://twitter.com/${h}`,
  },
  {
    key: "Instagram",
    icon: "\\faInstagram",
    matcher: /instagram/i,
    url: (h) => `https://instagram.com/${h}`,
  },
  {
    key: "Facebook",
    icon: "\\faFacebook",
    matcher: /facebook/i,
    url: (h) => `https://facebook.com/${h}`,
  },
  {
    key: "YouTube",
    icon: "\\faYoutube",
    matcher: /youtube/i,
    url: (h) => `https://youtube.com/@${h}`,
  },
  {
    key: "Twitch",
    icon: "\\faTwitch",
    matcher: /twitch/i,
    url: (h) => `https://twitch.tv/${h}`,
  },
  {
    key: "Stack Overflow",
    icon: "\\faStackOverflow",
    matcher: /stack\s*overflow/i,
    url: (h) => `https://stackoverflow.com/users/${h}`,
  },
  {
    key: "Dev.to",
    icon: "\\faDev",
    matcher: /dev\.to|devto/i,
    url: (h) => `https://dev.to/${h}`,
  },
  {
    key: "CodePen",
    icon: "\\faCodepen",
    matcher: /codepen/i,
    url: (h) => `https://codepen.io/${h}`,
  },
  {
    key: "Keybase",
    icon: "\\faKeybase",
    matcher: /keybase/i,
    url: (h) => `https://keybase.io/${h}`,
  },
  { key: "Mastodon", icon: "\\faMastodon", matcher: /mastodon/i },
  {
    key: "Reddit",
    icon: "\\faReddit",
    matcher: /reddit/i,
    url: (h) => `https://reddit.com/user/${h}`,
  },
  { key: "Discord", icon: "\\faDiscord", matcher: /discord/i },
  { key: "Slack", icon: "\\faSlack", matcher: /slack/i },
  {
    key: "Telegram",
    icon: "\\faTelegram",
    matcher: /telegram/i,
    url: (h) => `https://t.me/${h}`,
  },
  {
    key: "WhatsApp",
    icon: "\\faWhatsapp",
    matcher: /whatsapp/i,
    url: (h) => `https://wa.me/${h}`,
  },
  {
    key: "Medium",
    icon: "\\faMedium",
    matcher: /medium/i,
    url: (h) => `https://medium.com/@${h}`,
  },
  {
    key: "Dribbble",
    icon: "\\faDribbble",
    matcher: /dribbble/i,
    url: (h) => `https://dribbble.com/${h}`,
  },
  {
    key: "Behance",
    icon: "\\faBehance",
    matcher: /behance/i,
    url: (h) => `https://behance.net/${h}`,
  },
  { key: "Spotify", icon: "\\faSpotify", matcher: /spotify/i },
  {
    key: "SoundCloud",
    icon: "\\faSoundcloud",
    matcher: /soundcloud/i,
    url: (h) => `https://soundcloud.com/${h}`,
  },
  {
    key: "Vimeo",
    icon: "\\faVimeo",
    matcher: /vimeo/i,
    url: (h) => `https://vimeo.com/${h}`,
  },
  {
    key: "Flickr",
    icon: "\\faFlickr",
    matcher: /flickr/i,
    url: (h) => `https://flickr.com/${h}`,
  },
  {
    key: "Strava",
    icon: "\\faStrava",
    matcher: /strava/i,
    url: (h) => `https://strava.com/athletes/${h}`,
  },
  {
    key: "Patreon",
    icon: "\\faPatreon",
    matcher: /patreon/i,
    url: (h) => `https://patreon.com/${h}`,
  },
  {
    key: "Product Hunt",
    icon: "\\faProductHunt",
    matcher: /product\s*hunt/i,
    url: (h) => `https://producthunt.com/@${h}`,
  },
  {
    key: "Goodreads",
    icon: "\\faGoodreads",
    matcher: /goodreads/i,
    url: (h) => `https://goodreads.com/${h}`,
  },
  {
    key: "ORCID",
    icon: "\\faOrcid",
    matcher: /orcid/i,
    url: (h) => `https://orcid.org/${h}`,
  },
  {
    key: "ResearchGate",
    icon: "\\faResearchgate",
    matcher: /research\s*gate/i,
    url: (h) => `https://researchgate.net/profile/${h}`,
  },
  { key: "Google Scholar", icon: "\\faGraduationCap", matcher: /scholar/i },
  {
    key: "Kaggle",
    icon: "\\faKaggle",
    matcher: /kaggle/i,
    url: (h) => `https://kaggle.com/${h}`,
  },
  {
    key: "HackerRank",
    icon: "\\faHackerrank",
    matcher: /hackerrank/i,
    url: (h) => `https://hackerrank.com/${h}`,
  },
  {
    key: "Xing",
    icon: "\\faXing",
    matcher: /xing/i,
    url: (h) => `https://xing.com/profile/${h}`,
  },
  { key: "Skype", icon: "\\faSkype", matcher: /skype/i },
];

/** Fallback icon for a profile whose network isn't in the map. */
const FALLBACK_ICON = "\\faLink";

function escapeLatex(value: string): string {
  return value
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([#$%&_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function stripUrl(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");
}

function findNetwork(network: string): SocialNetworkDef | undefined {
  return SOCIAL_NETWORKS.find((entry) => entry.matcher.test(network));
}

/**
 * Compose the header social row for the danctrl class: an "\faIcon handle" per
 * profile joined by the header separator. Returns "" when there is nothing to
 * show (the caller then omits the whole row). Feeds the class's
 * `\headersociallinks{...}` command.
 */
export function composeHeaderSocialLinks(
  profiles: readonly SocialProfileInput[] | null | undefined,
): string {
  if (!profiles || profiles.length === 0) return "";
  const items: string[] = [];

  for (const profile of profiles) {
    const network = profile.network?.trim() ?? "";
    const handle = profile.username?.trim() ?? "";
    const rawUrl = profile.url?.trim() ?? "";
    const def = network ? findNetwork(network) : undefined;

    const url = rawUrl || (def?.url && handle ? def.url(handle) : "");
    // A profile with neither a handle nor a URL nor a network name is noise.
    const label = handle || (url ? stripUrl(url) : "") || network;
    if (!label) continue;

    const icon = def?.icon ?? FALLBACK_ICON;
    const body = `${icon}\\space ${escapeLatex(label)}`;
    items.push(url ? `\\href{${escapeLatex(url)}}{${body}}` : body);
  }

  return items.join("\\acvHeaderSocialSep ");
}
