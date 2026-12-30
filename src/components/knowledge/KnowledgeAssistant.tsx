'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { guideHref, searchTopics, topicHref, topicById, practicalGuides } from '@/lib/knowledge';
import { answerQuestion, type AssistantAnswer } from '@/lib/knowledgeAssistant';
import styles from './KnowledgeHub.module.css';

const guideById = new Map(practicalGuides.map((guide) => [guide.id, guide]));

// Ask a question in your own words. Matching happens on this device against the Knowledge Hub.
export default function KnowledgeAssistant() {
  const { setIsHypoModalOpen } = useApp();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAnswer(answerQuestion(question, (query) => searchTopics(query).map((item) => item.id)));
  };

  const results = (answer?.ids ?? []).flatMap((id) => {
    const guide = guideById.get(id);
    if (guide) return [{ id, title: guide.title, href: guideHref(id), summary: guide.guide.summary }];
    const topic = topicById.get(id);
    return topic ? [{ id, title: topic.title, href: topicHref(id), summary: topic.lesson?.summary ?? 'Official guidance. Local review pending.' }] : [];
  });

  return (
    <section aria-labelledby="assistant-title" className={styles.searchArea}>
      <h2 id="assistant-title">Ask the Knowledge Hub</h2>
      <p className={styles.disclaimer}>Runs on this device. Your question is not sent anywhere. It finds lessons; it does not give medical advice or insulin doses.</p>
      <form onSubmit={submit}>
        <label className={styles.search}><Search size={20} aria-hidden="true" />
          <input type="text" aria-label="Ask a question" maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)}
            placeholder="For example: why are my mornings high?" /></label>
        <button type="submit" className={styles.control}>Find lessons</button>
      </form>
      {answer && (
        <div role="status" aria-live="polite">
          <p><strong>{answer.message}</strong></p>
          {answer.kind === 'emergency' && <button type="button" className={styles.control} onClick={() => setIsHypoModalOpen(true)}>Open Hypo SOS</button>}
          {results.length > 0 && (
            <ul className={styles.links}>
              {results.map((item) => (
                <li key={item.id}><a href={item.href}><strong>{item.title}</strong><span>{item.summary}</span><ArrowRight size={18} aria-hidden="true" /></a></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
