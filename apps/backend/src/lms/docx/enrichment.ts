import type { AuthoringQuestionInput, AuthoringTestInput } from "../authoring/types";
import { parseDocxTest, renderDraftText, buildParseReport, type DraftQuestion } from "./index";
import { ommlToLatex } from "./enrich/omml-to-latex";
import { parseDocxConfig } from "../ai/authoring-config";
import { docxSuggestions } from "../ai/authoring-provider";
export async function importDocx(bytes: Buffer, rawConfig: unknown, transport?: Parameters<typeof docxSuggestions>[2]) {
  const { draft } = parseDocxTest(bytes);
  for (const formula of draft.formulas) {
    if (!formula.ommlXml) continue;
    const result = ommlToLatex(formula.ommlXml);
    if (result.latex) { formula.latex = result.latex; formula.formulaSource = "omml"; }
    else formula.error = result.error;
  }
  const render = (text: string) => text.replace(/⟦formula:([A-Za-z0-9_-]+)⟧/g, match => renderDraftText(match, draft.formulas));
  const question = (q: DraftQuestion): AuthoringQuestionInput => ({
    questionType: q.questionType, body: render(q.body), explanation: render(q.explanation), points: q.points,
    ...(q.difficulty == null ? {} : { difficulty: q.difficulty }), order: q.order, imageIds: [], knowledgePointDocumentIds: [],
    options: q.options.map(o => ({ text: render(o.text) + (o.imageRef ? ` ⟦image:${o.imageRef}⟧` : ""), isCorrect: o.isCorrect, imageId: null })),
  });
  const payload: AuthoringTestInput = { title: draft.title ?? "Imported test", durationSeconds: draft.durationSeconds,
    deliveryMode: "online", type: "module", moduleDocumentId: null,
    passages: draft.passages.map(p => ({ body: render(p.body), imageIds: [], questions: p.questions.map(question) })), questions: draft.questions.map(question) };
  const questions = [...payload.questions, ...payload.passages.flatMap(p => p.questions)];
  const suggestions = await docxSuggestions(parseDocxConfig(rawConfig), questions.map(({ order, body }) => ({ order, body })), transport);
  return { payload, report: buildParseReport(draft), warnings: draft.warnings, formulas: draft.formulas,
    unresolvedImages: draft.images.length, images: draft.images.map(image => ({ id: image.id, partName: image.partName, byteSize: image.byteSize })), review: [...draft.questions, ...draft.passages.flatMap(p => p.questions)].map(q => ({ order: q.order, answerMarking: q.answerMarking, missingCorrectAnswer: q.missingCorrectAnswer, knowledgePointNames: q.knowledgePoints.map(k => k.name) })), suggestions, unavailable: suggestions === null };
}
