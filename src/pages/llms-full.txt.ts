import type { APIRoute } from "astro";
import { buildLlmsFullTxt } from "../lib/llms";
import { llmsPosts } from "../lib/llms-posts";

export const GET: APIRoute = async () =>
  new Response(buildLlmsFullTxt(await llmsPosts()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
