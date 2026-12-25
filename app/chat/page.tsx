import { redirect } from "next/navigation";
import { toProfileDTO, userFromSession } from "../../lib/auth";
import ChatClient from "./ChatClient";

export const dynamic = "force-dynamic";

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const sp = await searchParams;
  const rawQ = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const initialQuery = typeof rawQ === "string" ? rawQ.slice(0, 500) : "";

  const user = await userFromSession();
  if (!user) {
    const target = initialQuery ? `/chat?q=${encodeURIComponent(initialQuery)}` : "/chat";
    redirect(`/login?next=${encodeURIComponent(target)}`);
  }

  const p = toProfileDTO(user);
  return (
    <ChatClient
      initialQuery={initialQuery}
      profile={{
        city: p.city,
        diet: p.diet,
        allergens: p.allergens,
        budget: p.budget,
        address: p.address,
      }}
    />
  );
}
