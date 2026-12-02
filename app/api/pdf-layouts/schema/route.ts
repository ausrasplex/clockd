import { layoutJsonSchema } from "@/lib/pdf/spec"

/** The layout format as JSON Schema (public: it holds no data). */
export function GET() {
  return Response.json(layoutJsonSchema(), { headers: { "cache-control": "public, max-age=3600" } })
}
