'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import type { AnswerType, Question, Questionnaire } from '@/lib/types';
import { answerTypeLabel, groupSections, numberMap } from './shared';

const NEW = '__new__';
const NONE = '__none__';

type Errors = Partial<Record<'section' | 'newSection' | 'text' | 'help' | 'options' | 'showIfValue', string>>;

/*
  Add or edit a question. Validation runs on Save, then each field
  re-checks as it is corrected; the first field with a problem takes focus.
*/
export function QuestionEditor({
  open,
  onOpenChange,
  questionnaire,
  initial,
  defaultSection,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  questionnaire: Questionnaire;
  initial?: Question | null;
  defaultSection?: string;
  onSave: (q: Question) => void;
}) {
  const sections = React.useMemo(() => groupSections(questionnaire.questions), [questionnaire.questions]);
  const numbers = React.useMemo(() => numberMap(sections), [sections]);
  const sectionNames = sections.map((s) => s.name);

  const [section, setSection] = React.useState('');
  const [newSection, setNewSection] = React.useState('');
  const [text, setText] = React.useState('');
  const [help, setHelp] = React.useState('');
  const [type, setType] = React.useState<AnswerType>('LONG_TEXT');
  const [options, setOptions] = React.useState('');
  const [required, setRequired] = React.useState(true);
  const [showIfQ, setShowIfQ] = React.useState(NONE);
  const [showIfV, setShowIfV] = React.useState('');
  const [errors, setErrors] = React.useState<Errors>({});
  const [tried, setTried] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setSection(initial?.section ?? defaultSection ?? sectionNames[0] ?? NEW);
    setNewSection('');
    setText(initial?.text ?? '');
    setHelp(initial?.help ?? '');
    setType(initial?.answerType ?? 'LONG_TEXT');
    setOptions((initial?.options ?? []).join('\n'));
    setRequired(initial?.required ?? true);
    setShowIfQ(initial?.showIf?.questionId ?? NONE);
    setShowIfV(initial?.showIf?.equals ?? '');
    setErrors({});
    setTried(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const isChoice = type === 'SINGLE_SELECT' || type === 'MULTI_SELECT';
  const choiceList = options
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const parents = questionnaire.questions.filter(
    (x) => x.id !== initial?.id && (x.answerType === 'BOOLEAN' || x.answerType === 'SINGLE_SELECT') && x.showIf?.questionId !== initial?.id,
  );
  const parent = parents.find((p) => p.id === showIfQ);
  const parentValues = parent ? (parent.answerType === 'BOOLEAN' ? ['Yes', 'No'] : (parent.options ?? [])) : [];

  const validate = (): Errors => {
    const e: Errors = {};
    if (!section) e.section = 'Choose a section.';
    if (section === NEW && !newSection.trim()) e.newSection = 'Enter a title for the new section.';
    if (!text.trim()) e.text = 'Enter the question text.';
    if (help.length > 2000) e.help = 'Keep the help text to 2,000 characters or fewer.';
    if (isChoice && choiceList.length < 2) e.options = 'Add at least two choices, one per line.';
    if (showIfQ !== NONE && !showIfV) e.showIfValue = 'Choose the answer that shows this question.';
    return e;
  };

  React.useEffect(() => {
    if (tried) setErrors(validate());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, newSection, text, help, type, options, showIfQ, showIfV, tried]);

  const ids = {
    section: 'qe-section',
    newSection: 'qe-new-section',
    text: 'qe-text',
    help: 'qe-help',
    options: 'qe-options',
    showIfValue: 'qe-showif-value',
  } as const;

  const save = () => {
    setTried(true);
    const e = validate();
    setErrors(e);
    const first = (Object.keys(ids) as (keyof typeof ids)[]).find((k) => e[k]);
    if (first) {
      // After the re-render: the field remounts when it gains its error
      setTimeout(() => document.getElementById(ids[first])?.focus(), 0);
      return;
    }
    onSave({
      id: initial?.id ?? `${questionnaire.id}-u${Math.random().toString(36).slice(2, 8)}`,
      section: section === NEW ? newSection.trim() : section,
      text: text.trim(),
      help: help.trim() || undefined,
      answerType: type,
      options: isChoice ? choiceList : undefined,
      required,
      showIf: showIfQ !== NONE ? { questionId: showIfQ, equals: showIfV } : undefined,
      answer: initial?.answer ?? null,
      proposal: null,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={initial ? 'Edit question' : 'Add question'}
      description={
        initial?.proposal ? 'Saving accepts the AI proposal with your changes.' : 'The requestor sees it once you release the questionnaire.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex flex-col gap-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Section" error={errors.section} id={ids.section}>
            {(p) => (
              <Select
                {...p}
                value={section}
                onValueChange={setSection}
                options={[...sectionNames.map((s) => ({ value: s, label: s })), { value: NEW, label: 'New section…' }]}
              />
            )}
          </Field>
          {section === NEW ? (
            <Field label="New section title" error={errors.newSection} id={ids.newSection}>
              {(p) => <Input {...p} value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="For example: Logging" />}
            </Field>
          ) : null}
        </div>

        <Field label="Question" error={errors.text} id={ids.text}>
          {(p) => <Textarea {...p} rows={3} value={text} onChange={(e) => setText(e.target.value)} />}
        </Field>

        <Field label="Help text" optional hint="Shown under the question. Plain words; examples help." error={errors.help} id={ids.help}>
          {(p) => <Textarea {...p} rows={2} value={help} onChange={(e) => setHelp(e.target.value)} />}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Answer type">
            {(p) => (
              <Select
                {...p}
                value={type}
                onValueChange={(v) => setType(v)}
                options={(Object.keys(answerTypeLabel) as AnswerType[]).map((k) => ({ value: k, label: answerTypeLabel[k] }))}
              />
            )}
          </Field>
          <div className="flex items-end pb-2">
            <Switch checked={required} onCheckedChange={setRequired} label="Answer required" />
          </div>
        </div>

        {isChoice ? (
          <Field label="Choices" hint="One choice per line." error={errors.options} id={ids.options}>
            {(p) => <Textarea {...p} rows={4} value={options} onChange={(e) => setOptions(e.target.value)} />}
          </Field>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ask only when" optional hint="Show this question after a particular answer.">
            {(p) => (
              <Select
                {...p}
                value={showIfQ}
                onValueChange={(v) => {
                  setShowIfQ(v);
                  setShowIfV('');
                }}
                options={[
                  { value: NONE, label: 'Always ask' },
                  ...parents.map((x) => ({
                    value: x.id,
                    label: `${numbers.get(x.id)} ${x.text.length > 48 ? `${x.text.slice(0, 47)}…` : x.text}`,
                  })),
                ]}
              />
            )}
          </Field>
          {showIfQ !== NONE ? (
            <Field label="Is answered" error={errors.showIfValue} id={ids.showIfValue}>
              {(p) => (
                <Select {...p} value={showIfV} onValueChange={setShowIfV} options={parentValues.map((v) => ({ value: v, label: v }))} />
              )}
            </Field>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}
