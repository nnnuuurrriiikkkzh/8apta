import type { Resume, SeekerProfile } from "./seeker";
import type { ProfileInput, ResumeInput } from "./recruiting-validation";

export function resumePayload(resume: Resume): ResumeInput {
  const { title, name, email, phone, city, summary, skills, experience, education, languages, portfolio, visibility } = resume;
  return { title, name, email, phone, city, summary, skills, experience, education, languages, portfolio, visibility,
    ...(resume.fileData || !resume.fileName ? { fileData: resume.fileData, fileName: resume.fileName } : {}) };
}
export function profilePayload(profile: SeekerProfile): ProfileInput {
  const { name, title, phone, city, bio, avatar } = profile;
  return { name, title, phone, city, bio, ...(avatar.startsWith("/api/") ? {} : { avatar }) };
}
