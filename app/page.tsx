import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export default function Home() {
  const cookieStore = cookies();
  const userId = cookieStore.get("userId")?.value;

  if (userId) {
    redirect("/dashboard");
  } else {
    redirect("/login");
  }
}
