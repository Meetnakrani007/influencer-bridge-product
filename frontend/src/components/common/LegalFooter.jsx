import { Link } from "react-router-dom";
import BrandLogo from "@/components/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";

const BASE_LEGAL_LINKS = [
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
  { to: "/refund-policy", label: "Refund Policy" },
  { to: "/contact", label: "Contact" },
  { to: "/faq", label: "FAQs" },
];

export default function LegalFooter() {
  const { user } = useAuth();
  const links =
    user?.role === ROLES.ADMIN
      ? BASE_LEGAL_LINKS.filter((item) => item.to !== "/faq")
      : BASE_LEGAL_LINKS;

  return (
    <footer className="mt-12 border-t border-border/80 pt-6 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="xs" />
          <p>© {new Date().getFullYear()} InfluencerBridge. All rights reserved.</p>
        </div>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {links.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
