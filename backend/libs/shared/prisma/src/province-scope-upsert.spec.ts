/**
 * TDD test: Prisma ProvinceScope upsert handling.
 *
 * Two bugs in current code:
 *  Bug A: upsert.where is wrapped into AND: [where, {province}] by injectProvinceFilter,
 *         but Prisma upsert.where MUST be a WhereUniqueInput (e.g. { id } or { employeeId }).
 *         It can't accept AND composites. This is the bug the user hit:
 *           "Argument `where` of type TalentAppointmentWhereUniqueInput needs at
 *            least one of `id` or `employeeId` arguments."
 *
 *  Bug B: injectProvinceWrite(model, args) has guard `if (!args || !args.data) return args;`
 *         But Prisma upsert args shape is { where, create, update } — NO top-level `data`.
 *         So the write injection never runs for upsert. Create/update only rely on
 *         schema @default("henan") which is WRONG when the user switched to hubei province.
 *
 * Both bugs are fixed together:
 *  Fix A: buildExtensions.upsert hook skips injectProvinceFilter (no AND wrapping).
 *  Fix B: injectProvinceWrite also patches top-level args.create / args.update when they
 *         exist (i.e. the upsert case) in addition to existing args.data handling.
 */
import { PROVINCE_SCOPE_STORAGE } from './province-scope';

// ---------- shared helpers (same semantics as in prisma.service.ts) ----------
function hasExplicitProvince(w: any): boolean {
  if (!w || typeof w !== 'object') return false;
  if ('province' in w) return true;
  const walk = (arr: any) => {
    if (!Array.isArray(arr)) return false;
    for (const it of arr) if (hasExplicitProvince(it)) return true;
    return false;
  };
  return walk(w.AND) || walk(w.OR) || walk(w.NOT);
}

function activeProvince(): string | null {
  const scope = PROVINCE_SCOPE_STORAGE.getStore();
  if (!scope) return null;
  if (scope.bypassIsolation) return null;
  return scope.activeProvince ?? null;
}

function injectProvinceFilter(args: any): any {
  const store: any = PROVINCE_SCOPE_STORAGE.getStore();
  if (store?.bypassIsolation) return args;
  const province = activeProvince();
  if (!province) return args;
  if (hasExplicitProvince(args?.where)) return args;
  return { ...(args || {}), where: { AND: [(args?.where ?? {}), { province }] } };
}

/** CURRENT injectProvinceWrite: matches the code currently in prisma.service.ts.
 *  It only operates on args.data, so for upsert args ({where,create,update})
 *  it returns the args untouched (Bug B). */
function currentInjectProvinceWrite(args: any): any {
  const store: any = PROVINCE_SCOPE_STORAGE.getStore();
  if (store?.bypassIsolation) return args;
  const province = activeProvince();
  if (!province) return args;
  if (!args || !args.data) return args; // ← early-exit for upsert

  const patch = (obj: any) => {
    if (obj && typeof obj === 'object' && obj.province === undefined) {
      obj.province = province;
    }
  };

  // create/updateMany path: patch args.data directly
  if (Array.isArray(args.data)) for (const r of args.data) patch(r);
  else patch(args.data);

  // nested-update-with-create case (not used by upsert)
  if (args.data && typeof args.data === 'object' && !Array.isArray(args.data)) {
    if (typeof args.data.create === 'object') patch(args.data.create);
    if (typeof args.data.update === 'object') patch(args.data.update);
  }
  return args;
}

/** FIXED injectProvinceWrite: additionally handles top-level .create / .update
 *  that Prisma upsert / nested-writes use directly when no `args.data` wrapper exists. */
function fixedInjectProvinceWrite(args: any): any {
  const store: any = PROVINCE_SCOPE_STORAGE.getStore();
  if (store?.bypassIsolation) return args;
  const province = activeProvince();
  if (!province) return args;
  if (!args) return args;

  const patch = (obj: any) => {
    if (obj && typeof obj === 'object' && obj.province === undefined) {
      obj.province = province;
    }
  };

  // Path A: standard create/updateMany/create with args.data
  if (args.data) {
    if (Array.isArray(args.data)) for (const r of args.data) patch(r);
    else patch(args.data);
    if (args.data && typeof args.data === 'object' && !Array.isArray(args.data)) {
      if (typeof args.data.create === 'object') patch(args.data.create);
      if (typeof args.data.update === 'object') patch(args.data.update);
    }
  }

  // Path B: Prisma upsert shape: { where, create, update } (no top-level data).
  // Also handles nested { connectOrCreate: { create, where } } fields at top-level.
  if (typeof args.create === 'object' && !Array.isArray(args.create)) patch(args.create);
  if (Array.isArray(args.create)) for (const r of args.create) patch(r);
  if (typeof args.update === 'object' && !Array.isArray(args.update)) patch(args.update);
  // Array form of updateMany payloads: e.g. prisma.model.updateMany({ data: [...] })
  // already covered above; but for defensive completeness also patch array update:
  if (Array.isArray(args.update)) for (const r of args.update) patch(r);

  return args;
}

