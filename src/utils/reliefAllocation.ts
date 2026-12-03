import type { Family, FamilyNeedItem, NeedsPriorityLevel, UrgencyLevel } from "../types";

export interface ReliefAllocationInput {
  score?: number;
  priorityLevel?: NeedsPriorityLevel;
  urgency?: UrgencyLevel;
  members: number;
  infantsToddlers?: number;
  seniors?: number;
  pwds?: number;
  pregnantOrLactatingMembers?: number;
  femaleMenstruatingAge?: number;
}

export interface ReliefPack {
  id: string;
  label: string;
  quantity: number;
  unit: string;
  unitPricePhp: number;
  contents: string[];
  tierGroup: "base" | "per_capita" | "vulnerable";
}

export interface ItemizedPackContents {
  letter: "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L";
  title: string;
  quantity: number;
  unit: string;
  contents: string[];
}

export interface ReliefAllocationPlan {
  priorityLevel: NeedsPriorityLevel;
  priorityLabel: string;
  wave: 1 | 2 | 3 | 4;
  waveLabel: string;
  waveWindow: string;
  members: number;
  baseHouseholdPacks: ReliefPack[];
  perCapitaRations: ReliefPack[];
  vulnerableCareAddOns: ReliefPack[];
  itemizedContents: ItemizedPackContents[];
  physicalSummary: string[];
  items: FamilyNeedItem[];
  estimatedValuePhp: number;
}

const PRIORITY_DETAILS: Record<NeedsPriorityLevel, {
  label: string;
  wave: 1 | 2 | 3 | 4;
  window: string;
}> = {
  very_high: { label: "Very High Priority", wave: 1, window: "0–48 hrs" },
  high: { label: "High Priority", wave: 2, window: "48–72 hrs" },
  moderate: { label: "Moderate Priority", wave: 3, window: "Days 3–5" },
  low: { label: "Low Priority", wave: 4, window: "Day 5+ / Buffer" },
};

const URGENCY_TO_PRIORITY: Record<UrgencyLevel, NeedsPriorityLevel> = {
  "Very High Priority": "very_high",
  "High Priority": "high",
  "Moderate Priority": "moderate",
  "Low Priority": "low",
};

const PACK_UNIT_PRICE_PHP: Record<string, number> = {
  "base-shelter-kit": 8200,
  "base-sanitation-kit": 1400,
  "base-cooking-kit": 3400,
  "individual-full-food-ration": 680,
  "individual-water-ration": 75,
  "individual-hygiene-sleep-kit": 560,
  "sanitary-napkin-pack": 180,
  "infant-toddler-care-pack": 950,
  "senior-pwd-care-pack": 720,
  "base-light-repair-kit": 3200,
  "individual-standard-food-ration": 420,
  "individual-basic-hygiene-kit": 360,
  "individual-supplemental-food-ration": 280,
  "maternal-care-pack": 850,
};

