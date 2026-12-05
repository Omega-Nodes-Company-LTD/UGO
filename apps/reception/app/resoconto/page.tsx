"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, call } from "../../lib/api";

/**
 * Il resoconto mensile (UGOMKT-23, ADR-143): quante domande sono arrivate e quante UGO ha chiuso da solo. Solo numeri:
 * nessun testo di nessuna domanda esce di qui, perché il database non lo tiene.
 */

interface Report {
  month: string;
  received: number;
  closedAlone: number;
  answeredThenTicket: number;
  handedToPerson: number;
  blockedSensitive: number;
}

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

function monthLabel(month: string): string {
  const [year, number] = month.split("-");
  return `${MONTHS[Number(number) - 1] ?? month} ${year ?? ""}`.trim();
}

export default function Resoconto(): React.JSX.Element {
  const router = useRouter();
  const [reports, setReports] = useState<Report[] | null>(null);

  useEffect(() => {
    call<{ reports: Report[] }>("/reports")
      .then((body) => {
        setReports(body.reports);
      })
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) router.push("/");
        else setReports([]);
      });
  }, [router]);

  return (
    <div>
      <p className="eyebrow">La reception</p>
      <h1>Il resoconto del mese</h1>
      <p>
        Una domanda è <b>chiusa da sola</b> quando ho risposto con la fonte di un documento approvato e tu non hai aperto
        un ticket nei tre giorni dopo.
      </p>
      {reports === null ? <p>Un attimo…</p> : null}
      {reports?.length === 0 ? <p>Nessun resoconto ancora: il primo esce a mese chiuso.</p> : null}
      {reports?.map((report) => (
        <section key={report.month} className="card">
          <h2>{monthLabel(report.month)}</h2>
          <p>
            {report.received} domande · <b>{report.closedAlone} chiuse da sole</b>
          </p>
          <p>
            Risposte e poi un ticket: {report.answeredThenTicket} · passate a una persona: {report.handedToPerson} · fermate
            perché parlavano di salute: {report.blockedSensitive}
          </p>
        </section>
      ))}
    </div>
  );
}
