// What each social platform needs from us, in one place. Official APIs and delegated account authorization only: no passwords, no scraping.
// NOTHING here is connected: no account exists, no credential was requested, no API was called. The limits are CONSERVATIVE defaults the application
// enforces before a post can be approved for publication; they are not a statement about the platform's current maximums. Re-check each platform's
// documentation before the first real connection (links below).
export type Platform = "instagram" | "facebook" | "tiktok" | "youtube";
export const PLATFORMS: readonly Platform[] = ["instagram", "facebook", "tiktok", "youtube"];

export interface PlatformSpec {
  label: string;
  /** Official documentation to re-check before connecting. */
  docs: string;
  /** Smallest permissions to request through the platform's own consent screen. */
  scopes: string[];
  /** The only way we may publish: the official API with delegated authorization. */
  method: string;
  /** Video formats the platform treats as native short video, as our job formats ("9:16", "16:9", "1:1"). */
  formats: string[];
  maxSeconds: number; maxMB: number; captionMax: number; titleMax?: number;
  /** Publication caveats that decide what "published" can mean (shown to Cecilia, enforced in readiness). */
  gates: string[];
  /** What the platform lets us receive back from the audience. */
  inbound: { comments: "webhook" | "polling" | "none"; messages: "webhook" | "none"; note: string };
  /** The platform fetches a video from a URL (so a short-lived signed link to the private file is needed) rather than receiving an upload. */
  pullsFromUrl: boolean;
}

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  instagram: { label: "Instagram", docs: "https://developers.facebook.com/docs/instagram-platform/content-publishing", method: "Instagram API with Instagram Login (Reels container, then publish)",
    scopes: ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_comments", "instagram_business_manage_messages"],
    formats: ["9:16"], maxSeconds: 90, maxMB: 50, captionMax: 2200,
    gates: ["Needs an Instagram professional (business or creator) account.", "The video is fetched from a public URL: a short-lived signed link to the private file is generated at publish time.", "Meta app review may be required for some permissions."],
    inbound: { comments: "webhook", messages: "webhook", note: "Webhooks need META_APP_SECRET and a verify token; private replies are limited to one per comment within 7 days." }, pullsFromUrl: true },
  facebook: { label: "Facebook Page", docs: "https://developers.facebook.com/docs/video-api", method: "Facebook Login for Business, Page access token (video upload to the business Page)",
    scopes: ["pages_show_list", "pages_manage_posts", "pages_read_engagement", "pages_messaging"],
    formats: ["9:16", "16:9", "1:1"], maxSeconds: 240, maxMB: 50, captionMax: 5000,
    gates: ["Needs a Facebook Page owned by Ambientar's business portfolio.", "Posting is to the Page only, never a personal profile."],
    inbound: { comments: "webhook", messages: "webhook", note: "Page messaging replies are allowed within the 24-hour window; outside it a message tag or template is required." }, pullsFromUrl: true },
  tiktok: { label: "TikTok", docs: "https://developers.tiktok.com/doc/content-posting-api-get-started", method: "TikTok Login Kit + Content Posting API (direct post or upload as draft)",
    scopes: ["user.info.basic", "video.upload", "video.publish"],
    formats: ["9:16"], maxSeconds: 180, maxMB: 50, captionMax: 2200,
    gates: ["Until TikTok audits the app, posts made through the API can only be PRIVATE (visible to the account owner): they must not be reported as public.", "Pulling a video from a URL requires a verified domain; otherwise the file is uploaded in chunks."],
    inbound: { comments: "none", messages: "none", note: "No public inbound API is available to us: replies to TikTok comments and messages are done by hand in the TikTok app." }, pullsFromUrl: false },
  youtube: { label: "YouTube", docs: "https://developers.google.com/youtube/v3/guides/uploading_a_video", method: "Google OAuth 2.0, YouTube Data API videos.insert (resumable upload)",
    scopes: ["https://www.googleapis.com/auth/youtube.upload"],
    formats: ["9:16", "16:9", "1:1"], maxSeconds: 180, maxMB: 50, captionMax: 5000, titleMax: 100,
    gates: ["Uploads from an API project that Google has not audited are locked as PRIVATE: they must not be reported as public.", "Each upload costs 1,600 quota units of the daily 10,000 default (about 6 uploads per day).", "A vertical video up to 3 minutes is published as a Short."],
    inbound: { comments: "polling", messages: "none", note: "Comments are read by polling commentThreads.list (quota cost), not by webhook." }, pullsFromUrl: false },
};

export const isPlatform = (x: unknown): x is Platform => typeof x === "string" && (PLATFORMS as readonly string[]).includes(x);
