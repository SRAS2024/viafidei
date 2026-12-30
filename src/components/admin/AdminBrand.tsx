import Link from "next/link";

/** The crucifix, "Via Fidei" and "Admin": the banner of every console page, signed in or not. */
export function AdminBrand({ href }: { href: string }) {
  return (
    <Link href={href} className="admin__mark">
      {/* Decoration beside the site's name, which is what the link is called. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/crucifix-logo.png"
        alt=""
        width={29}
        height={42}
        className="admin__crucifix--light"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/crucifix-logo-dark.png"
        alt=""
        width={29}
        height={42}
        className="admin__crucifix--dark"
      />
      Via Fidei <span>Admin</span>
    </Link>
  );
}
