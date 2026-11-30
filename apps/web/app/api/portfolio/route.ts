import { proxy } from "@/lib/proxy";

// Portfolio read for the sidebar run badges: the same read the overview page makes on the server.
export async function GET(req: Request) {
  return proxy(req, "/portfolio");
}
