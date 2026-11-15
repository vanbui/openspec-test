import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import type { TestDefinition } from './test-schema';
export function testPlayerContent(definition: TestDefinition) {
  return {
    content: definition.questions.map(question => {
      const passage = definition.passages.find(passage => passage.documentId === question.passage?.documentId) ?? question.passage;
      return <div key={question.documentId} className="space-y-4">{passage?.body && <SafeMath role="group" label="Question passage" html={renderMathMarkdown(passage.body)} />}<SafeMath role="group" label="Question prompt" html={renderMathMarkdown(question.body)} /></div>;
    }),
    optionContent: definition.questions.map(question => question.options.map((option, index) => <SafeMath role="group" key={index} label={option.text} html={renderMathMarkdown(option.text)} />)),
  };
}
