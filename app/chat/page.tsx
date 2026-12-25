import { redirect } from "next/navigation";
import { toProfileDTO, userFromSession } from "../../lib/auth";
import ChatClient from "./ChatClient";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const user = await userFromSession();
  if (!user) redirect("/login");
  const p = toProfileDTO(user);
  return <ChatClient profile={{ city: p.city, diet: p.diet, allergens: p.allergens, budget: p.budget, address: p.address }} />;
}
