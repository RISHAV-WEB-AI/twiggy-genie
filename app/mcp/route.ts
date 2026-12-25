import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromRequest } from "../../lib/db";
import { buildMcpServer } from "../../lib/mcp-server";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildMcpServer(user).connect(transport);
  return transport.handleRequest(req);
}
const no = () => new Response("Method not allowed", { status: 405 });
export { no as GET, no as DELETE };
