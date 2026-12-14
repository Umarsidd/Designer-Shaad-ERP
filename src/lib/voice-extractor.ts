import type { VoiceExtractedGarment, VoiceExtractedOrder, OrderType, UrgencyLevel } from "./types";
import { DEFAULT_STAGES } from "./types";

const GARMENT_KEYWORDS: { pattern: RegExp; name: string; category: string }[] = [
  { pattern: /\bbridal\s+blouse\b/i, name: "Bridal Blouse", category: "Blouse" },
  { pattern: /\bblouse\b/i, name: "Blouse", category: "Blouse" },
  { pattern: /\bbridal\s+lehenga\b/i, name: "Bridal Lehenga", category: "Lehenga" },
  { pattern: /\blehenga\b/i, name: "Lehenga", category: "Lehenga" },
  { pattern: /\bkurta\s+pajama\b/i, name: "Kurta Pajama", category: "Kurta" },
  { pattern: /\bkurta\b/i, name: "Kurta", category: "Kurta" },
  { pattern: /\bkurti\b/i, name: "Kurti", category: "Kurti" },
  { pattern: /\bsherwani\b/i, name: "Sherwani", category: "Sherwani" },
  { pattern: /\banarkali\b/i, name: "Anarkali", category: "Suit" },
  { pattern: /\bsalwar\s+suit\b|\bsuit\b/i, name: "Suit", category: "Suit" },
  { pattern: /\bsaree\b/i, name: "Saree", category: "Saree" },
  { pattern: /\bgown\b/i, name: "Gown", category: "Gown" },
  { pattern: /\bblazer\b/i, name: "Blazer", category: "Formal" },
  { pattern: /\bshirt\b/i, name: "Shirt", category: "Formal" },
  { pattern: /\bpant\b|\btrouser\b/i, name: "Trouser", category: "Formal" },
  { pattern: /\bdupatta\b/i, name: "Dupatta", category: "Dupatta" },
];

const COLOURS = [
  "maroon", "red", "crimson", "burgundy", "ivory", "cream", "white", "black",
  "gold", "golden", "champagne", "pink", "rose", "peach", "green", "emerald",
  "blue", "navy", "royal blue", "yellow", "mustard", "purple", "violet",
  "silver", "beige", "brown", "orange", "magenta", "turquoise", "teal",
];

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

function parseHindiNumberWord(word: string): number | null {
  const map: Record<string, number> = {
    ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, four: 4,
    paanch: 5, five: 5, chhe: 6, six: 6, saat: 7, seven: 7,
  };
  return map[word.toLowerCase()] ?? null;
}

function parseAmount(str: string): number | null {
  const cleaned = str.replace(/,/g, "").trim();
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseDeliveryDate(text: string): { date: string; ambiguous: boolean } {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return { date: iso[1], ambiguous: false };

  const dmy = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(20\d{2}))?\b/i);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = MONTHS[dmy[2].toLowerCase()];
    const now = new Date();
    let year = dmy[3] ? Number(dmy[3]) : now.getFullYear();
    if (!dmy[3] && month && day) {
      const candidate = new Date(year, month - 1, day);
      if (candidate < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
        year += 1;
      }
    }
    if (month && day >= 1 && day <= 31) {
      const mm = String(month).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      return { date: `${year}-${mm}-${dd}`, ambiguous: !dmy[3] };
    }
  }

  if (/\btomorrow\b|\bkal\b/i.test(text)) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return { date: d.toISOString().slice(0, 10), ambiguous: false };
  }
  if (/\bparso\b/i.test(text)) {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return { date: d.toISOString().slice(0, 10), ambiguous: false };
  }
  return { date: "", ambiguous: false };
}