const PACK_CONTENTS = {
  shelter: [
    "2 heavy-duty tarpaulins / trapal (4m × 5m)",
    "20m nylon rope (8mm)",
    "1 solar rechargeable lantern",
    "1 claw hammer",
    "1 handsaw",
    "1kg assorted common nails",
    "1 pair work gloves",
  ],
  sanitation: [
    "1 collapsible 10L water jerrycan",
    "1 strip / 10 water purification tablets",
    "1 bar laundry detergent soap",
    "2 rolls tissue paper",
    "1 bottle rubbing alcohol (250ml)",
    "1 pack garbage bags (10 pcs)",
  ],
  cooking: [
    "1 medium aluminum kaldero with lid",
    "1 kawali frying pan",
    "1 sandok ladle",
    "1 portable butane stove with 2 butane canisters, or 2 boxes waterproof matches with charcoal pack",
  ],
  fullFood: [
    "1.5kg well-milled rice",
    "1 can corned beef / beef loaf (150g)",
    "1 can sardines (155g)",
    "1 can tuna flakes (155g)",
    "2 sachets powdered cereal, chocolate malt, or 3-in-1 coffee",
    "1 pack biscuits / crackers",
  ],
  water: ["3 liters bottled potable water"],
  hygieneSleep: [
    "1 single woven banig mat",
    "1 fleece blanket",
    "1 bath soap (90g)",
    "1 toothbrush",
    "1 small toothpaste",
    "2 sachets shampoo",
    "1 small towel",
  ],
  infant: [
    "10 pcs diapers",
    "1 pack baby wipes",
    "1 small box infant cereal",
    "1 baby blanket",
  ],
  seniorPwd: [
    "6 pcs adult diapers if needed",
    "1 personal first-aid pouch with bandages, antiseptic wipes, and ORS",
    "1 emergency whistle",
  ],
  lightRepair: [
    "1 solar rechargeable lantern or heavy-duty LED flashlight with batteries",
    "1 medium tarpaulin / trapal (3m × 4m)",
    "10m nylon rope",
    "1 roll heavy-duty duct tape",
  ],
  standardFood: [
    "1.5kg well-milled rice",
    "1 can sardines (155g)",
    "1 can corned beef or tuna (155g)",
    "1 sachet powdered cereal, malt drink, or coffee",
  ],
  basicHygiene: [
    "1 bath soap (90g)",
    "1 toothbrush",
    "1 small tube toothpaste",
    "2 sachets shampoo",
  ],
  supplementalFood: [
    "1kg well-milled rice",
    "1 can sardines (155g)",
    "1 sachet powdered cereal, malt drink, or coffee",
  ],
  maternalCare: [
    "Maternal hygiene and recovery supplies",
    "Sealed nutrition items for a pregnant or lactating member",
    "Local health-center referral information",
  ],
} as const;

function validCount(value: number | undefined, maximum: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(maximum, Math.max(0, Math.floor(value ?? 0)));
}

function priorityFromScore(score: number): NeedsPriorityLevel {
  if (score >= 4) return "very_high";
  if (score >= 3) return "high";
  if (score >= 2) return "moderate";
  return "low";
}

