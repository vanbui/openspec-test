# IdamBox LMS

The LMS is the portal of a tutoring business. Students follow classes and hand in work, Tutors mark and publish it, Parents follow their children, and the centre runs enrolment and the timetable. Code: `apps/lms`, `apps/backend/src/lms/` and the `lms-*` content types. Entity names come from `docs/references/idambox-datamodel.jdl`.

## People

**Student**:
The LMS birthright Role, and a person enrolled in a class. A Student reads only their own work and classes.
_Avoid_: Learner (as a role; `LmsLearnerProfile` is the Student's details), Pupil

**Tutor**:
The explicit Role that teaches and marks. A Tutor reaches only the classes they are linked to.
_Avoid_: Teacher, Marker

**Parent**:
The explicit Role of a guardian who signs in. A Parent reads only the released records of children they have an active guardian link to.
_Avoid_: Guardian (as the role)

**Guardian link**:
The record that joins a guardian's IdamBox User to a Student's, as parent, guardian or carer. It is revoked, not deleted.
_Avoid_: Family (alone), Relationship

**LMS Administrator**:
The explicit Role that runs the centre in the web portal. It reads marks only after they are published and never publishes one.
_Avoid_: Admin (CSRM's Role), Strapi administrator

**Learner consent**:
A recorded yes or no, given or withdrawn, for one use of a Student's data: AI marking, media or communication.
_Avoid_: Permission

## Classes and time

**Campus**:
A place the centre teaches at. **Class**: a group of Students and Tutors for one subject level in one academic period.
_Avoid_: Branch, Course

**Academic period**:
A term or a holiday programme, with dates. **Module**: one ordered part of a class that holds its lessons, homework and tests.
_Avoid_: Semester, Unit

**Session**:
One dated meeting of a class, either regular or a make-up. Attendance is recorded on it.
_Avoid_: Lesson (a kind of module), Sign-in session

**Enrolment**:
One child's application and its progress: applicant, waitlist, trial, placement, enrolled, then withdrawn or transferred, or rejected. **Family enrolment**: one guardian's form that holds several.
_Avoid_: Registration, Sign-up

## Work and marks

**Writing homework, Writing submission**:
A writing task with criteria, and one Student's answer to it.
_Avoid_: Essay, Assignment (an online test assignment is a different record)

**Online test, Attempt**:
A set of questions, and one Student's single try at it. An attempt can come from a scanned answer sheet (OMR).
_Avoid_: Quiz, Exam (except "exam link")

**Exam link**:
A single-use link that lets a person take one entrance or placement test without signing in. It is not a sign-in session.
_Avoid_: Magic link

**Publish**:
The Tutor's act that shows a mark and its feedback to the Student. It is the only release; before it, nobody but Tutors sees the mark. A published mark changes only by an amendment.
_Avoid_: Release (CSRM's term), Approve

**AI feedback**:
A draft that helps the Tutor mark. Only the Tutor sees it, and it never becomes a mark by itself.
_Avoid_: AI mark, Auto-marking

**Question set, Knowledge point**:
A named list of practice questions, and the topic that a question tests. Practice results build a Student's mastery of knowledge points.
_Avoid_: Skill, Tag
