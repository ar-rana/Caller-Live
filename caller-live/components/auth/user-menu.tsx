import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { UserMenuDropdown } from "@/components/auth/user-menu-dropdown";

// Reads the session, so render it inside <Suspense> (see SiteHeader).
export async function UserMenu() {
  const session = await getSession();

  if (!session) {
    return (
      <Link href="/login" className={buttonVariants({ size: "sm" })}>
        Sign in
      </Link>
    );
  }

  const { name, email, image } = session.user;
  return <UserMenuDropdown name={name} email={email} image={image ?? null} />;
}