export function extractOrderDeterministic(transcript: string): VoiceExtractedOrder {
  const text = transcript.trim();
  const uncertain: string[] = [];
  const followUps: string[] = [];

  // Customer name
  let customerName = "";
  const nameMatch =
    text.match(/(?:customer\s*(?:ka\s*)?naam|name\s*(?:is|hai)?|naam)\s+([A-Za-z][A-Za-z\s]{1,40}?)(?=\s+(?:hai|mobile|phone|number|whatsapp|,|\.|$))/i) ||
    text.match(/(?:for|client)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/);
  if (nameMatch) {
    customerName = nameMatch[1].replace(/\b(hai|ji|ka|ki)\b$/i, "").trim();
  }
  if (!customerName) {
    uncertain.push("customer_name");
    followUps.push("What is the customer's full name?");
  }

  // Mobile number
  const phoneMatch = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/) || text.match(/\b(\d{10})\b/);
  const mobile = phoneMatch ? phoneMatch[1] : "";
  if (!mobile) {
    uncertain.push("mobile");
    followUps.push("What is the customer's 10-digit mobile / WhatsApp number?");
  }

  // Order type
  let orderType: OrderType = "Custom Made";
  if (/\balteration\b|\bfitting\s+change\b|\btight\b|\bloose\b|\bchhota\b|\blamba\b/i.test(text)) {
    orderType = "Alteration";
  } else if (/customer\s*(?:ka\s*)?fabric|apna\s+kapda|customer\s+fabric/i.test(text)) {
    orderType = "Customer Fabric Stitching";
  }

  // Urgency
  let urgency: UrgencyLevel = "Normal";
  if (/\bbridal\b|\bnikah\b|\bshaadi\b|\bwedding\b|\bsangeet\b/i.test(text)) {
    urgency = "Bridal / Event";
  } else if (/\burgent\b|\bjaldi\b|\btomorrow\b|\bemergency\b/i.test(text)) {
    urgency = "Urgent";
  }

  // Garments
  const garments: VoiceExtractedGarment[] = [];
  const seenNames = new Set<string>();
  for (const gk of GARMENT_KEYWORDS) {
    const match = text.match(new RegExp(`(?:(\\d+|ek|do|teen|char|paanch|one|two|three)\\s+)?(${gk.pattern.source})`, "i"));
    if (match && !seenNames.has(gk.category === "Blouse" && gk.name === "Bridal Blouse" ? "Bridal Blouse" : gk.name)) {
      // Avoid adding plain "Blouse" if "Bridal Blouse" already matched
      if (gk.name === "Blouse" && seenNames.has("Bridal Blouse")) continue;
      if (gk.name === "Lehenga" && seenNames.has("Bridal Lehenga")) continue;
      seenNames.add(gk.name);

      const qtyToken = match[1];
      const qty = qtyToken ? (Number(qtyToken) || parseHindiNumberWord(qtyToken) || 1) : 1;

      // Look for colour near the garment or overall
      let colour = "";
      for (const c of COLOURS) {
        if (new RegExp(`\\b${c}\\b`, "i").test(text)) {
          colour = c.charAt(0).toUpperCase() + c.slice(1);
          break;
        }
      }

      // Design instructions snippets
      const designSnippets: string[] = [];
      const neckMatch = text.match(/\b([a-z]+\s+neck)\b/i);
      if (neckMatch) designSnippets.push(neckMatch[1]);
      if (/heavy\s+handwork|handwork|zardozi|embroidery|mirror\s+work|sequin/i.test(text)) {
        const hw = text.match(/(heavy\s+handwork|handwork|zardozi|embroidery|mirror\s+work|sequin\s*work)/i);
        if (hw) designSnippets.push(hw[1]);
      }

      // Measurements extraction (only explicit numbers with labels, NEVER guessed)
      const measurements: Record<string, string> = {};
      const measPatterns: [string, RegExp][] = [
        ["Chest / Bust", /(?:chest|bust|seena)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
        ["Waist", /(?:waist|kamar)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
        ["Length", /(?:length|lambai)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
        ["Shoulder", /(?:shoulder|teera)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
        ["Sleeve", /(?:sleeve|baju|aasteen)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
        ["Hip", /(?:hip|seat)\s*(?:is|hai|:)?\s*(\d+(?:\.\d+)?)/i],
      ];
      for (const [label, re] of measPatterns) {
        const m = text.match(re);
        if (m) measurements[label] = `${m[1]} in`;
      }

      garments.push({
        garment_name: gk.name,
        category: gk.category,
        quantity: qty,
        colour,
        fabric_details: orderType === "Customer Fabric Stitching" ? "Customer provided fabric" : "",
        design_instructions: designSnippets.join(", "),
        measurements,
        item_price: null,
      });
    }
  }

  if (garments.length === 0) {
    uncertain.push("garments");
    followUps.push("Which garment(s) need to be stitched or altered?");
  } else {
    const anyMeas = garments.some((g) => Object.keys(g.measurements).length > 0);
    if (!anyMeas) {
      uncertain.push("measurements");
      followUps.push("Measurements were not mentioned — will you enter them now or during fitting?");
    }
  }

  // Delivery date
  const { date: expectedDelivery, ambiguous: dateAmbiguous } = parseDeliveryDate(text);
  if (!expectedDelivery) {
    uncertain.push("expected_delivery");
    followUps.push("What is the promised delivery date?");
  } else if (dateAmbiguous) {
    uncertain.push("expected_delivery");
  }

  // Pricing
  let totalAmount: number | null = null;
  const totalMatch = text.match(/(?:total|bill|amount|price|keemat)\s*(?:is|hai|:)?\s*(?:rs\.?|₹)?\s*([\d,]+)/i);
  if (totalMatch) totalAmount = parseAmount(totalMatch[1]);

  let advancePaid: number | null = null;
  const advMatch =
    text.match(/(?:advance|jama|paid)\s*(?:is|hai|:)?\s*(?:rs\.?|₹)?\s*([\d,]+)/i) ||
    text.match(/([\d,]+)\s*(?:rupaye|rs|₹)?\s*advance/i);
  if (advMatch) advancePaid = parseAmount(advMatch[1]);

  let discountAmount: number | null = null;
  const discMatch = text.match(/(?:discount|chhoot)\s*(?:is|hai|:)?\s*(?:rs\.?|₹)?\s*([\d,]+)/i);
  if (discMatch) discountAmount = parseAmount(discMatch[1]);

  let paymentMode = "";
  if (/\bupi\b|\bgpay\b|\bphonepe\b|\bpaytm\b/i.test(text)) paymentMode = "upi";
  else if (/\bcash\b|\bnagad\b/i.test(text)) paymentMode = "cash";
  else if (/\bbank\b|\btransfer\b|\bneft\b|\bimps\b/i.test(text)) paymentMode = "bank_transfer";

  const balanceDue =
    totalAmount !== null
      ? Math.max(0, totalAmount - (discountAmount ?? 0) - (advancePaid ?? 0))
      : null;

  if (totalAmount === null) {
    uncertain.push("total_amount");
    followUps.push("What is the total agreed price?");
  }

  // Material checklist
  const fabricSource =
    orderType === "Customer Fabric Stitching"
      ? "Customer Provided"
      : /shop\s*(?:ka\s*)?fabric|hamara\s+kapda/i.test(text)
      ? "Shop Provided"
      : "";

  return {
    customer_name: customerName,
    mobile,
    whatsapp: mobile,
    preferred_language: /[\u0900-\u097F]/.test(text) ? "Hindi" : "Hinglish",
    order_type: orderType,
    garments,
    expected_delivery: expectedDelivery,
    urgency,
    total_amount: totalAmount,
    discount_amount: discountAmount,
    advance_paid: advancePaid,
    payment_mode: paymentMode,
    balance_due: balanceDue,
    material_checklist: {
      fabric_source: fabricSource,
      lining: /\blining\b|\bastar\b/i.test(text),
      buttons: /\bbutton/i.test(text),
      zip: /\bzip\b|\bchain\b/i.test(text),
      thread: /\bthread\b|\bdhaga\b/i.test(text),
      embroidery: /\bembroidery\b|\bhandwork\b|\bzardozi\b/i.test(text),
      notes: "",
    },
    notes: "",
    uncertain_fields: uncertain,
    follow_up_questions: followUps.slice(0, 4),
    extraction_engine: "hinglish-rule-engine",
  };
}

export async function extractOrderWithAI(transcript: string): Promise<VoiceExtractedOrder> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  const today = new Date().toISOString().slice(0, 10);

  const systemPrompt = `You are the AI booking assistant for DESIGNER SHAAD, a luxury bespoke tailoring studio in India.
Today's date is ${today}.
Extract structured order booking fields from natural Hindi, Hinglish, or English speech.
STRICT RULES:
1. NEVER invent or guess missing values (especially measurements, phone numbers, prices, or dates).
2. If a field is missing or ambiguous, leave it empty ("") or null, add its key to "uncertain_fields", and add a concise question to "follow_up_questions".
3. Return ONLY valid JSON matching this schema:
{
  "customer_name": string,
  "mobile": string (10 digits if Indian mobile, else ""),
  "whatsapp": string,
  "preferred_language": "Hindi" | "Hinglish" | "English",
  "order_type": "Custom Made" | "Customer Fabric Stitching" | "Alteration",
  "garments": [{
    "garment_name": string,
    "category": string,
    "quantity": number,
    "colour": string,
    "fabric_details": string,
    "design_instructions": string,
    "measurements": Record<string, string>,
    "item_price": number | null
  }],
  "expected_delivery": string (YYYY-MM-DD or ""),
  "urgency": "Normal" | "Urgent" | "Bridal / Event",
  "total_amount": number | null,
  "discount_amount": number | null,
  "advance_paid": number | null,
  "payment_mode": "cash" | "upi" | "bank_transfer" | "other" | "",
  "balance_due": number | null,
  "material_checklist": {
    "fabric_source": "Customer Provided" | "Shop Provided" | "Mixed" | "",
    "lining": boolean,
    "buttons": boolean,
    "zip": boolean,
    "thread": boolean,
    "embroidery": boolean,
    "notes": string
  },
  "notes": string,
  "uncertain_fields": string[],
  "follow_up_questions": string[]
}`;

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nTranscript:\n${transcript}` }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw) as VoiceExtractedOrder;
          return { ...parsed, extraction_engine: "gemini" };
        }
      }
    } catch {
      // Fall through to OpenAI or deterministic parser
    }
  }

  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: transcript },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const raw = json?.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw) as VoiceExtractedOrder;
          return { ...parsed, extraction_engine: "openai" };
        }
      }
    } catch {
      // Fall through to deterministic parser
    }
  }

  return extractOrderDeterministic(transcript);
}

export function parseVoiceStageCommand(transcript: string): {
  orderQuery: string | null;
  garmentHint: string | null;
  targetStage: string | null;
  note: string;
} {
  const text = transcript.trim();
  const orderNumMatch =
    text.match(/(?:order\s*(?:number|no\.?|id)?\s*#?\s*)([A-Za-z0-9-]{3,20})/i) ||
    text.match(/\b(DS-\d{4}-\d{1,6})\b/i);

  let garmentHint: string | null = null;
  for (const gk of GARMENT_KEYWORDS) {
    if (gk.pattern.test(text)) {
      garmentHint = gk.name;
      break;
    }
  }

  const stageAliases: [RegExp, string][] = [
    [/order\s*received|confirm/i, "Order Received"],
    [/design\s*final|measurement/i, "Design Finalized"],
    [/material\s*ready|kapda\s*ready/i, "Material Ready"],
    [/cutting|katayi/i, "Cutting"],
    [/finishing\s*(?:mein|me|par|to|bhejo|start)/i, "Finishing"],
    [/stitching\s*complete/i, "Finishing"],
    [/stitching|silayi/i, "Stitching"],
    [/finishing/i, "Finishing"],
    [/ironing|press|istri/i, "Ironing"],
    [/quality\s*check|qc/i, "Quality Check"],
    [/ready\s*for\s*delivery|ready|taiyar/i, "Ready for Delivery"],
    [/delivered|deliver\s*ho\s*gaya/i, "Delivered"],
  ];

  let targetStage: string | null = null;
  for (const [re, stage] of stageAliases) {
    if (re.test(text)) {
      targetStage = stage;
      break;
    }
  }
  if (!targetStage) {
    for (const s of DEFAULT_STAGES) {
      if (text.toLowerCase().includes(s.toLowerCase())) {
        targetStage = s;
        break;
      }
    }
  }

  return {
    orderQuery: orderNumMatch ? orderNumMatch[1] : null,
    garmentHint,
    targetStage,
    note: text,
  };
}
