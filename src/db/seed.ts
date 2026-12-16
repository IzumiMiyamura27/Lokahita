import "dotenv/config";
import { sql } from "drizzle-orm";
import { db } from "./index";
import {
  auditLogs,
  donations,
  needs,
  ngoVerifications,
  ngos,
  users,
  volunteerMatches,
} from "./schema";
import { extractNeedFromText } from "../lib/ai";
import { embed, needEmbeddingText } from "../lib/embeddings";
import { DEMO } from "../lib/constants";
import { hashPassword } from "../lib/auth";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seed data is disabled in production");
  }
  const check = await db.execute<{ count: number }>(sql`select count(*)::int as count from users`);
  const count = Number(check.rows?.[0]?.count ?? 0);
  if (count > 0) {
    console.log(`Seed skipped — database already has ${count} users.`);
    process.exit(0);
  }

  console.log("Seeding Lokahita demo data…");

  // Local demo accounts need a documented login so the complete workflows can
  // be exercised. Never seed these accounts into a production database.
  const demoPassword = process.env.DEMO_ACCOUNT_PASSWORD ?? "Lokahita-Demo-2026!";
  const { salt: demoSalt, hash: demoHash } = hashPassword(demoPassword);
  const auth = { passwordHash: demoHash, passwordSalt: demoSalt };

  /* Actors */
  const [admin] = await db
    .insert(users)
    .values({ name: "Lokahita Ops", email: DEMO.adminEmail, role: "ADMIN", city: "Mumbai", ...auth })
    .returning();
  const [donor] = await db
    .insert(users)
    .values({ name: "Aarav Mehta", email: DEMO.donorEmail, role: "DONOR", city: "Mumbai", lat: 19.076, lng: 72.8777, ...auth })
    .returning();
  await db.insert(users).values([
    { name: "Priya Nair", email: "priya@demo.lokahita.in", role: "DONOR", city: "Bengaluru", lat: 12.9716, lng: 77.5946, ...auth },
    { name: "Rohan Kapoor", email: "rohan@demo.lokahita.in", role: "DONOR", city: "Delhi", lat: 28.6139, lng: 77.209, ...auth },
  ]);
  const [volunteerIsha] = await db
    .insert(users)
    .values({
      name: "Isha Rao",
      email: DEMO.volunteerEmail,
      role: "VOLUNTEER",
      city: "Mumbai",
      lat: 19.066,
      lng: 72.8263,
      skills: ["Teaching", "Driving & Logistics", "Sorting & Packing", "Design & Media"],
      ...auth,
    })
    .returning();
  const [volunteerKabir] = await db
    .insert(users)
    .values({ name: "Kabir Anand", email: "kabir@demo.lokahita.in", role: "VOLUNTEER", city: "Delhi", lat: 28.61, lng: 77.22, skills: ["Medical Aid", "First Aid"], ...auth })
    .returning();

  /* NGOs */
  const orgUsers = await db
    .insert(users)
    .values([
      { name: "Asha Kiran Foundation", email: DEMO.primaryNgoEmail, role: "NGO", city: "Mumbai", lat: 19.1197, lng: 72.8464, ...auth },
      { name: "Annapurna Relief Trust", email: "namaste@annapurnatrust.org", role: "NGO", city: "Delhi", lat: 28.5245, lng: 77.2066, ...auth },
      { name: "Diya Education Collective", email: "hello@diyacollective.org", role: "NGO", city: "Bengaluru", lat: 12.9352, lng: 77.6245, ...auth },
      { name: "Navjeevan Seva Mandal", email: "contact@navjeevan.org", role: "NGO", city: "Pune", lat: 18.5314, lng: 73.8446, ...auth },
      { name: "Umeed Health Mission", email: "care@umeedmission.org", role: "NGO", city: "Jaipur", lat: 26.85, lng: 75.8, ...auth },
    ])
    .returning();

  const ngoRows = await db
    .insert(ngos)
    .values([
      { userId: orgUsers[0].id, name: "Asha Kiran Foundation", registeredName: "Asha Kiran Foundation Trust", mission: "Winter relief and dignity for Mumbai's pavement communities.", city: "Mumbai", lat: 19.1197, lng: 72.8464, isVerified: true, badge: "VERIFIED" },
      { userId: orgUsers[1].id, name: "Annapurna Relief Trust", registeredName: "Annapurna Relief Charitable Trust", mission: "No one in Delhi sleeps hungry. Rations, kitchens, dignity.", city: "Delhi", lat: 28.5245, lng: 77.2066, isVerified: true, badge: "VERIFIED" },
      { userId: orgUsers[2].id, name: "Diya Education Collective", registeredName: "Diya Education Collective Society", mission: "Digital classrooms for first-generation learners in Bengaluru.", city: "Bengaluru", lat: 12.9352, lng: 77.6245, isVerified: false },
      { userId: orgUsers[3].id, name: "Navjeevan Seva Mandal", registeredName: "Navjeevan Seva Mandal Sanstha", mission: "Mobility and medical dignity for senior citizens in Pune.", city: "Pune", lat: 18.5314, lng: 73.8446, isVerified: false },
      { userId: orgUsers[4].id, name: "Umeed Health Mission", registeredName: "Umeed Health Mission Trust", mission: "Free rural health camps across eastern Rajasthan.", city: "Jaipur", lat: 26.85, lng: 75.8, isVerified: false },
    ])
    .returning();

  /* Verification records */
  await db.insert(ngoVerifications).values([
    {
      ngoId: ngoRows[0].id, status: "VERIFIED", darpanId: "IN/2019/0234567", panNumber: "AASTA4182E",
      doc80gUrl: "https://files.lokahita.in/ashakiran/80g.pdf", docPanUrl: "https://files.lokahita.in/ashakiran/pan.pdf",
      docRegCertUrl: "https://files.lokahita.in/ashakiran/reg.pdf", bankAccountNumber: "50200041829017", bankIfsc: "HDFC0001207",
      bankAccountHolderName: "Asha Kiran Foundation Trust", aiFuzzyMatchScore: 97.4,
      aiOcrText: "CERTIFICATE UNDER SECTION 80G… PAN AASTA4182E… DARPAN IN/2019/0234567", reviewedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 40),
    },
    {
      ngoId: ngoRows[1].id, status: "VERIFIED", darpanId: "IN/2017/0019823", panNumber: "AABTA9034C",
      doc80gUrl: "https://files.lokahita.in/annapurna/80g.pdf", docPanUrl: "https://files.lokahita.in/annapurna/pan.pdf",
      docRegCertUrl: "https://files.lokahita.in/annapurna/reg.pdf", bankAccountNumber: "917020055231190", bankIfsc: "SBIN0000691",
      bankAccountHolderName: "Annapurna Relief Charitable Trust", aiFuzzyMatchScore: 95.1,
      aiOcrText: "CERTIFICATE UNDER SECTION 80G… PAN AABTA9034C… DARPAN IN/2017/0019823", reviewedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 90),
    },
    {
      ngoId: ngoRows[2].id, status: "PENDING_VERIFICATION", darpanId: "IN/2021/0345218", panNumber: "AACTD6712F",
      doc80gUrl: "https://files.lokahita.in/diya/80g.pdf", docPanUrl: "https://files.lokahita.in/diya/pan.pdf",
      docRegCertUrl: "https://files.lokahita.in/diya/reg.pdf", bankAccountNumber: "6541230098712", bankIfsc: "ICIC0000441",
      bankAccountHolderName: "Diya Education Collective Society", aiFuzzyMatchScore: 92.6,
      aiOcrText: "CERTIFICATE UNDER SECTION 80G… PAN AACTD6712F… DARPAN IN/2021/0345218",
    },
    {
      ngoId: ngoRows[3].id, status: "PENDING_VERIFICATION", darpanId: "IN/2015/0007612", panNumber: "AAKCN5520J",
      doc80gUrl: "https://files.lokahita.in/navjeevan/80g.pdf", docPanUrl: "https://files.lokahita.in/navjeevan/pan.pdf",
      docRegCertUrl: "https://files.lokahita.in/navjeevan/reg.pdf", bankAccountNumber: "002911009988", bankIfsc: "KKBK0002031",
      bankAccountHolderName: "N J Mandal (Current A/c)", aiFuzzyMatchScore: 58.2,
      aiOcrText: "CERTIFICATE UNDER SECTION 80G… PAN AAKCN5520J… DARPAN IN/2015/0007612",
    },
    {
      ngoId: ngoRows[4].id, status: "PENDING_VERIFICATION", darpanId: "IN/2022/0449901", panNumber: "AASTU3348M",
      doc80gUrl: "https://files.lokahita.in/umeed/80g.pdf", docPanUrl: "https://files.lokahita.in/umeed/pan.pdf",
      docRegCertUrl: "https://files.lokahita.in/umeed/reg.pdf", bankAccountNumber: "50100331198211", bankIfsc: "HDFC0000912",
      bankAccountHolderName: "Umeed Health Mission Trust", aiFuzzyMatchScore: 84.9,
      aiOcrText: "CERTIFICATE UNDER SECTION 80G… PAN AASTU3348M… DARPAN IN/2022/0449901",
    },
  ]);

  /* Needs — authored in plain text, parsed + embedded with the same AI engine */
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000);

  interface SeedNeed {
    ngoIdx: number;
    raw: string;
    qty: [number, number];
    status: (typeof needs.$inferSelect)["status"];
    proofDueAt?: Date | null;
    raised?: number;
  }

  const seedNeeds: SeedNeed[] = [
    { ngoIdx: 0, raw: "Urgently need 78 blankets and sweaters for pavement families in Andheri, Mumbai before Friday this week", qty: [78, 41], status: "PARTIALLY_FULFILLED" },
    { ngoIdx: 1, raw: "Need 600 cooked meal kits for daily-wage workers at the Saket shelter in Delhi within 10 days", qty: [600, 312], status: "PARTIALLY_FULFILLED" },
    { ngoIdx: 2, raw: "We require 40 tablets for digital classrooms for girls in Koramangala, Bengaluru this month", qty: [40, 9], status: "OPEN" },
    { ngoIdx: 0, raw: "Looking for 48 volunteer hours of English teaching for shelter children in Bandra, Mumbai this weekend", qty: [48, 12], status: "OPEN" },
    { ngoIdx: 1, raw: "Organising a free eye-care camp for 200 senior citizens in Okhla, Delhi early next month", qty: [200, 0], status: "OPEN" },
    { ngoIdx: 1, raw: "Appealing for ₹250000 in funds to procure winter ration kits for 500 families in Delhi within a week", qty: [250000, 96500], status: "PARTIALLY_FULFILLED" },
    { ngoIdx: 4, raw: "Need 700 kg rice and dal for the community kitchen in Malviya Nagar, Jaipur in 3 weeks", qty: [700, 260], status: "PARTIALLY_FULFILLED" },
    { ngoIdx: 3, raw: "Need 30 wheelchairs for elderly residents at our Kothrud hospice in Pune this month", qty: [30, 11], status: "PARTIALLY_FULFILLED" },
    { ngoIdx: 0, raw: "Distributed 120 school uniforms to children in Dharavi, Mumbai before the term opened", qty: [120, 120], status: "CLOSED_VERIFIED" },
    { ngoIdx: 0, raw: "Supplied 300 menstrual hygiene kits to adolescent girls in Kurla, Mumbai last week", qty: [300, 300], status: "PROOF_PENDING", proofDueAt: inDays(9) },
  ];

  const insertedNeeds: (typeof needs.$inferSelect)[] = [];
  for (const sn of seedNeeds) {
    const ex = extractNeedFromText(sn.raw);
    const ngo = ngoRows[sn.ngoIdx];
    const vector = embed(
      needEmbeddingText({
        title: ex.suggested_title,
        rawText: sn.raw,
        category: ex.category,
        locationCity: ex.location,
        unit: ex.unit,
        requiredSkills: ex.required_skills,
      }),
    );
    const [row] = await db
      .insert(needs)
      .values({
        ngoId: ngo.id,
        title: ex.suggested_title,
        rawText: sn.raw,
        category: ex.category,
        urgency: ex.urgency,
        quantityRequired: sn.qty[0],
        quantityFulfilled: sn.qty[1],
        unit: sn.raw.includes("₹") ? "rupee" : ex.unit,
        locationCity: ex.location,
        lat: ex.lat,
        lng: ex.lng,
        deadline: inDays(ex.deadline_days + 2),
        proofDueAt: sn.proofDueAt ?? null,
        requiredSkills: ex.required_skills,
        status:
          sn.status === "CLOSED_VERIFIED"
            ? "CLOSED_VERIFIED"
            : sn.status === "PROOF_PENDING"
              ? "PROOF_PENDING"
              : sn.qty[1] > 0
                ? "PARTIALLY_FULFILLED"
                : sn.status,
        aiExtraction: JSON.parse(JSON.stringify(ex)) as Record<string, unknown>,
        embedding: vector,
        raisedInPaise: sn.qty[1] > 0 ? sn.qty[1] * 12_000 : 0,
        proofInvoicesUrl: sn.status === "CLOSED_VERIFIED" ? ["https://cdn.lokahita.in/proof/uniforms-invoice-118.pdf"] : [],
        proofPhotosUrl: sn.status === "CLOSED_VERIFIED" ? ["https://cdn.lokahita.in/proof/uniforms-day1.jpg", "https://cdn.lokahita.in/proof/uniforms-day2.jpg"] : [],
      })
      .returning();
    insertedNeeds.push(row);
  }

  /* Successful donations (drives the stats + receipt downloads) */
  const mkDonation = async (
    ngoIdx: number,
    needIdx: number,
    rupees: number,
    units: number,
    daysAgo: number,
    donorName: string,
    donorPan: string,
    receiptSeq: number,
  ) => {
    const ngo = ngoRows[ngoIdx];
    const [d] = await db
      .insert(donations)
      .values({
        donorId: donor.id,
        ngoId: ngo.id,
        needId: insertedNeeds[needIdx].id,
        amountInPaise: rupees * 100,
        units,
        status: "SUCCESS",
        razorpayOrderId: `order_seed${needIdx}${receiptSeq}`,
        razorpayPaymentId: `pay_seed${needIdx}${receiptSeq}`,
        razorpaySignature: "seeded-demo-signature",
        receiptNumber: `DONATION/2026-2027/${String(receiptSeq).padStart(5, "0")}`,
        is80gIssued: false,
        donorName,
        donorPan,
        confirmedAt: new Date(Date.now() - daysAgo * 86_400_000),
      })
      .returning();
    return d;
  };

  await mkDonation(0, 0, 2500, 10, 3, "Aarav Mehta", "BQKPM2214F", 1);
  await mkDonation(0, 9, 1200, 12, 6, "Priya Nair", "AXTPN8831G", 2);
  await mkDonation(1, 1, 5000, 100, 2, "Rohan Kapoor", "CMPRK5542K", 3);
  await mkDonation(1, 5, 10000, 10000, 4, "Aarav Mehta", "BQKPM2214F", 4);
  await mkDonation(0, 8, 3000, 30, 12, "Priya Nair", "AXTPN8831G", 5);
  await mkDonation(0, 3, 800, 2, 1, "Aarav Mehta", "BQKPM2214F", 6);

  /* Volunteer matches */
  await db.insert(volunteerMatches).values([
    { volunteerId: volunteerIsha.id, needId: insertedNeeds[3].id, status: "COMPLETED", matchScore: 87.5, loggedHours: 6, ngoFeedbackRating: 5 },
    { volunteerId: volunteerIsha.id, needId: insertedNeeds[0].id, status: "ACCEPTED", matchScore: 74.2, loggedHours: 0 },
    { volunteerId: volunteerKabir.id, needId: insertedNeeds[4].id, status: "ACCEPTED", matchScore: 81.9, loggedHours: 0 },
  ]);

  await db.insert(auditLogs).values({
    actorId: admin.id,
    action: "DEMO_DATASET_SEEDED",
    entityType: "system",
    meta: { ngos: ngoRows.length, needs: insertedNeeds.length },
  });

  console.log(`Seed complete — ${ngoRows.length} NGOs, ${insertedNeeds.length} needs, donation history ready.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
