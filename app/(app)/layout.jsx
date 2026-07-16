import Sidebar from "@/components/Sidebar";
import SessionHydrator from "@/components/SessionHydrator";

export default function AppLayout({ children }) {
  return (
    <div>
      <SessionHydrator />
      <Sidebar />
      <div className="md:pl-60">{children}</div>
    </div>
  );
}
