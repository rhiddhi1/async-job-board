import bcrypt from "bcryptjs";
import { env } from "../config/env";
import { pool } from "../infrastructure/database";
import { logger } from "../infrastructure/logger";

// These fictional records are only for a local development database.
const demoUser = "10000000-0000-4000-8000-000000000001";
const companies = [
  { name: "Aster Labs", title: "Backend Developer Intern", location: "Kathmandu", description: "Build REST APIs with Node.js and Express, collaborate on PostgreSQL schemas, and learn how a production team reviews and ships code." },
  { name: "Meridian Studio", title: "Product Designer", location: "Lalitpur", description: "Design thoughtful digital experiences, create interactive prototypes, and work with engineers to improve our product workflows." },
  { name: "Everest Cloud", title: "Cloud Operations Associate", location: "Kathmandu", description: "Support cloud services, monitor application health, and help automate deployment workflows with our infrastructure team." },
  { name: "Northstar Systems", title: "Frontend Engineer", location: "Remote", description: "Develop accessible React interfaces with TypeScript, integrate REST APIs, and collaborate with product designers on new features." },
  { name: "Juniper Works", title: "Data Engineering Intern", location: "Pokhara", description: "Help maintain data pipelines, write SQL queries, and explore practical approaches to data quality with an experienced team." },
  { name: "Orbit Analytics", title: "Full Stack Developer", location: "Kathmandu", description: "Build web features from database to interface using Node.js, React, and PostgreSQL. Participate in reviews and improve service reliability." },
];
function id(group: number, index: number) {
  return String(group).padStart(8, "0") + "-0000-4000-8000-" + String(index + 1).padStart(12, "0");
}

async function seed() {
  if (env.NODE_ENV !== "development") throw new Error("Demo seeding is only available in development.");
  const client = await pool.connect();
  try {
    const hash = await bcrypt.hash("PathwayDemo2026!", 12);
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, 'recruiter@pathway.local', 'Pathway Demo Recruiter', $2, 'recruiter') ON CONFLICT (id) DO NOTHING",
      [demoUser, hash],
    );
    for (const [index, company] of companies.entries()) {
      const companyId = id(20000000, index);
      await client.query("INSERT INTO companies (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING", [companyId, company.name]);
      await client.query("INSERT INTO company_members (company_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING", [companyId, demoUser]);
      await client.query(
        `INSERT INTO jobs (id, company_id, created_by, title, description, location, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'open', now() - ($7::int * interval '1 day')) ON CONFLICT (id) DO NOTHING`,
        [id(30000000, index), companyId, demoUser, company.title, company.description, company.location, index],
      );
    }
    await client.query("COMMIT");
    logger.info("Local demo jobs are ready");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
seed().catch((error) => {
  logger.error({ err: error }, "Demo seed failed");
  process.exitCode = 1;
}).finally(() => pool.end());
