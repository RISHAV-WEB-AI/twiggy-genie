import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { userFromRequest } from "../../lib/db";
import * as s from "../../lib/domain/service";

const items = z.array(z.object({ dish_id: z.string(), name: z.string(), qty: z.number(), price: z.number() }));
const cart = { restaurant: z.string().nullable(), items, total: z.number(), eta: z.number().nullable() };
const dish = { dish_id: z.string(), name: z.string(), price: z.number(), spice: z.number() };
const opt = z.number().optional();

function build(u: any) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  const tool = (name: string, description: string, inputSchema: any, outputSchema: any, run: (a: any) => Promise<any>) =>
    server.registerTool(name, { description, inputSchema, outputSchema }, async (a: any) => {
      try {
        const out = await run(a);
        return { content: [{ type: "text" as const, text: JSON.stringify(out) }], structuredContent: out };
      } catch (e) {
        const msg = (e as Error).message;
        return { content: [{ type: "text" as const, text: /^[A-Z_]+$/.test(msg) ? msg : "INTERNAL_ERROR" }], isError: true };
      }
    });
  tool("search_restaurants", "Search dishes safe for this user in their city. Spicy means min_spice 4.",
    { cuisine: z.string().optional(), query: z.string().optional(), veg_only: z.boolean().optional(), max_price: opt, min_rating: opt, max_eta: opt, min_spice: opt, max_spice: opt },
    { restaurants: z.array(z.object({ id: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(), open: z.boolean(), dishes: z.array(z.object({ ...dish, eta: z.number() })) })) },
    async (a) => ({ restaurants: await s.search(u, a) }));
  tool("get_menu", "Menu of one restaurant", { restaurant_id: z.string() },
    { id: z.string(), name: z.string(), open: z.boolean(), dishes: z.array(z.object({ ...dish, blocked_reason: z.string().nullable() })) },
    (a) => s.menu(u, a.restaurant_id));
  tool("add_to_cart", "Set quantity of a dish (0 removes it)", { dish_id: z.string(), qty: z.number().int().min(0).max(50).default(1) }, cart, (a) => s.addToCart(u, a.dish_id, a.qty));
  tool("view_cart", "Show the cart", {}, cart, () => s.viewCart(u));
  tool("preview_order", "Preview before ordering. Show it to the user and wait for yes.", {},
    { ...cart, confirmation_id: z.string(), address: z.string(), expires_at: z.string(), needs_extra_confirm: z.boolean() }, () => s.preview(u));
  const order = { order_id: z.string(), status: z.string() };
  tool("place_order", "Place only after the user says yes. Above 2000, ask again and pass confirmed_total.",
    { confirmation_id: z.string(), confirmed_total: opt }, order, (a) => s.place(u, a.confirmation_id, a.confirmed_total));
  tool("track_order", "Order status", { order_id: z.string() }, { ...order, total: z.number() }, (a) => s.track(u, a.order_id));
  tool("cancel_order", "Cancel before preparation", { order_id: z.string() }, order, (a) => s.cancel(u, a.order_id));
  return server;
}

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await build(user).connect(transport);
  return transport.handleRequest(req);
}
const no = () => new Response("Method not allowed", { status: 405 });
export { no as GET, no as DELETE };
