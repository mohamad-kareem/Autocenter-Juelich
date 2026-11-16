import { cookies } from "next/headers";
import DashboardNav from "@/app/(components)/DashboardNav";
import UserMenu from "@/app/(components)/UserMenu";
import { verifyToken } from "@/lib/auth";
import dbConnect from "@/lib/mongodb";
import ContactMessage from "@/app/models/ContactMessage";
import TradeIn from "@/app/models/TradeIn";
import Pickup from "@/app/models/Pickup";

export const metadata = {
  title: "Mitarbeiterbereich",
  robots: { index: false, follow: false },
};

/** Unread badge – never blocks the page if the database is slow or offline. */
async function countUnread(Model, filter = { read: false }) {
  const timeout = new Promise((resolve) => setTimeout(() => resolve(0), 2000));
  const query = (async () => {
    await dbConnect();
    return Model.countDocuments(filter).maxTimeMS(1500);
  })().catch(() => 0);
  return (await Promise.race([query, timeout])) ?? 0;
}

export default async function DashboardLayout({ children }) {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const user = token ? await verifyToken(token) : null;
  const role = user?.role === "admin" ? "admin" : "user";
  const [unread, tradeins, pickups] = user
    ? await Promise.all([
        countUnread(ContactMessage),
        countUnread(TradeIn, { read: false, confirmedAt: null }),
        countUnread(Pickup, { status: "open" }),
      ])
    : [0, 0, 0];

  return (
    <div className="dash-shell min-h-screen bg-canvas">
      <div className="dash-main">
        {/* Top bar only on mobile (menu button + account). On desktop the header box
            dissolves (lg:contents) so only the fixed sidebar remains, which carries the account. */}
        <header className="sticky top-0 z-30 border-b border-line bg-white lg:contents">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:contents">
            {/* renders the fixed sidebar, the mobile button and the drawer */}
            <DashboardNav
              role={role}
              badges={{ unread, tradeins, pickups }}
              user={user ? { name: user.name, role: user.role } : null}
            />
            <p className="text-[13px] font-semibold text-ink lg:hidden">Autocenter Jülich</p>
            <div className="ml-auto lg:hidden">
              {user ? (
                <UserMenu
                  user={{ name: user.name, email: user.email, role: user.role }}
                  variant="light"
                  showWebsiteLink={false}
                />
              ) : null}
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
