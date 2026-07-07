import Sidebar from "@/components/Sidebar";

export default function AppLayout({ children }) {
  return (
    <div>
      <Sidebar />
      <div className="md:pl-60">{children}</div>
    </div>
  );
}
