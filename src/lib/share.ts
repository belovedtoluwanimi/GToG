/** Share targets for an event page. Each opens the platform's own compose screen with the link filled in. */
export type ShareInput = { url: string; title: string; text: string };

export type ShareTarget = "whatsapp" | "facebook" | "x" | "linkedin" | "telegram" | "email";

export function shareLinks({ url, title, text }: ShareInput): Record<ShareTarget, string> {
  const e = encodeURIComponent;
  return {
    whatsapp: `https://wa.me/?text=${e(`${text}\n${url}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`,
    x: `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}`,
    telegram: `https://t.me/share/url?url=${e(url)}&text=${e(text)}`,
    email: `mailto:?subject=${e(title)}&body=${e(`${text}\n\n${url}`)}`,
  };
}