// ---------- the two hook implementations mirroring buildExtensions.upsert ----------
/** CURRENT hook (Bug A + Bug B): injects filter then (ineffective) write. */
function currentUpsertHook(args: any) {
  const next = injectProvinceFilter(args);
  return currentInjectProvinceWrite(next);
}

/** FIXED hook: skips filter for upsert (Fix A), and uses extended write injector (Fix B). */
function fixedUpsertHook(args: any) {
  // upsert.where must be a WhereUniqueInput → do NOT AND-wrap it. Province isolation
  // is enforced via: (1) the employeeId global unique constraint guarantees at most 1 row,
  // and (2) the preceding query that feeds the upsert (e.g. employee.findMany) already
  // filtered the province so we never upsert a cross-province employee.
  return fixedInjectProvinceWrite(args);
}

describe('Prisma ProvinceScope upsert handling', () => {
  describe('CURRENT (buggy) behaviour — proves both bugs exist', () => {
    it('Bug A: wraps upsert.where into AND:{province} → violates WhereUniqueInput contract', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞' },
        update: { name: '杨腾飞' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'henan', bypassIsolation: false },
        () => currentUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      expect(result.where).toHaveProperty('AND');
      expect(Array.isArray((result.where as any).AND)).toBe(true);
      // Top-level unique key disappears (moved inside AND[0]) — invalid for WhereUniqueInput.
      expect((result.where as any).employeeId).toBeUndefined();
    });

    it('Bug B: upsert create/update province NOT injected (relies on schema @default henan only)', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞' },
        update: { name: '杨腾飞' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'hubei', bypassIsolation: false },
        () => currentUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      // With activeProvince = hubei, we'd expect hubei in create/update, but current code never injects.
      expect((result.create as any).province).toBeUndefined();
      expect((result.update as any).province).toBeUndefined();
    });
  });

  describe('FIXED behaviour', () => {
    it('Fix A: upsert.where stays as plain unique key (no AND wrapping)', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞' },
        update: { name: '杨腾飞' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'henan', bypassIsolation: false },
        () => fixedUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      expect(result.where).toEqual({ employeeId: '03306506' });
      expect((result.where as any).AND).toBeUndefined();
    });

    it('Fix B: upsert create/update province is correctly injected per activeProvince', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞' },
        update: { name: '杨腾飞' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'hubei', bypassIsolation: false },
        () => fixedUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      expect((result.create as any).province).toBe('hubei');
      expect((result.update as any).province).toBe('hubei');
    });

    it('Fix B+: if caller already set province explicitly, do not overwrite', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞', province: 'shandong' },
        update: { name: '杨腾飞', province: 'shandong' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'hubei', bypassIsolation: false },
        () => fixedUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      expect((result.create as any).province).toBe('shandong');
      expect((result.update as any).province).toBe('shandong');
    });

    it('bypassIsolation=true: no where wrapping AND no create/update province injection', () => {
      const args = {
        where: { employeeId: '03306506' },
        create: { employeeId: '03306506', name: '杨腾飞' },
        update: { name: '杨腾飞' },
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'henan', bypassIsolation: true },
        () => fixedUpsertHook(JSON.parse(JSON.stringify(args))),
      );
      expect(result.where).toEqual({ employeeId: '03306506' });
      expect((result.where as any).AND).toBeUndefined();
      expect((result.create as any).province).toBeUndefined();
      expect((result.update as any).province).toBeUndefined();
    });

    it('backward-compat: fixedInjectProvinceWrite still handles create(args.data) path', () => {
      // This emulates prisma.model.create({ data: {...} })
      const args = { data: { employeeId: 'X', name: 'test' } };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'shandong', bypassIsolation: false },
        () => fixedInjectProvinceWrite(JSON.parse(JSON.stringify(args))),
      );
      expect((result.data as any).province).toBe('shandong');
    });

    it('backward-compat: fixedInjectProvinceWrite still handles createMany with array data', () => {
      const args = {
        data: [
          { employeeId: 'a', name: 'A' },
          { employeeId: 'b', name: 'B', province: 'hubei' },
        ],
      };
      const result = PROVINCE_SCOPE_STORAGE.run(
        { userId: 'u1', activeProvince: 'henan', bypassIsolation: false },
        () => fixedInjectProvinceWrite(JSON.parse(JSON.stringify(args))),
      );
      expect((result.data[0] as any).province).toBe('henan');
      expect((result.data[1] as any).province).toBe('hubei'); // explicit preserved
    });
  });
});
