import { useEffect, useState } from 'react';

/*
 * The questions students reported from recent exams, by city, for the home
 * page's map (api/_lib/routes/recentExams.ts reads WriteReady Reports).
 * Nothing here is made up: when the read fails the page says so and links to
 * WriteReady Reports instead.
 */

export interface ExamTask { id: string; type: string; text: string }
export interface Exam { id: string; date: string; city: string; providers: string[]; task1: ExamTask | null; task2: ExamTask | null }
export interface City { name: string; count: number; latest: Exam }
export interface RecentExams { total: number; week: number; asOf: string; cities: City[] }

export type RecentExamsState = { data: RecentExams | null; failed: boolean };

let kept: RecentExams | null = null;

export function useRecentExams(): RecentExamsState {
  const [state, setState] = useState<RecentExamsState>({ data: kept, failed: false });
  useEffect(() => {
    if (kept) return;
    let live = true;
    fetch('/api/recent-exams')
      .then((res) => (res.ok ? (res.json() as Promise<RecentExams>) : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        if (!Array.isArray(data?.cities) || data.cities.length === 0) throw new Error('empty');
        kept = data;
        if (live) setState({ data, failed: false });
      })
      .catch(() => { if (live) setState({ data: null, failed: true }); });
    return () => { live = false; };
  }, []);
  return state;
}
