import mongoose from "mongoose";

export const active = { status: { $in: ["active", null] } }; // includes legacy records
export const newest = { createdAt: -1, _id: -1 };

export function jobFilter({ keyword = "", company }) {
  if (typeof keyword !== "string" || keyword.length > 120) throw new Error("Invalid keyword");
  const filter = { ...active };
  // Salary on the existing cards is in lakhs per annum.
  const ranges = new Map([
    ["0-40k", [0, 0.4]], ["42-1lakh", [0.42, 1]], ["1lakh to 5lakh", [1, 5]],
    ["5lakh to 10lakh", [5, 10]], ["10lakh to 20lakh", [10, 20]], ["20lakh+", [20]]
  ]);
  if (ranges.has(keyword)) {
    const [min, max] = ranges.get(keyword);
    filter.salary = { $gte: min };
    if (max !== undefined) filter.salary.$lte = max;
  } else if (keyword.trim()) {
    const pattern = new RegExp(keyword.trim().replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: pattern }, { description: pattern }, { location: pattern }];
  }
  if (company !== undefined) {
    if (!mongoose.isObjectIdOrHexString(company)) throw new Error("Invalid company");
    filter.company = new mongoose.Types.ObjectId(company);
  }
  return filter;
}

export function afterCursor(cursor) {
  if (cursor === undefined) return {};
  try {
    if (typeof cursor !== "string" || cursor.length > 150) throw new Error();
    const [date, id] = JSON.parse(Buffer.from(cursor, "base64url").toString());
    const createdAt = new Date(date);
    if (createdAt.toISOString() !== date || !mongoose.isObjectIdOrHexString(id)) throw new Error();
    return { $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: id } }] };
  } catch {
    throw new Error("Invalid cursor");
  }
}

export function page(rows, limit) {
  const jobs = rows.slice(0, limit);
  const last = jobs.at(-1);
  const nextCursor = rows.length > limit
    ? Buffer.from(JSON.stringify([last.createdAt, last._id])).toString("base64url") : null;
  return { jobs, nextCursor };
}
