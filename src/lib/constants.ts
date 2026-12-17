export type NeedCategory =
  | "FOOD"
  | "CLOTHING"
  | "EDUCATION"
  | "MEDICAL"
  | "FUNDS"
  | "VOLUNTEER_TIME"
  | "SHELTER"
  | "DISASTER_RELIEF"
  | "WATER_SANITATION";
export type Urgency = "HIGH" | "MEDIUM" | "LOW";
export type NeedStatus =
  | "DRAFT"
  | "OPEN"
  | "PARTIALLY_FULFILLED"
  | "FULFILLED"
  | "PROOF_PENDING"
  | "CLOSED_VERIFIED";

export const CATEGORIES: NeedCategory[] = [
  "FOOD",
  "CLOTHING",
  "EDUCATION",
  "MEDICAL",
  "FUNDS",
  "VOLUNTEER_TIME",
  "SHELTER",
  "DISASTER_RELIEF",
  "WATER_SANITATION",
];

export const CATEGORY_META: Record<
  NeedCategory,
  { label: string; singular: string; blurb: string; icon: string; accent: string; images: string[] }
> = {
  FOOD: {
    label: "Food & Rations",
    singular: "Food",
    blurb: "Meals, staples and dry rations",
    icon: "wheat",
    accent: "#C97A2B",
    images: [
      "https://images.pexels.com/photos/6646952/pexels-photo-6646952.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6646923/pexels-photo-6646923.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6647002/pexels-photo-6647002.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  CLOTHING: {
    label: "Clothing & Warmth",
    singular: "Clothing",
    blurb: "Blankets, sweaters and essentials",
    icon: "shirt",
    accent: "#7C5CBF",
    images: [
      "https://images.pexels.com/photos/6994938/pexels-photo-6994938.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6995065/pexels-photo-6995065.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6994869/pexels-photo-6994869.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  EDUCATION: {
    label: "Education",
    singular: "Education",
    blurb: "Books, fees and learning kits",
    icon: "book-open",
    accent: "#2E6B4F",
    images: [
      "https://images.pexels.com/photos/20556421/pexels-photo-20556421.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/22616347/pexels-photo-22616347.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/3231359/pexels-photo-3231359.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  MEDICAL: {
    label: "Medical",
    singular: "Medical",
    blurb: "Camps, medicines and care",
    icon: "stethoscope",
    accent: "#C4553B",
    images: [
      "https://images.pexels.com/photos/14558560/pexels-photo-14558560.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/18870282/pexels-photo-18870282.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6520070/pexels-photo-6520070.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  FUNDS: {
    label: "Funds",
    singular: "Funds",
    blurb: "Direct monetary support",
    icon: "indian-rupee",
    accent: "#B58A1E",
    images: [
      "https://images.pexels.com/photos/6646917/pexels-photo-6646917.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6646981/pexels-photo-6646981.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  VOLUNTEER_TIME: {
    label: "Volunteer Time",
    singular: "Volunteering",
    blurb: "Skills and hours, not money",
    icon: "hand-heart",
    accent: "#2F7FA3",
    images: [
      "https://images.pexels.com/photos/6995106/pexels-photo-6995106.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
      "https://images.pexels.com/photos/6646905/pexels-photo-6646905.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  SHELTER: {
    label: "Shelter & Housing",
    singular: "Shelter",
    blurb: "Tents, tarpaulins, bedding & night shelters",
    icon: "hand-heart",
    accent: "#8A5A44",
    images: [
      "https://images.pexels.com/photos/6994938/pexels-photo-6994938.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  DISASTER_RELIEF: {
    label: "Disaster Relief",
    singular: "Relief",
    blurb: "Emergency kits, flood & cyclone response",
    icon: "heart-pulse",
    accent: "#C4553B",
    images: [
      "https://images.pexels.com/photos/6646952/pexels-photo-6646952.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
  WATER_SANITATION: {
    label: "Water & Hygiene",
    singular: "Water & Hygiene",
    blurb: "Clean drinking water, filters & sanitation kits",
    icon: "heart-pulse",
    accent: "#1F7A8C",
    images: [
      "https://images.pexels.com/photos/6646923/pexels-photo-6646923.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
    ],
  },
};

export const HERO_IMAGE =
  "https://images.pexels.com/photos/6646905/pexels-photo-6646905.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200";
export const HERO_IMAGE_2 =
  "https://images.pexels.com/photos/3231359/pexels-photo-3231359.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200";

export const URGENCY_META: Record<Urgency, { label: string; weight: number; color: string; bg: string }> = {
  HIGH: { label: "Urgent", weight: 1.0, color: "#C4553B", bg: "#F8E4DE" },
  MEDIUM: { label: "This week", weight: 0.6, color: "#B5731F", bg: "#F8ECD8" },
  LOW: { label: "Flexible", weight: 0.3, color: "#4A7059", bg: "#E3EDE4" },
};

export const NEED_STATUS_META: Record<NeedStatus, { label: string; color: string }> = {
  DRAFT: { label: "Draft", color: "#8A8577" },
  OPEN: { label: "Open", color: "#2F7FA3" },
  PARTIALLY_FULFILLED: { label: "In progress", color: "#B5731F" },
  FULFILLED: { label: "Fulfilled", color: "#2E6B4F" },
  PROOF_PENDING: { label: "Awaiting proof", color: "#C4553B" },
  CLOSED_VERIFIED: { label: "Closed · verified", color: "#2E6B4F" },
};

export interface CityInfo {
  name: string;
  lat: number;
  lng: number;
  localities: string[];
}

export const CITIES: CityInfo[] = [
  { name: "Mumbai", lat: 19.076, lng: 72.8777, localities: ["Andheri", "Bandra", "Dadar", "Powai", "Dharavi", "Juhu", "Borivali", "Colaba", "Kurla", "Chembur"] },
  { name: "Delhi", lat: 28.6139, lng: 77.209, localities: ["Saket", "Rohini", "Dwarka", "Lajpat Nagar", "Karol Bagh", "Okhla"] },
  { name: "Bengaluru", lat: 12.9716, lng: 77.5946, localities: ["Koramangala", "Indiranagar", "Whitefield", "Jayanagar", "HSR Layout"] },
  { name: "Pune", lat: 18.5204, lng: 73.8567, localities: ["Kothrud", "Hadapsar", "Viman Nagar"] },
  { name: "Chennai", lat: 13.0827, lng: 80.2707, localities: ["Adyar", "Velachery", "T Nagar"] },
  { name: "Kolkata", lat: 22.5726, lng: 88.3639, localities: ["Salt Lake", "Ballygunge", "Howrah"] },
  { name: "Hyderabad", lat: 17.385, lng: 78.4867, localities: ["Banjara Hills", "Secunderabad", "Kukatpally"] },
  { name: "Jaipur", lat: 26.9124, lng: 75.7873, localities: ["Malviya Nagar", "Vaishali Nagar"] },
];

/** Where the demo contributor "is" — drives the proximity slider maths. */
export const DEFAULT_LOCATION = { city: "Mumbai", lat: 19.076, lng: 72.8777 };

export const DEMO = {
  donorEmail: "aarav@demo.lokahita.in",
  volunteerEmail: "isha@demo.lokahita.in",
  adminEmail: "admin@lokahita.in",
  primaryNgoEmail: "team@ashakiran.org",
};

export const CATEGORY_SKILLS: Record<NeedCategory, string[]> = {
  FOOD: ["Cooking", "Logistics"],
  CLOTHING: ["Sorting", "Logistics"],
  EDUCATION: ["Teaching", "Mentoring"],
  MEDICAL: ["Medical Aid", "First Aid"],
  FUNDS: ["Fundraising"],
  VOLUNTEER_TIME: ["Field Work"],
  SHELTER: ["Logistics", "Field Work"],
  DISASTER_RELIEF: ["First Aid", "Logistics", "Field Work"],
  WATER_SANITATION: ["Logistics", "Field Work"],
};

export const SKILL_KEYWORDS: Array<[RegExp, string]> = [
  [/teach|tutor|class|school|mentor|lesson/i, "Teaching"],
  [/driv|deliver|transport|van|logistic/i, "Driving & Logistics"],
  [/medic|nurse|doctor|camp|clinic|health|first aid/i, "Medical Aid"],
  [/cook|kitchen|meal|food/i, "Cooking"],
  [/sort|pack|warehouse|inventory/i, "Sorting & Packing"],
  [/design|social media|photo|video|content/i, "Design & Media"],
  [/account|audit|excel|data/i, "Accounting"],
];

/** Category scoring lexicon for the plain-text parser. */
export const CATEGORY_LEXICON: Array<[NeedCategory, RegExp]> = [
  ["FOOD", /\b(?:food|rice|chawal|wheat|atta|dal|lentils?|grocery|groceries|ration|rations|meal|meals|khichdi|khana|grain|grains|cooking oil|oil|biscuit|biscuits|snack|snacks|vegetable|vegetables|milk|bread)\b/i],
  ["CLOTHING", /\b(?:t[\s-]?shirts?|shirts?|garments?|blanket|blankets|sweater|sweaters|jacket|jackets|cloth|clothes|clothing|kapde|shawl|shawls|woollen|woolen|warm|cardigan|cardigans|sock|socks|uniform|uniforms|saree|sarees|kurta|kurtas|shoe|shoes|footwear)\b/i],
  ["EDUCATION", /\b(?:book|books|kitab|school|tuition|scholarship|scholarships|stationery|notebook|notebooks|school bag|school bags|exam|exams|fee|fees|library|tablet|tablets|computer|computers|laptop|laptops|phone|phones|mobile|mobiles|smartphone|smartphones|cellphone|cellphones|classroom|student|students)\b/i],
  ["MEDICAL", /\b(?:medic\w*|medical|surgery|surgeries|vaccine|vaccines|vaccination|hospital|hospitals|health camp|camp|oxygen|wheelchair|wheelchairs|medicine|medicines|dawai|insulin|dental|checkup|check-up|ambulance|blood)\b/i],
  ["FUNDS", /\b(?:fund|funds|money|rupee|rupees|lakh|lakhs|crore|crores|donation|donations|fundrais\w*|sponsor\w*|monetary|cash|paise)\b|₹/i],
  ["VOLUNTEER_TIME", /\b(?:volunteer|volunteers|volunteering|hour|hours|weekend|weekends|teach|teaching|tutor|tutors|tutoring|mentor|mentoring|coach|coaching|help out|manpower|people to|hands)\b/i],
  ["SHELTER", /\b(?:shelter|shelters|tarpaulin|tents?|housing|night shelter|raincoat|bedding|mattress)\b/i],
  ["DISASTER_RELIEF", /\b(?:flood|floods|cyclone|earthquake|disaster|emergency kit|rescue|relief camp)\b/i],
  ["WATER_SANITATION", /\b(?:water|drinking water|purifier|filter|sanitation|hygiene|toilet|soap|sanitary)\b/i],
];
