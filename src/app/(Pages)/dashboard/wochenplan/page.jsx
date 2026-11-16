import WeekTasks from "@/app/(components)/WeekTasks";

export const metadata = { title: "Wochenplan" };

export default function WochenplanPage() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <div className="ind-plate px-4 py-3">
        <h1 className="ind-title">Wochenplan</h1>
        <p className="text-[13px] text-muted">Aufgaben des Teams für die Woche – farbig nach Bereich.</p>
      </div>
      <WeekTasks tall />
    </div>
  );
}
