import { Box, Button, Checkbox, Field, Flex, NumberInput, SingleSelect, SingleSelectOption, TextInput, Typography } from "@strapi/design-system";
import MathInput from "../math-input";
import type { AuthoringQuestionInput } from "../../../lms/authoring/types";
export function QuestionEditor({ question: q, disabled, onChange, onRemove }: { question: AuthoringQuestionInput; disabled: boolean; onChange: (q: AuthoringQuestionInput) => void; onRemove: () => void }) {
  const set = (values: Partial<AuthoringQuestionInput>) => onChange({ ...q, ...values });
  return <Box padding={4} background="neutral0" borderColor="neutral200" hasRadius>
    <Flex direction="column" alignItems="stretch" gap={3}>
      <Typography variant="delta">Question {q.order}</Typography>
      <MathInput name={`question-${q.order}`} label="Question body" value={q.body} disabled={disabled} onChange={e => set({ body: e.target.value })} />
      <Field.Root><Field.Label>Answer mode</Field.Label><SingleSelect disabled={disabled} value={q.questionType} onChange={value => set({ questionType: value as "single" | "multiple" })}><SingleSelectOption value="single">Single answer</SingleSelectOption><SingleSelectOption value="multiple">Multiple answers</SingleSelectOption></SingleSelect></Field.Root>
      <Field.Root><Field.Label>Points</Field.Label><NumberInput disabled={disabled} value={q.points} min={0} onValueChange={value => set({ points: value ?? 1 })} /></Field.Root>
      <Field.Root><Field.Label>Knowledge point document IDs (comma separated)</Field.Label><TextInput disabled={disabled} value={q.knowledgePointDocumentIds.join(",")} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ knowledgePointDocumentIds: e.target.value.split(",").map(x => x.trim()).filter(Boolean) })} /></Field.Root>
      <Field.Root><Field.Label>Image media IDs (comma separated)</Field.Label><TextInput disabled={disabled} value={q.imageIds.join(",")} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ imageIds: e.target.value.split(",").filter(x => x.trim()).map(Number) })} /></Field.Root>
      {q.options.map((option, index) => <Box key={index} padding={2} borderColor="neutral200">
        <MathInput name={`q-${q.order}-option-${index}`} label={`Option ${index + 1}`} value={option.text} disabled={disabled} onChange={e => set({ options: q.options.map((o, i) => i === index ? { ...o, text: e.target.value } : o) })} />
        <Field.Root><Field.Label>Option {index + 1} image media ID (optional)</Field.Label><NumberInput disabled={disabled} value={option.imageId ?? undefined} min={1} onValueChange={value => set({ options: q.options.map((o, i) => i === index ? { ...o, imageId: value ?? null } : o) })} /></Field.Root>
        <Checkbox disabled={disabled} checked={option.isCorrect} onCheckedChange={checked => set({ options: q.options.map((o, i) => ({ ...o, isCorrect: i === index ? checked === true : q.questionType === "single" && checked === true ? false : o.isCorrect })) })}>Correct answer</Checkbox>
        <Button disabled={disabled || q.options.length <= 2} variant="tertiary" onClick={() => set({ options: q.options.filter((_, i) => i !== index) })}>Remove option {index + 1}</Button>
      </Box>)}
      <Button disabled={disabled} variant="secondary" onClick={() => set({ options: [...q.options, { text: "", isCorrect: false, imageId: null }] })}>Add option</Button>
      <MathInput name={`explanation-${q.order}`} label="Explanation" value={q.explanation} disabled={disabled} onChange={e => set({ explanation: e.target.value })} />
      <Button disabled={disabled} variant="danger-light" onClick={onRemove}>Remove question {q.order}</Button>
    </Flex>
  </Box>;
}
