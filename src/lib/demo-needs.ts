import { embed, needEmbeddingText } from "./embeddings";
import type { NeedCategory, Urgency } from "./constants";

export interface CatalogNeed {
  id: string;
  title: string;
  ngoName: string;
  category: NeedCategory;
  urgency: Urgency;
  quantityRequired: number;
  quantityFulfilled: number;
  unit: string;
  locationCity: string;
  lat: number;
  lng: number;
  requiredSkills: string[];
  embedding: number[];
}

export const FALLBACK_NEEDS_CATALOG: CatalogNeed[] = [
  {
    id: "need-funds-winter-ration",
    title: "Winter ration kits procurement for 500 vulnerable families",
    ngoName: "Annapurna Relief Trust",
    category: "FUNDS",
    urgency: "HIGH",
    quantityRequired: 250000,
    quantityFulfilled: 96500,
    unit: "rupee",
    locationCity: "Delhi",
    lat: 28.5245,
    lng: 77.2066,
    requiredSkills: [],
    embedding: embed(
      needEmbeddingText({
        title: "Winter ration kits procurement for 500 vulnerable families",
        rawText: "Appealing for ₹250000 in funds to procure winter ration kits for 500 families in Delhi within a week",
        category: "FUNDS",
        locationCity: "Delhi",
        unit: "rupee",
        requiredSkills: [],
      })
    ),
  },
  {
    id: "need-clothing-blankets",
    title: "78 blankets and warm sweaters for pavement families in Andheri",
    ngoName: "Asha Kiran Foundation",
    category: "CLOTHING",
    urgency: "HIGH",
    quantityRequired: 78,
    quantityFulfilled: 41,
    unit: "blanket",
    locationCity: "Mumbai",
    lat: 19.1197,
    lng: 72.8464,
    requiredSkills: [],
    embedding: embed(
      needEmbeddingText({
        title: "78 blankets and warm sweaters for pavement families in Andheri",
        rawText: "Urgently need 78 blankets and sweaters for pavement families in Andheri Mumbai before Friday",
        category: "CLOTHING",
        locationCity: "Mumbai",
        unit: "blanket",
        requiredSkills: [],
      })
    ),
  },
  {
    id: "need-food-meals",
    title: "600 cooked meal kits for daily-wage workers at Saket shelter",
    ngoName: "Annapurna Relief Trust",
    category: "FOOD",
    urgency: "HIGH",
    quantityRequired: 600,
    quantityFulfilled: 312,
    unit: "kit",
    locationCity: "Delhi",
    lat: 28.5245,
    lng: 77.2066,
    requiredSkills: [],
    embedding: embed(
      needEmbeddingText({
        title: "600 cooked meal kits for daily-wage workers at Saket shelter",
        rawText: "Need 600 cooked meal kits for daily-wage workers at the Saket shelter in Delhi",
        category: "FOOD",
        locationCity: "Delhi",
        unit: "kit",
        requiredSkills: [],
      })
    ),
  },
  {
    id: "need-medical-eyecamp",
    title: "Free eye-care and cataract screening camp for 200 seniors",
    ngoName: "Umeed Health Mission Trust",
    category: "MEDICAL",
    urgency: "MEDIUM",
    quantityRequired: 200,
    quantityFulfilled: 45,
    unit: "checkup",
    locationCity: "Delhi",
    lat: 28.6139,
    lng: 77.209,
    requiredSkills: ["Medical Aid", "First Aid"],
    embedding: embed(
      needEmbeddingText({
        title: "Free eye-care and cataract screening camp for 200 seniors",
        rawText: "Organising a free eye-care camp for 200 senior citizens in Okhla Delhi early next month",
        category: "MEDICAL",
        locationCity: "Delhi",
        unit: "checkup",
        requiredSkills: ["Medical Aid"],
      })
    ),
  },
  {
    id: "need-education-tablets",
    title: "40 tablets for digital classrooms for girls in Koramangala",
    ngoName: "Goonj Karnataka Initiative",
    category: "EDUCATION",
    urgency: "MEDIUM",
    quantityRequired: 40,
    quantityFulfilled: 14,
    unit: "tablet",
    locationCity: "Bengaluru",
    lat: 12.9716,
    lng: 77.5946,
    requiredSkills: ["Teaching"],
    embedding: embed(
      needEmbeddingText({
        title: "40 tablets for digital classrooms for girls in Koramangala",
        rawText: "We require 40 tablets for digital classrooms for girls in Koramangala Bengaluru this month",
        category: "EDUCATION",
        locationCity: "Bengaluru",
        unit: "tablet",
        requiredSkills: ["Teaching"],
      })
    ),
  },
];
