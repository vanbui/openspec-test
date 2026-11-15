import 'server-only';
import { ExamPlayer } from './exam-player';
import { testPlayerContent } from '@/features/tests/test-player-content';
import type { PlayerAdmission } from '@/features/tests/test-schema';
import { saveExamAnswers, submitExam } from './actions';
export function examPlayer(token: string, admission: PlayerAdmission) {
  return <ExamPlayer admission={admission} {...testPlayerContent(admission.definition)} saveAction={saveExamAnswers.bind(null, token)} submitAction={submitExam.bind(null, token)} />;
}
