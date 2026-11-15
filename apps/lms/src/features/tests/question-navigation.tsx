'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { TestDefinition } from './test-schema';
import type { AnswerSnapshot } from './answer-snapshot';
export function QuestionNavigation({ definition, answers, current, navigate }: { definition: TestDefinition; answers: AnswerSnapshot; current: number; navigate: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  const groups = new Map<string, { question: TestDefinition['questions'][number]; index: number }[]>();
  definition.questions.forEach((question, index) => { const id = question.passage?.documentId ?? 'standalone'; groups.set(id, [...(groups.get(id) ?? []), { question, index }]); });
  const list = <nav aria-label="Test questions" className="space-y-4">{[...groups].map(([id, rows], groupIndex) => <div key={id} className="space-y-2"><p className="font-semibold">{id === 'standalone' ? 'Questions without a passage' : `Passage ${groupIndex + 1}`}</p><ol className="flex flex-wrap gap-2">{rows.map(({ question, index }) => <li key={question.documentId}><Button variant="outline" aria-current={index === current ? 'step' : undefined} className="h-auto min-h-11 whitespace-normal" onClick={() => { navigate(index); setOpen(false); }}>Question {index + 1} · {answers[index]?.selectedOptionIndices.length ? 'Answered' : 'Unanswered'}{index === current ? ' · Current' : ''}</Button></li>)}</ol></div>)}</nav>;
  return <><div className="hidden min-w-0 lg:block">{list}</div><div className="lg:hidden"><Sheet open={open} onOpenChange={setOpen}><SheetTrigger asChild><Button variant="outline">Choose question</Button></SheetTrigger><SheetContent onCloseAutoFocus={event => { event.preventDefault(); document.getElementById('test-question-heading')?.focus(); }}><SheetTitle>Test questions</SheetTitle><SheetDescription>Choose a question. Answers save while time continues.</SheetDescription>{list}<SheetClose asChild><Button variant="outline">Close questions</Button></SheetClose></SheetContent></Sheet></div></>;
}
