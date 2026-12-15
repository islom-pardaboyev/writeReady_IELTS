import { useNavigate } from 'react-router';
import { background } from '@/lib/background';
import { cn } from '@/lib/utils';
import { vocabCall, type TopicView } from './api';
import { BTN_SECONDARY, CARD } from './parts';

/**
 * The Exam tab (design 09-Exam): the topic's exam questions, each opened in Relax mode.
 * The address is the one the Mini App uses: Practice opens Relax. The
 * "Write one paragraph first" box comes in phase 4.
 */

export function ExamPanel({ topic, onOpened }: { topic: TopicView; onOpened: (examId: string) => void }) {
  const navigate = useNavigate();

  const open = (e: TopicView['exam'][number]) => {
    // Only for the "Tried" label: the question opens at once and the label is saved in the background.
    onOpened(e.id);
    void background(`vocab:${topic.id}`, () => vocabCall({ action: 'exam-opened', topic: topic.id, exam: e.id }), { tries: 2 });
    navigate(`/writing/relax?task=${e.task}&text=${encodeURIComponent(e.text)}`);
  };

  if (!topic.exam.length) {
    return <div className={cn(CARD, 'p-8 text-center')}><p className="m-0 text-[16px] font-semibold text-ds-ink">No exam questions for this topic yet</p></div>;
  }

  return (
    <section aria-labelledby="exam-h" className="flex flex-col gap-4">
      <div>
        <h2 id="exam-h" className="m-0 font-display text-[24px] font-extrabold text-ds-ink">Write the full essay</h2>
        <p className="mt-1 mb-0 text-[15px] text-ds-muted">Exam questions on this topic.</p>
      </div>
      {topic.exam.map((e) => (
        <article key={e.id} className={cn(CARD, 'flex flex-col gap-5 p-5 sm:p-7 md:flex-row md:items-center md:justify-between md:gap-8')}>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className="m-0 flex items-center gap-2.5 text-[14px] text-ds-muted">
              Writing task {e.task}
              <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold', e.opened ? 'bg-ds-success-bg text-ds-success-text' : 'bg-ds-primary-soft text-ds-primary-text')}>{e.opened ? 'Tried' : 'New'}</span>
            </p>
            {e.text.split(/\n+/).filter(Boolean).map((line, i) => <p key={i} className="m-0 text-[18px] font-bold leading-[1.5] text-ds-ink">{line}</p>)}
            {e.hint && <p className="m-0 text-[14px] leading-[1.5] text-ds-muted"><strong className="text-ds-ink-2">Hint:</strong> {e.hint}</p>}
          </div>
          <div className="flex flex-col gap-3 md:w-[240px] md:shrink-0">
            {e.practice && <button type="button" onClick={() => open(e)} className={cn(BTN_SECONDARY, 'h-16 flex-col gap-0 leading-tight')}><span>Relax mode</span><span className="text-[13px] font-medium text-ds-muted">No time limit</span></button>}
          </div>
        </article>
      ))}
    </section>
  );
}
