import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReportView } from "@/components/ReportView";
import { getReport, listHistory } from "@/lib/store";

export async function generateMetadata({ params }: PageProps<"/r/[id]">): Promise<Metadata> {
  const { id } = await params;
  const r = await getReport(id);
  if (!r) return { title: "Report not found" };
  return {
    title: `${r.host}: ${r.grade} (${r.overall}/100)`,
    description: `Speed ${r.scores.performance ?? "–"}, SEO ${r.scores.seo ?? "–"}, accessibility ${r.scores.accessibility ?? "–"}. ${r.fixes[0] ? `Top fix: ${r.fixes[0].title}.` : ""}`,
    robots: { index: false },
  };
}

export default function ReportPage({ params }: PageProps<"/r/[id]">) {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: PageProps<"/r/[id]">["params"] }) {
  const { id } = await params;
  const report = await getReport(id);
  if (!report) notFound();
  const history = await listHistory(report.url, report.strategy);
  return <ReportView report={report} history={history.length ? history : [{ id: report.id, createdAt: report.createdAt, overall: report.overall, grade: report.grade, scores: report.scores }]} />;
}

function ReportSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-8 pt-4" aria-label="Loading report">
      <div className="h-24 w-2/3 rounded-2xl bg-line/60" />
      <div className="h-48 rounded-2xl bg-line/60" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-64 rounded-2xl bg-line/60" />
        <div className="h-64 rounded-2xl bg-line/60" />
        <div className="h-64 rounded-2xl bg-line/60" />
      </div>
    </div>
  );
}
