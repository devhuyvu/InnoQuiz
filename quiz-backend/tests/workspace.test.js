import test from 'node:test';
import assert from 'node:assert/strict';
import { accountChange, reviewedGrade, staffScope, submissionScope, teachingStudentScope, csvCell } from '../src/domain/workspace.js';
test('staff data is restricted to authored quizzes unless administrator', () => {
    assert.deepEqual(staffScope({ id: 't', role: 'TEACHER' }), { authorId: 't' });
    assert.deepEqual(staffScope({ id: 'a', role: 'ADMIN' }), {});
    assert.throws(() => staffScope({ id: 's', role: 'STUDENT' }));
});
test('teaching lists follow real classes and another host retains its own submissions', () => {
    assert.deepEqual(teachingStudentScope('t'), {
        role: { in: ['STUDENT', 'USER'] },
        OR: [
            { studyMemberships: { some: { studyClass: { teacherId: 't' } } } },
            { academicClass: { activities: { some: { teacherId: 't' } } } },
        ],
    });
    assert.deepEqual(submissionScope({ id: 't', role: 'TEACHER' }), { OR: [
        { activity: { teacherId: 't' } },
        { activityId: null, quiz: { authorId: 't' } },
    ] });
    assert.deepEqual(submissionScope({ id: 'a', role: 'ADMIN' }), {});
    assert.throws(() => submissionScope({ id: 's', role: 'STUDENT' }), { statusCode: 403 });
});
test('account changes protect self and the last active administrator', () => {
    const admin = { id: 'a', role: 'ADMIN', status: 'ACTIVE' };
    assert.throws(() => accountChange(admin, admin, { role: 'STUDENT' }, 2));
    assert.throws(() => accountChange({ id: 'other' }, admin, { status: 'BLOCKED' }, 1));
    assert.deepEqual(accountChange({ id: 'other' }, admin, { role: 'TEACHER' }, 2), { role: 'TEACHER' });
    assert.throws(() => accountChange({ id: 'other' }, admin, { role: 'OWNER' }, 2));
});
test('grade review validates points, reason and completion without awarding pet XP', () => {
    const attempt = { status: 'COMPLETED', totalPoints: 4, pointsEarned: 1, score: 25 };
    assert.deepEqual(reviewedGrade(attempt, 2, 'Correction'), { pointsEarned: 2, score: 50 });
    for (const points of [-1, 5, NaN])
        assert.throws(() => reviewedGrade(attempt, points, 'Correction'));
    assert.throws(() => reviewedGrade(attempt, 2, ''));
    assert.throws(() => reviewedGrade({ ...attempt, status: 'IN_PROGRESS' }, 2, 'Correction'));
});
test('CSV neutralizes spreadsheet formulas and preserves quotes', () => {
    assert.equal(csvCell('=HYPERLINK("bad")'), '"\'=HYPERLINK(""bad"")"');
    assert.equal(csvCell('a,b'), '"a,b"');
});
