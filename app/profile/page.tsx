import { redirect } from "next/navigation";
import { toProfileDTO, userFromSession } from "../../lib/auth";
import ProfileClient from "./ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await userFromSession();
  if (!user) redirect("/login?next=/profile");
  return <ProfileClient initial={toProfileDTO(user)} />;
}
