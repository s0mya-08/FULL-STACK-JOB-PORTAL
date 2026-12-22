import { createHash } from "node:crypto";
import { cosine } from "./matching.js";

export const model = "gemini-embedding-2";
export const dimensions = 768;

function clean(text) {
  return text.replace(/https?:\/\/\S+|www\.\S+|\S+@\S+|\+?\d[\d ().-]{6,}\d/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 4000);
}

export function profileText(profile) {
  const details = clean([...(profile.skills || []), ...(profile.preferredRoles || []),
    ...(profile.projects || [])].join(", "));
  if (!details) return "";
  return clean(details + (Number.isFinite(profile.experience) ? " Experience in years: " + profile.experience : ""));
}

export function jobText(job) {
  return clean([job.title, ...(job.requirements || []), "Experience in years: " + job.experienceLevel,
    job.description].join(". "));
}

const hash = text => createHash("sha256").update(text).digest("hex");

export function validEmbedding(entry, text) {
  return !!text && entry?.model === model && entry.hash === hash(text)
    && entry.values?.length === dimensions && cosine(entry.values, entry.values) !== null;
}

export async function getEmbedding(text, current, request = fetch) {
  if (validEmbedding(current, text)) return current;
  if (!text || !process.env.GEMINI_API_KEY) return null;
  try {
    const response = await request("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":embedContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({ model: "models/" + model, content: { parts: [{ text }] }, outputDimensionality: dimensions })
    });
    if (!response.ok) throw new Error();
    const { embedding } = await response.json();
    const entry = { model, dimensions, hash: hash(text), generatedAt: new Date(), values: embedding?.values };
    if (validEmbedding(entry, text)) return entry;
  } catch {
    console.warn("Gemini embedding unavailable. Using rule-based matching.");
  }
  return null;
}
