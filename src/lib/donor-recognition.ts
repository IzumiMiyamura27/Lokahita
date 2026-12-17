export interface DonorBadge {
  id: string;
  title: string;
  subtitle: string;
  tier: "spark" | "builder" | "champion" | "patron";
  unlocked: boolean;
}

export interface GivingQuote {
  text: string;
  author: string;
}

export const GIVING_QUOTES: GivingQuote[] = [
  {
    text: "The best way to find yourself is to lose yourself in the service of others.",
    author: "Mahatma Gandhi",
  },
  {
    text: "No one has ever become poor by giving.",
    author: "Anne Frank",
  },
  {
    text: "We make a living by what we get, but we make a life by what we give.",
    author: "Winston Churchill",
  },
  {
    text: "Service to others is the rent you pay for your room here on Earth.",
    author: "Muhammad Ali",
  },
  {
    text: "When you give with sincerity, even a small act becomes a lifeline for someone else.",
    author: "Lokahita Community",
  },
  {
    text: "A single lamp can light a thousand others without losing its own flame.",
    author: "Indian Proverb",
  },
];

export function pickGivingQuote(seed: string | number): GivingQuote {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return GIVING_QUOTES[hash % GIVING_QUOTES.length];
}

export function getDonorBadges(needsHelped: number, totalGivenInPaise: number): DonorBadge[] {
  const rupees = Math.floor(totalGivenInPaise / 100);
  return [
    {
      id: "first-seva",
      title: "First Step of Seva",
      subtitle: "Helped your first verified NGO need",
      tier: "spark",
      unlocked: needsHelped >= 1 || rupees >= 1,
    },
    {
      id: "kindness-builder",
      title: "Kindness Builder",
      subtitle: "Supported 3+ community needs",
      tier: "builder",
      unlocked: needsHelped >= 3,
    },
    {
      id: "community-champion",
      title: "Community Champion",
      subtitle: "Contributed ₹5,000+ toward verified causes",
      tier: "champion",
      unlocked: rupees >= 5000,
    },
    {
      id: "lokahita-patron",
      title: "Lokahita Patron",
      subtitle: "Supported 5+ needs with ₹15,000+ impact",
      tier: "patron",
      unlocked: needsHelped >= 5 && rupees >= 15000,
    },
  ];
}