export function calculateReliefAllocation(input: ReliefAllocationInput): ReliefAllocationPlan {
  const members = Math.max(1, Math.floor(Number.isFinite(input.members) ? input.members : 1));
  const infants = validCount(input.infantsToddlers, members);
  const seniors = validCount(input.seniors, members);
  const pwds = validCount(input.pwds, members);
  const pregnantOrLactatingMembers = validCount(input.pregnantOrLactatingMembers, members);
  const menstruatingMembers = validCount(input.femaleMenstruatingAge, members);
  const priorityLevel = input.priorityLevel
    ?? (typeof input.score === "number" && Number.isFinite(input.score)
      ? priorityFromScore(input.score)
      : input.urgency ? URGENCY_TO_PRIORITY[input.urgency] : "moderate");
  const priority = PRIORITY_DETAILS[priorityLevel];
  const baseHouseholdPacks: ReliefPack[] = [];
  const perCapitaRations: ReliefPack[] = [];
  const vulnerableCareAddOns: ReliefPack[] = [];
  const itemizedContents: ItemizedPackContents[] = [];

  function addPack(
    target: ReliefPack[],
    group: ReliefPack["tierGroup"],
    id: string,
    label: string,
    quantity: number,
    unit: string,
    contents: readonly string[],
    letter: ItemizedPackContents["letter"],
    contentTitle = label,
  ) {
    if (quantity <= 0) return;
    target.push({
      id,
      label,
      quantity,
      unit,
      unitPricePhp: PACK_UNIT_PRICE_PHP[id],
      contents: [...contents],
      tierGroup: group,
    });
    itemizedContents.push({
      letter,
      title: contentTitle,
      quantity,
      unit,
      contents: [...contents],
    });
  }

  if (priorityLevel === "very_high") {
    addPack(baseHouseholdPacks, "base", "base-shelter-kit", "Base Emergency Shelter Kit", 1, "household kit", PACK_CONTENTS.shelter, "A");
    addPack(baseHouseholdPacks, "base", "base-sanitation-kit", "Base Household Sanitation Kit", 1, "household kit", PACK_CONTENTS.sanitation, "B");
    addPack(baseHouseholdPacks, "base", "base-cooking-kit", "Base Cooking & Kitchen Kit", 1, "household kit", PACK_CONTENTS.cooking, "C");
    addPack(perCapitaRations, "per_capita", "individual-full-food-ration", "Individual Full Food Ration", members, "person", PACK_CONTENTS.fullFood, "D");
    addPack(perCapitaRations, "per_capita", "individual-water-ration", "Individual Water Ration", members, "person", PACK_CONTENTS.water, "E");
    const hygieneContents: string[] = [...PACK_CONTENTS.hygieneSleep];
    if (menstruatingMembers > 0) hygieneContents.push(`${menstruatingMembers} pack${menstruatingMembers === 1 ? "" : "s"} sanitary napkins (${menstruatingMembers} female member${menstruatingMembers === 1 ? "" : "s"} of menstruating age)`);
    addPack(perCapitaRations, "per_capita", "individual-hygiene-sleep-kit", "Individual Hygiene & Sleep Kit", members, "person", hygieneContents, "F");
    if (menstruatingMembers > 0) {
      perCapitaRations.push({
        id: "sanitary-napkin-pack",
        label: "Sanitary Napkin Pack",
        quantity: menstruatingMembers,
        unit: "female member",
        unitPricePhp: PACK_UNIT_PRICE_PHP["sanitary-napkin-pack"],
        contents: ["1 pack sanitary napkins per female member of menstruating age"],
        tierGroup: "per_capita",
      });
    }
    addPack(vulnerableCareAddOns, "vulnerable", "infant-toddler-care-pack", "Infant/Toddler Care Pack (0–3 yrs)", infants, "dependent", PACK_CONTENTS.infant, "G");
    addPack(vulnerableCareAddOns, "vulnerable", "senior-pwd-care-pack", "Senior / PWD Care Pack", seniors + pwds, "senior / PWD", PACK_CONTENTS.seniorPwd, "H");
  } else if (priorityLevel === "high") {
    addPack(baseHouseholdPacks, "base", "base-light-repair-kit", "Base Light & Repair Kit", 1, "household kit", PACK_CONTENTS.lightRepair, "I");
    addPack(baseHouseholdPacks, "base", "base-sanitation-kit", "Base Household Sanitation Kit", 1, "household kit", PACK_CONTENTS.sanitation, "B");
    addPack(perCapitaRations, "per_capita", "individual-full-food-ration", "Individual Full Food Ration", members, "person", PACK_CONTENTS.fullFood, "D");
    addPack(perCapitaRations, "per_capita", "individual-water-ration", "Individual Water Ration", members, "person", PACK_CONTENTS.water, "E");
    const hygieneContents: string[] = [...PACK_CONTENTS.hygieneSleep];
    if (menstruatingMembers > 0) hygieneContents.push(`${menstruatingMembers} pack${menstruatingMembers === 1 ? "" : "s"} sanitary napkins (${menstruatingMembers} female member${menstruatingMembers === 1 ? "" : "s"} of menstruating age)`);
    addPack(perCapitaRations, "per_capita", "individual-hygiene-sleep-kit", "Individual Hygiene & Sleep Kit", members, "person", hygieneContents, "F");
    if (menstruatingMembers > 0) {
      perCapitaRations.push({
        id: "sanitary-napkin-pack",
        label: "Sanitary Napkin Pack",
        quantity: menstruatingMembers,
        unit: "female member",
        unitPricePhp: PACK_UNIT_PRICE_PHP["sanitary-napkin-pack"],
        contents: ["1 pack sanitary napkins per female member of menstruating age"],
        tierGroup: "per_capita",
      });
    }
  } else if (priorityLevel === "moderate") {
    addPack(baseHouseholdPacks, "base", "base-sanitation-kit", "Base Household Sanitation Kit", 1, "household kit", PACK_CONTENTS.sanitation, "B");
    addPack(perCapitaRations, "per_capita", "individual-standard-food-ration", "Individual Standard Food Ration", members, "person", PACK_CONTENTS.standardFood, "J", "Moderate Priority Food Ration");
    addPack(perCapitaRations, "per_capita", "individual-basic-hygiene-kit", "Individual Basic Hygiene Kit", members, "person", PACK_CONTENTS.basicHygiene, "J", "Moderate Priority Hygiene Kit");
  } else {
    addPack(perCapitaRations, "per_capita", "individual-supplemental-food-ration", "Individual Supplemental Food Ration", members, "person", PACK_CONTENTS.supplementalFood, "K");
  }

  addPack(
    vulnerableCareAddOns,
    "vulnerable",
    "maternal-care-pack",
    "Maternal Care Pack (Pregnant / Lactating Member)",
    pregnantOrLactatingMembers,
    "pregnant / lactating member",
    PACK_CONTENTS.maternalCare,
    "L",
  );

  const packs = [...baseHouseholdPacks, ...perCapitaRations, ...vulnerableCareAddOns];
  const items = packs.map((pack) => ({
    id: pack.id,
    label: pack.label,
    quantity: pack.quantity,
    unitCostPhp: pack.unitPricePhp,
  }));
  const physicalSummary = [
    ...baseHouseholdPacks.map((pack) => `${pack.quantity} × ${pack.label}`),
    ...(priorityLevel === "very_high" || priorityLevel === "high"
      ? [
          `${members * 1.5} kg well-milled rice`,
          `${members} cans corned beef / beef loaf`,
          `${members} cans sardines`,
          `${members} cans tuna flakes`,
          `${members * 2} cereal / malt / coffee sachets`,
          `${members} packs biscuits / crackers`,
          `${members * 3} L bottled potable water`,
          `${members} banig mats`,
          `${members} fleece blankets`,
          `${members} bath soaps`,
          `${members} toothbrushes`,
          `${members} small toothpastes`,
          `${members * 2} shampoo sachets`,
          `${members} small towels`,
        ]
      : priorityLevel === "moderate"
        ? [
            `${members * 1.5} kg well-milled rice`,
            `${members} cans sardines`,
            `${members} cans corned beef or tuna`,
            `${members} cereal / malt / coffee sachets`,
            `${members} bath soaps`,
            `${members} toothbrushes`,
            `${members} small toothpastes`,
            `${members * 2} shampoo sachets`,
          ]
        : [
            `${members} kg well-milled rice`,
            `${members} cans sardines`,
            `${members} cereal / malt / coffee sachets`,
          ]),
    ...(menstruatingMembers > 0 && (priorityLevel === "very_high" || priorityLevel === "high")
      ? [`${menstruatingMembers} sanitary napkin packs`]
      : []),
    ...vulnerableCareAddOns.map((pack) => `${pack.quantity} × ${pack.label}`),
  ];

  return {
    priorityLevel,
    priorityLabel: priority.label,
    wave: priority.wave,
    waveLabel: `Wave ${priority.wave}`,
    waveWindow: priority.window,
    members,
    baseHouseholdPacks,
    perCapitaRations,
    vulnerableCareAddOns,
    itemizedContents,
    physicalSummary,
    items,
    estimatedValuePhp: items.reduce((total, item) => total + item.quantity * item.unitCostPhp, 0),
  };
}

export function getFamilyReliefAllocation(family: Family): ReliefAllocationPlan {
  const assessment = family.latestNeedsAssessment;
  return calculateReliefAllocation({
    score: assessment?.weightedScore,
    priorityLevel: assessment?.priorityLevel,
    urgency: family.urgency,
    members: family.members ?? family.householdSize,
    infantsToddlers: family.infantsToddlers,
    seniors: family.seniors,
    pwds: family.pwds,
    pregnantOrLactatingMembers: family.pregnantOrLactatingMembers,
    femaleMenstruatingAge: family.femaleMenstruatingAge,
  });
}
