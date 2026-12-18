import { describe, expect, it } from 'vitest';
import { removalProblem, roleChangeProblem } from './team-rules';

const admin = { id: '1', name: 'Anifa', role: 'ADMIN' as const };
const habib = { id: '2', name: 'Habib', role: 'MEMBER' as const };
const kay = { id: '3', name: 'Kay', role: 'MEMBER' as const };

describe('team rules', () => {
  it('BR-TEAM-1: the team keeps at least two people', () => {
    expect(removalProblem([admin, habib], habib)).toMatch(/at least 2 people/);
    expect(removalProblem([admin, habib, kay], habib)).toBeNull();
  });

  it('keeps at least one admin', () => {
    const team = [admin, habib, kay];
    expect(removalProblem(team, admin)).toMatch(/only admin/);
    expect(roleChangeProblem(team, admin, 'MEMBER')).toMatch(/only admin/);
    expect(roleChangeProblem(team, admin, 'ADMIN')).toBeNull();
    expect(roleChangeProblem(team, admin, undefined)).toBeNull();

    const twoAdmins = [admin, { ...habib, role: 'ADMIN' as const }, kay];
    expect(removalProblem(twoAdmins, admin)).toBeNull();
    expect(roleChangeProblem(twoAdmins, admin, 'MEMBER')).toBeNull();
  });
});
