export function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return null;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return null;
    dot += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  const value = dot / (Math.sqrt(aa) * Math.sqrt(bb));
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : null;
}

const weights = { semantic: .4, skills: .25, experience: .15, location: .1, recency: .1 };
const normalize = value => value.trim().toLowerCase();

export function scoreJob(profile, job, vector, now = Date.now()) {
  const skills = new Set((profile.skills || []).map(normalize).filter(Boolean));
  const required = new Map();
  for (const skill of job.requirements || []) {
    if (skill.trim()) required.set(normalize(skill), skill.trim());
  }
  const matchedSkills = [], missingSkills = [];
  for (const [key, label] of required) {
    (skills.has(key) ? matchedSkills : missingSkills).push(label);
  }

  const locations = [profile.location, ...(profile.preferredLocations || [])]
    .filter(Boolean).map(normalize).filter(Boolean);
  const similarity = cosine(vector, job.embedding?.values);
  const ageDays = (now - Date.parse(job.createdAt)) / 86400000;
  const components = {
    semantic: similarity === null ? null : (1 + similarity) / 2,
    skills: required.size && skills.size ? matchedSkills.length / required.size : null,
    experience: Number.isFinite(profile.experience) && Number.isFinite(job.experienceLevel)
      ? Number(profile.experience >= job.experienceLevel) : null,
    location: locations.length && job.location?.trim() ? Number(locations.includes(normalize(job.location))) : null,
    recency: Number.isFinite(ageDays) ? Math.max(0, Math.min(1, 1 - ageDays / 30)) : null
  };
  let sum = 0, total = 0;
  for (const [key, weight] of Object.entries(weights)) {
    if (components[key] === null) continue;
    sum += components[key] * weight;
    total += weight;
  }
  const score = total ? sum / total : 0;
  return { score, percentage: Math.round(score * 100), matchedSkills, missingSkills, components };
}
