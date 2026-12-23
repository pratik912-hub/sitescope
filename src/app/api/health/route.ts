import { connection } from "next/server";

/** Setup check: says whether the server has its settings, never their values. */
export async function GET() {
  await connection();
  return Response.json({
    pagespeedKey: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
    database: Boolean(process.env.DATABASE_URL?.trim()),
  });
}
