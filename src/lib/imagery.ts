/**
 * Category photography (Unsplash License, see public/images/CREDITS.md). Used as the artwork for
 * events whose organizer hasn't uploaded a cover, and across marketing surfaces.
 */
const CATEGORY_PHOTOS: Record<string, string[]> = {
  Music: ["music-stage-glow", "music-purple-crowd", "music-hands-up"],
  Nightlife: ["nightlife-tunnel", "nightlife-confetti", "festival-lights"],
  Conference: ["conference-screen", "conference-audience", "conference-hall"],
  Workshop: ["workshop-room", "business-laptop"],
  Business: ["business-laptop", "business-venue", "conference-hall"],
  Tech: ["tech-circuit", "conference-screen"],
  "Arts & Culture": ["arts-brushes", "festival-confetti"],
  "Food & Drink": ["food-dining", "food-grill"],
  Community: ["community-friends", "festival-confetti"],
  "Sports & Fitness": ["sports-track"],
};

const FALLBACK = ["festival-lights", "music-stage-glow", "conference-audience"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function categoryPhoto(category: string | undefined, seed: string): string {
  const list = (category && CATEGORY_PHOTOS[category]) || FALLBACK;
  return `/images/${list[hash(seed) % list.length]}.jpg`;
}

export function photo(name: string) {
  return `/images/${name}.jpg`;
}
